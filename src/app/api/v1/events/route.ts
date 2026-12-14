import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
  optionalNullableId,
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

export const dynamic = "force-dynamic";

const createEventSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    project_id: optionalNullableId,
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).optional().default(""),
    organizer_unit: z.string().trim().min(2).max(200),
    category: z.enum(["gratis", "berbayar"]).optional().default("gratis"),
    schedule_start: z.string().trim().min(8),
    schedule_end: z.string().trim().min(8),
    location: z.string().trim().max(300).optional().default(""),
    public_terms: z.string().trim().max(2000).optional().default(""),
    visibility: z.enum(["public", "internal"]).optional().default("public"),
    status: z.enum(["draft", "published", "cancelled", "completed"]).optional().default("draft"),
    poster_key: nullableTrimmed(300).optional(),
    qris_image_key: nullableTrimmed(300).optional(),
    has_certificate: z.boolean().optional().default(true),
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
      query = query.eq("visibility", "public").in("status", ["published", "ongoing", "completed"]);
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

    const events = ((data ?? []) as Array<Record<string, unknown>>).map((ev) => {
      const posterUrl = resolvePublicAssetUrl(ev.poster_key as string | null) ?? null;
      const qrisUrl = resolvePublicAssetUrl(ev.qris_image_key as string | null) ?? null;
      if (!publicOnly) return { ...ev, poster_url: posterUrl, qris_image_url: qrisUrl };
      const ticketTypes = Array.isArray(ev.event_ticket_types)
        ? (ev.event_ticket_types as Array<Record<string, unknown>>)
            .filter((ticketType) => ticketType.status !== "draft")
            .map((ticketType) => ({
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
            }))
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
        visibility: ev.visibility,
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

    const { data, error } = await admin
      .from("events")
      .insert({
        cabinet_id: cabinet.id,
        project_id: parsed.project_id ?? null,
        title: parsed.title,
        description: parsed.description,
        organizer_unit: parsed.organizer_unit,
        lead_organizer_user_id: auth.userId,
        category: parsed.category,
        schedule_start: parsed.schedule_start,
        schedule_end: parsed.schedule_end,
        location: parsed.location,
        public_terms: parsed.public_terms,
        visibility: parsed.visibility,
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

    const evRow = data as Record<string, unknown>;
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
        },
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
