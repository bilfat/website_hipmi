import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateAchievementSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    recipient_name: z.string().trim().min(2).max(160).optional(),
    category: z.string().trim().min(2).max(100).optional(),
    award_level: z.string().trim().min(2).max(100).optional(),
    year: z.number().int().min(2000).max(2100).optional(),
    description: z.string().trim().max(3000).optional(),
    image_key: nullableTrimmed(300).optional(),
    publication_status: z.enum(["draft", "published", "archived"]).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageAchievements) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah prestasi", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Achievement ID");
    const parsed = updateAchievementSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("achievements")
      .update(parsed)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui prestasi" });
    return apiOk({ achievement: data });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageAchievements) {
      throw new ApiError(403, "Anda tidak memiliki izin menghapus prestasi", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Achievement ID");
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("achievements").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus prestasi" });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
