import { z } from "zod";
import {
  assertValidId,
  nullableTrimmed,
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
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateEventSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(4000).optional(),
    organizer_unit: z.string().trim().min(2).max(200).optional(),
    category: z.enum(["gratis", "berbayar"]).optional(),
    location: z.string().trim().max(300).optional(),
    status: z.enum(["draft", "published", "cancelled", "completed"]).optional(),
    visibility: z.enum(["public", "internal"]).optional(),
    poster_key: nullableTrimmed(300).optional(),
    qris_image_key: nullableTrimmed(300).optional(),
    schedule_start: z.string().trim().min(8).optional(),
    schedule_end: z.string().trim().min(8).optional(),
    public_terms: z.string().trim().max(2000).optional(),
    has_certificate: z.boolean().optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    assertValidId(id, "Event ID");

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
    const isPublic = row.visibility === "public" &&
      ["published", "ongoing", "completed"].includes(String(row.status));
    if (!isPublic) {
      const auth = await requireAuth(request);
      if (
        !auth.perms.isSystemAdmin &&
        (!auth.perms.canAccessOrganization || row.cabinet_id !== auth.perms.activeCabinetId)
      ) {
        throw new ApiError(403, "Akses event internal ditolak", "FORBIDDEN");
      }
    }
    if (isPublic) {
      const ticketTypes = Array.isArray(row.event_ticket_types)
        ? (row.event_ticket_types as Array<Record<string, unknown>>)
            .filter((type) => type.status !== "draft")
            .map((type) => ({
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
            }))
        : [];
      return apiOk({ event: {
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
        visibility: row.visibility,
        status: row.status,
        has_certificate: row.has_certificate,
        poster_url: resolvePublicAssetUrl(row.poster_key as string | null) ?? null,
        qris_image_url: resolvePublicAssetUrl(row.qris_image_key as string | null) ?? null,
        event_ticket_types: ticketTypes,
      } });
    }
    return apiOk({
      event: {
        ...row,
        poster_url: resolvePublicAssetUrl(row.poster_key as string | null) ?? null,
        qris_image_url: resolvePublicAssetUrl(row.qris_image_key as string | null) ?? null,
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
    const { data, error } = await admin
      .from("events")
      .update(parsed)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui event" });
    }

    const evRow = data as Record<string, unknown>;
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
    });
  } catch (error) {
    return apiError(error);
  }
}
