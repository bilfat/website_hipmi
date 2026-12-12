import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const upsertSettingSchema = z
  .object({
    value: z.record(z.string(), z.unknown()),
  })
  .strict();

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const { key } = await context.params;
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("cms_site_settings")
      .select("setting_key, setting_value, updated_at")
      .eq("setting_key", key)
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
    if (!auth.perms.isSystemAdmin && !auth.perms.canPublishContent) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah pengaturan CMS", "FORBIDDEN");
    }

    const { key } = await context.params;
    const parsed = upsertSettingSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("cms_site_settings")
      .upsert(
        {
          setting_key: key,
          setting_value: parsed.value,
          updated_by: auth.userId,
        },
        { onConflict: "setting_key" },
      )
      .select("setting_key, setting_value, updated_at")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menyimpan pengaturan CMS" });
    return apiOk({ setting: data });
  } catch (error) {
    return apiError(error);
  }
}
