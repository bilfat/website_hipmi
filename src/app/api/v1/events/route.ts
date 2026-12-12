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

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("events")
      .select("*, event_ticket_types(*)")
      .order("schedule_start", { ascending: true });

    if (publicOnly) {
      query = query.eq("visibility", "public").eq("status", "published");
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar event" });
    }

    const events = ((data ?? []) as Array<Record<string, unknown>>).map((ev) => ({
      ...ev,
      poster_url: resolvePublicAssetUrl(ev.poster_key as string | null) ?? null,
      qris_image_url: resolvePublicAssetUrl(ev.qris_image_key as string | null) ?? null,
    }));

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

    return apiOk({ event: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
