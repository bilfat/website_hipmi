import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const upsertSettingSchema = z
  .object({
    payload: z.record(z.string(), z.unknown()).optional(),
    value: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isSystemAdmin && !auth.perms.canPublishContent && !auth.perms.canReviewMedpart) {
      throw new ApiError(403, "Akses pengaturan CMS ditolak", "FORBIDDEN");
    }

    const { key } = await context.params;
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("cms_site_settings")
      .select("key, payload, updated_at")
      .eq("key", key)
      .maybeSingle();

    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat pengaturan CMS" });
    return apiOk({ setting: data ?? null });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { key } = await context.params;
    const canEditMedpartConfig =
      key === "medpart_config" &&
      (auth.perms.canReviewMedpart || auth.perms.canPublishMedpart);
    if (!auth.perms.isSystemAdmin && !auth.perms.canPublishContent && !canEditMedpartConfig) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah pengaturan CMS", "FORBIDDEN");
    }

    const parsed = upsertSettingSchema.parse(await parseJsonBody(request));
    const nextPayload = parsed.payload ?? parsed.value;
    if (!nextPayload) {
      throw new ApiError(400, "Payload pengaturan wajib diisi", "BAD_REQUEST");
    }
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("cms_site_settings")
      .upsert(
        {
          key,
          payload: nextPayload,
          updated_by: auth.userId,
        },
        { onConflict: "key" },
      )
      .select("key, payload, updated_at")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menyimpan pengaturan CMS" });
    return apiOk({ setting: data });
  } catch (error) {
    return apiError(error);
  }
}
