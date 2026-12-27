import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  assertValidId,
  nullableTrimmed,
  safeHttpUrlSchema,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { cleanupReplacedR2Object, resolvePublicAssetUrl } from "@/lib/server/r2";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import { syncEventRevenueToUnitWallet } from "@/lib/server/finance-sync";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  parseWibSalesEndIso,
  parseWibSalesStartIso,
  sanitizePublicTicketType,
} from "@/lib/event-sales-window";

export const dynamic = "force-dynamic";

const updateEventSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(4000).optional(),
    organizer_unit: z.string().trim().min(2).max(200).optional(),
    category: z.enum(["gratis", "berbayar"]).optional(),
    location: z.string().trim().max(300).optional(),
    status: z.enum(["draft", "published", "ongoing", "cancelled", "completed"]).optional(),
    visibility: z.enum(["public", "internal"]).optional(),
    ticket_visibility: z.enum(["public", "private"]).optional(),
    benefits: z.array(z.string().trim().min(1).max(250)).optional(),
    whatsapp_group_url: safeHttpUrlSchema.optional(),
    poster_key: nullableTrimmed(300).optional(),
    qris_image_key: nullableTrimmed(300).optional(),
    schedule_start: z.string().trim().min(8).optional(),
    schedule_end: z.string().trim().min(8).optional(),
    public_terms: z.string().trim().max(2000).optional(),
    has_certificate: z.boolean().optional(),
    // Optional inline update of primary ticket type or multi-tier batch
    ticket_type_id: z.string().uuid().optional(),
    ticket_name: z.string().trim().min(2).max(150).optional(),
    price: z.number().int().min(0).optional(),
    quota_total: z.number().int().min(1).max(100_000).optional(),
    sales_start: z.string().trim().min(8).optional(),
    sales_end: z.string().trim().min(8).optional(),
    ticket_tiers: z
      .array(
        z.object({
          id: z.string().uuid().optional(),
          name: z.string().trim().min(2).max(150),
          description: z.string().trim().max(1000).optional().default(""),
          price: z.number().int().min(0),
          quota_total: z.number().int().min(1).max(100_000),
          sales_start: z.string().trim().min(8).optional(),
          sales_end: z.string().trim().min(8).optional(),
        }),
      )
      .min(1)
      .max(20)
      .optional(),
    deleted_ticket_type_ids: z.array(z.string().uuid()).max(20).optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    assertValidId(id, "Event ID");
    const { searchParams } = new URL(request.url);
    const inviteTokenParam = (searchParams.get("invite") || "").trim();

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("events")
      .select("*, event_ticket_types(*)")
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Event tidak ditemukan", "EVENT_NOT_FOUND");
    }

    const row = data as Record<string, unknown>;
    const isActiveStatus = ["published", "ongoing", "completed"].includes(
      String(row.status),
    );
    const isPublicCatalog =
      row.visibility === "public" &&
      row.ticket_visibility !== "private" &&
      isActiveStatus;
    const isValidPrivateInvite =
      row.visibility === "public" &&
      row.ticket_visibility === "private" &&
      isActiveStatus &&
      Boolean(inviteTokenParam) &&
      inviteTokenParam === String(row.invite_token || "");

    const canAccessPublicly = isPublicCatalog || isValidPrivateInvite;
    if (!canAccessPublicly) {
      const auth = await requireAuth(request);
      if (
        !auth.perms.isSystemAdmin &&
        (!auth.perms.canAccessOrganization || row.cabinet_id !== auth.perms.activeCabinetId)
      ) {
        throw new ApiError(403, "Akses event ditolak", "FORBIDDEN");
      }
    }

    if (canAccessPublicly) {
      const ticketTypes = Array.isArray(row.event_ticket_types)
        ? (row.event_ticket_types as Array<Record<string, unknown>>)
            .filter((type) => type.status !== "draft")
            .map((type) =>
              sanitizePublicTicketType({
                id: type.id,
                event_id: type.event_id,
                name: type.name,
                description: type.description,
                price: type.price,
                quota_total: type.quota_total,
                quota_reserved: type.quota_reserved,
                quota_sold: type.quota_sold,
                sales_start: type.sales_start,
                sales_end: type.sales_end,
                status: type.status,
              }),
            )
        : [];
      return apiOk({
        event: {
          id: row.id,
          cabinet_id: row.cabinet_id,
          project_id: row.project_id,
          title: row.title,
          description: row.description,
          organizer_unit: row.organizer_unit,
          category: row.category,
          schedule_start: row.schedule_start,
          schedule_end: row.schedule_end,
          location: row.location,
          public_terms: row.public_terms,
          benefits: Array.isArray(row.benefits) ? row.benefits : [],
          whatsapp_group_url: row.whatsapp_group_url ?? null,
          visibility: row.visibility,
          ticket_visibility: row.ticket_visibility ?? "public",
          status: row.status,
          has_certificate: row.has_certificate,
          poster_url: resolvePublicAssetUrl(row.poster_key as string | null) ?? null,
          qris_image_url:
            resolvePublicAssetUrl(row.qris_image_key as string | null) ?? null,
          event_ticket_types: ticketTypes,
        },
      });
    }

    return apiOk({
      event: {
        ...row,
        poster_url: resolvePublicAssetUrl(row.poster_key as string | null) ?? null,
        qris_image_url:
          resolvePublicAssetUrl(row.qris_image_key as string | null) ?? null,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageEvents && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah event", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Event ID");
    const parsed = updateEventSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const eventScope = await fetchEventScope(admin, id);
    assertCanManageEvent(auth.perms, eventScope);

    const {
      ticket_type_id,
      ticket_name,
      price,
      quota_total,
      sales_start,
      sales_end,
      ticket_tiers,
      deleted_ticket_type_ids,
      ...eventFields
    } = parsed;

    const eventPatch: Record<string, unknown> = { ...eventFields };
    let prevMedia: { poster_key?: string | null; qris_image_key?: string | null } | null = null;
    if (
      parsed.poster_key !== undefined ||
      parsed.qris_image_key !== undefined ||
      parsed.ticket_visibility === "private"
    ) {
      const { data: currEv } = await admin
        .from("events")
        .select("invite_token, poster_key, qris_image_key")
        .eq("id", id)
        .single();
      prevMedia = (currEv as {
        invite_token?: string | null;
        poster_key?: string | null;
        qris_image_key?: string | null;
      } | null) ?? null;
      if (
        parsed.ticket_visibility === "private" &&
        !(currEv as { invite_token?: string | null } | null)?.invite_token
      ) {
        eventPatch.invite_token = randomBytes(9).toString("base64url");
      }
    }

    if (Object.keys(eventPatch).length > 0) {
      const { error: updateErr } = await admin
        .from("events")
        .update(eventPatch)
        .eq("id", id);
      if (updateErr) {
        throwMappedDbError(updateErr, { defaultMessage: "Gagal memperbarui event" });
      }
      if (parsed.poster_key !== undefined) {
        await cleanupReplacedR2Object({
          bucketType: "public",
          oldKey: prevMedia?.poster_key,
          newKey: parsed.poster_key,
        });
      }
      if (parsed.qris_image_key !== undefined) {
        await cleanupReplacedR2Object({
          bucketType: "public",
          oldKey: prevMedia?.qris_image_key,
          newKey: parsed.qris_image_key,
        });
      }
    }

    let updatedTicketType: Record<string, unknown> | null = null;
    if (ticket_tiers && ticket_tiers.length > 0) {
      const { data: existingEventTiers, error: fetchTiersErr } = await admin
        .from("event_ticket_types")
        .select("id, quota_reserved, quota_sold, sales_start, sales_end, status")
        .eq("event_id", id);
      if (fetchTiersErr) {
        throwMappedDbError(fetchTiersErr, { defaultMessage: "Gagal memuat kategori tiket" });
      }
      const existingById = new Map(
        ((existingEventTiers ?? []) as Array<{
          id: string;
          quota_reserved: number;
          quota_sold: number;
          sales_start: string;
          sales_end: string;
          status: string;
        }>).map((row) => [row.id, row]),
      );

      const deleteIds = (deleted_ticket_type_ids ?? []).filter((delId) =>
        existingById.has(delId),
      );
      for (const delId of deleteIds) {
        const curr = existingById.get(delId);
        if (curr && curr.quota_reserved + curr.quota_sold > 0) {
          throw new ApiError(
            409,
            "Kategori tiket yang sudah memiliki pesanan atau peserta tidak dapat dihapus.",
            "TICKET_TIER_IN_USE",
          );
        }
      }
      if (deleteIds.length > 0) {
        const { error: delErr } = await admin
          .from("event_ticket_types")
          .delete()
          .eq("event_id", id)
          .in("id", deleteIds);
        if (delErr) {
          throwMappedDbError(delErr, { defaultMessage: "Gagal menghapus kategori tiket" });
        }
      }

      if (
        parsed.category === "berbayar" &&
        !ticket_tiers.some((t) => t.price > 0)
      ) {
        throw new ApiError(
          400,
          "Minimal satu kategori pada event berbayar wajib memiliki harga > 0",
          "PRICE_REQUIRED",
        );
      }

      const defaultStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const defaultEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      for (const tier of ticket_tiers) {
        const existing = tier.id ? existingById.get(tier.id) : undefined;
        let nextStartIso = existing?.sales_start ?? defaultStart;
        let nextEndIso = existing?.sales_end ?? defaultEnd;
        try {
          if (tier.sales_start) nextStartIso = parseWibSalesStartIso(tier.sales_start);
          if (tier.sales_end) nextEndIso = parseWibSalesEndIso(tier.sales_end);
        } catch (err) {
          throw new ApiError(
            400,
            err instanceof Error ? err.message : "Format tanggal penjualan tiket tidak valid",
            "INVALID_SALES_WINDOW",
          );
        }
        if (new Date(nextEndIso).getTime() < new Date(nextStartIso).getTime()) {
          throw new ApiError(
            400,
            `Tanggal tutup penjualan kategori "${tier.name}" tidak boleh lebih awal dari tanggal mulai`,
            "INVALID_SALES_WINDOW",
          );
        }

        const effectivePrice = parsed.category === "gratis" ? 0 : tier.price;
        if (existing && tier.id) {
          const committed = existing.quota_reserved + existing.quota_sold;
          if (tier.quota_total < committed) {
            throw new ApiError(
              409,
              `Kuota baru "${tier.name}" (${tier.quota_total}) tidak boleh lebih kecil dari tiket terjual/dipesan (${committed}).`,
              "QUOTA_TOO_SMALL",
            );
          }
          const { data: patchedRow, error: patchErr } = await admin
            .from("event_ticket_types")
            .update({
              name: tier.name,
              description: tier.description ?? "",
              price: effectivePrice,
              quota_total: tier.quota_total,
              sales_start: nextStartIso,
              sales_end: nextEndIso,
              status: tier.quota_total <= committed ? "sold_out" : "open",
            })
            .eq("id", tier.id)
            .eq("event_id", id)
            .select("*")
            .single();
          if (patchErr) {
            throwMappedDbError(patchErr, { defaultMessage: "Gagal memperbarui kategori tiket" });
          }
          if (!updatedTicketType) {
            updatedTicketType = (patchedRow as Record<string, unknown>) ?? null;
          }
        } else {
          const { data: insertedRow, error: insertErr } = await admin
            .from("event_ticket_types")
            .insert({
              event_id: id,
              name: tier.name,
              description: tier.description ?? "",
              price: effectivePrice,
              quota_total: tier.quota_total,
              sales_start: nextStartIso,
              sales_end: nextEndIso,
              status: "open",
            })
            .select("*")
            .single();
          if (insertErr) {
            throwMappedDbError(insertErr, { defaultMessage: "Gagal menambah kategori tiket baru" });
          }
          if (!updatedTicketType) {
            updatedTicketType = (insertedRow as Record<string, unknown>) ?? null;
          }
        }
      }
    } else if (
      ticket_name !== undefined ||
      price !== undefined ||
      quota_total !== undefined ||
      sales_start !== undefined ||
      sales_end !== undefined ||
      parsed.category !== undefined
    ) {
      let targetTtId = ticket_type_id;
      if (!targetTtId) {
        const { data: firstTt } = await admin
          .from("event_ticket_types")
          .select("id, quota_reserved, quota_sold")
          .eq("event_id", id)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        targetTtId = (firstTt as { id?: string } | null)?.id;
      }

      if (targetTtId) {
        const { data: currTt } = await admin
          .from("event_ticket_types")
          .select("id, quota_total, quota_reserved, quota_sold, sales_start, sales_end, status")
          .eq("id", targetTtId)
          .eq("event_id", id)
          .maybeSingle();

        if (currTt) {
          const tt = currTt as {
            quota_reserved: number;
            quota_sold: number;
            sales_start: string;
            sales_end: string;
            status: string;
          };
          const ttPatch: Record<string, unknown> = {};
          if (ticket_name !== undefined) ttPatch.name = ticket_name;
          if (parsed.category === "gratis") {
            ttPatch.price = 0;
          } else if (price !== undefined) {
            ttPatch.price = price;
          }
          if (quota_total !== undefined) {
            const committed = tt.quota_reserved + tt.quota_sold;
            if (quota_total < committed) {
              throw new ApiError(
                409,
                `Kuota baru (${quota_total}) tidak boleh lebih kecil dari tiket terjual/dipesan (${committed}).`,
                "QUOTA_TOO_SMALL",
              );
            }
            ttPatch.quota_total = quota_total;
            ttPatch.status = quota_total <= committed ? "sold_out" : "open";
          }
          let nextStartIso = tt.sales_start;
          let nextEndIso = tt.sales_end;
          try {
            if (sales_start !== undefined) {
              nextStartIso = parseWibSalesStartIso(sales_start);
              ttPatch.sales_start = nextStartIso;
            }
            if (sales_end !== undefined) {
              nextEndIso = parseWibSalesEndIso(sales_end);
              ttPatch.sales_end = nextEndIso;
            }
          } catch (err) {
            throw new ApiError(
              400,
              err instanceof Error ? err.message : "Format tanggal penjualan tiket tidak valid",
              "INVALID_SALES_WINDOW",
            );
          }
          const nextStartMs = new Date(nextStartIso).getTime();
          const nextEndMs = new Date(nextEndIso).getTime();
          if (
            Number.isFinite(nextStartMs) &&
            Number.isFinite(nextEndMs) &&
            nextEndMs < nextStartMs
          ) {
            throw new ApiError(
              400,
              "Tanggal tutup penjualan tiket tidak boleh lebih awal dari tanggal mulai",
              "INVALID_SALES_WINDOW",
            );
          }
          if (Object.keys(ttPatch).length > 0) {
            const { data: patchedTt, error: ttPatchErr } = await admin
              .from("event_ticket_types")
              .update(ttPatch)
              .eq("id", targetTtId)
              .select("*")
              .single();
            if (ttPatchErr) {
              throwMappedDbError(ttPatchErr, {
                defaultMessage: "Gagal memperbarui data tiket",
              });
            }
            updatedTicketType = (patchedTt as Record<string, unknown>) ?? null;
          }
        }
      }
    }

    const { data: fullEvent, error: fetchFullErr } = await admin
      .from("events")
      .select("*, event_ticket_types(*)")
      .eq("id", id)
      .single();

    if (fetchFullErr || !fullEvent) {
      throwMappedDbError(fetchFullErr, { defaultMessage: "Gagal memuat ulang event" });
    }

    const syncedFinanceTx =
      parsed.title !== undefined ||
      parsed.schedule_start !== undefined ||
      parsed.category !== undefined
        ? await syncEventRevenueToUnitWallet(admin, id)
        : null;

    const evRow = fullEvent as Record<string, unknown>;
    const allEventTicketTypes = Array.isArray(evRow.event_ticket_types)
      ? (evRow.event_ticket_types as Array<Record<string, unknown>>)
      : [];
    return apiOk({
      event: {
        ...evRow,
        poster_url:
          resolvePublicAssetUrl(
            typeof evRow.poster_key === "string" ? evRow.poster_key : null,
          ) ?? "",
        qris_image_url: resolvePublicAssetUrl(
          typeof evRow.qris_image_key === "string" ? evRow.qris_image_key : null,
        ),
      },
      ticket_type: updatedTicketType ?? allEventTicketTypes[0] ?? null,
      ticket_types: allEventTicketTypes,
      deleted_ticket_type_ids: deleted_ticket_type_ids ?? [],
      ...(syncedFinanceTx ? { synced_transaction: syncedFinanceTx } : {}),
    });
  } catch (error) {
    return apiError(error);
  }
}
