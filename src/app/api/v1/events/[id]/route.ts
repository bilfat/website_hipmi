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
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateEventSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(4000).optional(),
    location: z.string().trim().max(300).optional(),
    status: z.enum(["draft", "published", "cancelled", "completed"]).optional(),
    visibility: z.enum(["public", "internal"]).optional(),
    poster_key: nullableTrimmed(300).optional(),
    qris_image_key: nullableTrimmed(300).optional(),
    schedule_start: z.string().trim().min(8).optional(),
    schedule_end: z.string().trim().min(8).optional(),
    public_terms: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function GET(
  _request: Request,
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
    const { data, error } = await admin
      .from("events")
      .update(parsed)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui event" });
    }

    return apiOk({ event: data });
  } catch (error) {
    return apiError(error);
  }
}
