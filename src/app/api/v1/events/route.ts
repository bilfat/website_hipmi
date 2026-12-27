import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
  optionalNullableId,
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
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { assertCanCreateEvent } from "@/lib/server/event-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  parseWibSalesEndIso,
  parseWibSalesStartIso,
  sanitizePublicTicketType,
} from "@/lib/event-sales-window";

export const dynamic = "force-dynamic";

const createEventSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    project_id: optionalNullableId,
    field_id: optionalNullableId,
    compartment_id: optionalNullableId,
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).optional().default(""),
    organizer_unit: z.string().trim().min(2).max(200),
    category: z.enum(["gratis", "berbayar"]).optional().default("gratis"),
    schedule_start: z.string().trim().min(8),
    schedule_end: z.string().trim().min(8),
    location: z.string().trim().max(300).optional().default(""),
    public_terms: z.string().trim().max(2000).optional().default(""),
    benefits: z.array(z.string().trim().min(1).max(250)).optional().default([]),
    whatsapp_group_url: safeHttpUrlSchema.optional(),
    visibility: z.enum(["public", "internal"]).optional().default("public"),
    ticket_visibility: z.enum(["public", "private"]).optional().default("public"),
    status: z.enum(["draft", "published", "cancelled", "completed"]).optional().default("published"),
    poster_key: nullableTrimmed(300).optional(),
    qris_image_key: nullableTrimmed(300).optional(),
    has_certificate: z.boolean().optional().default(true),
    // Simplified 1-step OR multi-tier ticket config
    ticket_name: z.string().trim().min(2).max(150).optional(),
    price: z.number().int().min(0).optional(),
    quota_total: z.number().int().min(1).max(100_000).optional(),
    sales_start: z.string().trim().min(8).optional(),
    sales_end: z.string().trim().min(8).optional(),
    ticket_tiers: z
      .array(
        z.object({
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
  })
  .strict();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get("public") === "true";

    const auth = publicOnly ? null : await requireAuth(request);
    if (auth && !auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses daftar event internal ditolak", "FORBIDDEN");
    }

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("events")
      .select("*, event_ticket_types(*)")
      .order("schedule_start", { ascending: true });

    if (publicOnly) {
      query = query
        .eq("visibility", "public")
        .in("status", ["published", "ongoing", "completed"]);
    } else if (auth && !auth.perms.isSystemAdmin) {
      if (!auth.perms.activeCabinetId) {
        throw new ApiError(403, "Tidak ada kabinet aktif", "FORBIDDEN");
      }
      query = query.eq("cabinet_id", auth.perms.activeCabinetId);
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar event" });
    }

    const events = ((data ?? []) as Array<Record<string, unknown>>)
      .filter((ev) => !publicOnly || ev.ticket_visibility !== "private")
      .map((ev) => {
      const posterUrl = resolvePublicAssetUrl(ev.poster_key as string | null) ?? null;
      const qrisUrl = resolvePublicAssetUrl(ev.qris_image_key as string | null) ?? null;
      if (!publicOnly) return { ...ev, poster_url: posterUrl, qris_image_url: qrisUrl };
      const ticketTypes = Array.isArray(ev.event_ticket_types)
        ? (ev.event_ticket_types as Array<Record<string, unknown>>)
            .filter((ticketType) => ticketType.status !== "draft")
            .map((ticketType) =>
              sanitizePublicTicketType({
                id: ticketType.id,
                event_id: ticketType.event_id,
                name: ticketType.name,
                description: ticketType.description,
                price: ticketType.price,
                quota_total: ticketType.quota_total,
                quota_reserved: ticketType.quota_reserved,
                quota_sold: ticketType.quota_sold,
                sales_start: ticketType.sales_start,
                sales_end: ticketType.sales_end,
                status: ticketType.status,
              }),
            )
        : [];
      return {
        id: ev.id,
        cabinet_id: ev.cabinet_id,
        project_id: ev.project_id,
        title: ev.title,
        description: ev.description,
        organizer_unit: ev.organizer_unit,
        poster_url: posterUrl,
        qris_image_url: qrisUrl,
        category: ev.category,
        schedule_start: ev.schedule_start,
        schedule_end: ev.schedule_end,
        location: ev.location,
        public_terms: ev.public_terms,
        benefits: Array.isArray(ev.benefits) ? ev.benefits : [],
        whatsapp_group_url: ev.whatsapp_group_url ?? null,
        visibility: ev.visibility,
        ticket_visibility: ev.ticket_visibility ?? "public",
        status: ev.status,
        has_certificate: ev.has_certificate,
        event_ticket_types: ticketTypes,
      };
    });

    return apiOk({ events });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageEvents && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin membuat event", "FORBIDDEN");
    }

    const parsed = createEventSchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    await assertCanCreateEvent(admin, auth.perms, cabinet.id, parsed.project_id ?? null);

    let fieldId = parsed.field_id ?? auth.perms.managedFieldId ?? null;
    let compartmentId =
      parsed.compartment_id ?? auth.perms.managedCompartmentId ?? null;

    if (
      !parsed.project_id &&
      auth.perms.isKabid &&
      !auth.perms.isKakom &&
      !auth.perms.isStaff &&
      !auth.perms.isSystemAdmin
    ) {
      fieldId = auth.perms.managedFieldId ?? fieldId;
      compartmentId = null;
    }

    if (parsed.project_id) {
      const { data: proj } = await admin
        .from("projects")
        .select("field_id, compartment_id")
        .eq("id", parsed.project_id)
        .maybeSingle();
      if (proj) {
        fieldId = proj.field_id;
        compartmentId = proj.compartment_id;
      }
    } else if (compartmentId && !fieldId) {
      const { data: comp } = await admin
        .from("compartments")
        .select("field_id")
        .eq("id", compartmentId)
        .maybeSingle();
      if (comp) fieldId = comp.field_id;
    }

    if (
      parsed.category === "berbayar" &&
      !parsed.ticket_tiers &&
      (!parsed.price || parsed.price <= 0)
    ) {
      throw new ApiError(400, "Event berbayar wajib memiliki harga tiket > 0", "PRICE_REQUIRED");
    }
    if (
      parsed.category === "berbayar" &&
      parsed.ticket_tiers &&
      !parsed.ticket_tiers.some((t) => t.price > 0)
    ) {
      throw new ApiError(400, "Minimal satu kategori pada event berbayar wajib memiliki harga > 0", "PRICE_REQUIRED");
    }

    const inviteToken =
      parsed.ticket_visibility === "private"
        ? randomBytes(9).toString("base64url")
        : null;

    const { data, error } = await admin
      .from("events")
      .insert({
        cabinet_id: cabinet.id,
        project_id: parsed.project_id ?? null,
        field_id: fieldId,
        compartment_id: compartmentId,
        title: parsed.title,
        description: parsed.description,
        organizer_unit: parsed.organizer_unit,
        lead_organizer_user_id: auth.userId,
        category: parsed.category,
        schedule_start: parsed.schedule_start,
        schedule_end: parsed.schedule_end,
        location: parsed.location,
        public_terms: parsed.public_terms,
        benefits: parsed.benefits,
        whatsapp_group_url: parsed.whatsapp_group_url ?? null,
        visibility: parsed.visibility,
        ticket_visibility: parsed.ticket_visibility,
        invite_token: inviteToken,
        status: parsed.status,
        poster_key: parsed.poster_key ?? null,
        qris_image_key: parsed.qris_image_key ?? null,
        has_certificate: parsed.has_certificate,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal membuat event baru" });
    }

    const evRow = data as Record<string, unknown> & { id: string };
    const createdTicketTypes: Array<Record<string, unknown>> = [];

    const endMs = Math.max(
      new Date(parsed.schedule_end).getTime() || Date.now(),
      new Date(parsed.schedule_start).getTime() || Date.now(),
      Date.now(),
    );
    const defaultSalesStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const defaultSalesEnd = new Date(endMs + 7 * 24 * 60 * 60 * 1000).toISOString();

    const tiersToInsert = parsed.ticket_tiers
      ? parsed.ticket_tiers
      : parsed.ticket_name || parsed.quota_total !== undefined || parsed.price !== undefined
        ? [
            {
              name: parsed.ticket_name || "Tiket Reguler",
              description: parsed.description || "",
              price: parsed.category === "gratis" ? 0 : (parsed.price ?? 0),
              quota_total: parsed.quota_total ?? 100,
              sales_start: parsed.sales_start,
              sales_end: parsed.sales_end,
            },
          ]
        : [];

    if (tiersToInsert.length > 0) {
      const insertPayloads = tiersToInsert.map((tier) => {
        let salesStart = defaultSalesStart;
        let salesEnd = defaultSalesEnd;
        try {
          if (tier.sales_start) {
            salesStart = parseWibSalesStartIso(tier.sales_start);
          }
          if (tier.sales_end) {
            salesEnd = parseWibSalesEndIso(tier.sales_end);
          }
        } catch (err) {
          throw new ApiError(
            400,
            err instanceof Error ? err.message : "Format tanggal penjualan tiket tidak valid",
            "INVALID_SALES_WINDOW",
          );
        }
        if (new Date(salesEnd).getTime() < new Date(salesStart).getTime()) {
          throw new ApiError(
            400,
            `Tanggal tutup penjualan kategori "${tier.name}" tidak boleh lebih awal dari tanggal mulai`,
            "INVALID_SALES_WINDOW",
          );
        }
        return {
          event_id: evRow.id,
          name: tier.name,
          description: tier.description ?? parsed.description ?? "",
          price: parsed.category === "gratis" ? 0 : tier.price,
          quota_total: tier.quota_total,
          sales_start: salesStart,
          sales_end: salesEnd,
          status: "open",
        };
      });

      const { data: ttRows, error: ttErr } = await admin
        .from("event_ticket_types")
        .insert(insertPayloads)
        .select("*");

      if (ttErr) {
        throwMappedDbError(ttErr, { defaultMessage: "Event terbuat, namun gagal menyimpan kategori tiket" });
      }
      if (Array.isArray(ttRows)) {
        createdTicketTypes.push(...(ttRows as Array<Record<string, unknown>>));
      }
    }

    return apiOk(
      {
        event: {
          ...evRow,
          poster_url:
            resolvePublicAssetUrl(
              typeof evRow.poster_key === "string" ? evRow.poster_key : null,
            ) ?? "",
          qris_image_url: resolvePublicAssetUrl(
            typeof evRow.qris_image_key === "string" ? evRow.qris_image_key : null,
          ),
          event_ticket_types: createdTicketTypes,
        },
        ticket_type: createdTicketTypes[0] ?? null,
        ticket_types: createdTicketTypes,
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
