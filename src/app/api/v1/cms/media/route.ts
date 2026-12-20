import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { cleanupReplacedR2Object, resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const createMediaSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    object_key: z.string().trim().min(3).max(500),
    tag: z.string().trim().min(1).max(60).default("Kegiatan"),
    mime_type: z.string().trim().min(3).max(120).default("image/jpeg"),
    size_bytes: z.number().int().min(0).default(0),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (
      !auth.perms.isSystemAdmin &&
      !auth.perms.canManageArticles &&
      !auth.perms.canManageAchievements &&
      !auth.perms.canReviewMedpart
    ) {
      throw new ApiError(403, "Akses pustaka media ditolak", "FORBIDDEN");
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("media_assets")
      .select("id, title, object_key, tag, mime_type, size_bytes, uploaded_by, created_at")
      .order("created_at", { ascending: false });

    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat pustaka media" });

    const assets = (data ?? []).map((row) => ({
      ...row,
      public_url: resolvePublicAssetUrl(row.object_key),
    }));
    return apiOk({ assets });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isSystemAdmin && !auth.perms.canPublishContent) {
      throw new ApiError(403, "Anda tidak memiliki izin mengunggah media CMS", "FORBIDDEN");
    }

    const parsed = createMediaSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("media_assets")
      .insert({
        title: parsed.title,
        object_key: parsed.object_key,
        tag: parsed.tag,
        mime_type: parsed.mime_type,
        size_bytes: parsed.size_bytes,
        uploaded_by: auth.userId,
      })
      .select("id, title, object_key, tag, mime_type, size_bytes, uploaded_by, created_at")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menyimpan aset media" });

    return apiOk(
      {
        asset: {
          ...data,
          public_url: resolvePublicAssetUrl(data.object_key),
        },
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isSystemAdmin && !auth.perms.canPublishContent) {
      throw new ApiError(403, "Anda tidak memiliki izin menghapus media CMS", "FORBIDDEN");
    }

    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      throw new ApiError(400, "Parameter id media wajib diisi", "BAD_REQUEST");
    }

    const admin = createSupabaseAdminClient();
    const { data: existingAsset } = await admin
      .from("media_assets")
      .select("object_key")
      .eq("id", id)
      .maybeSingle();

    const { error } = await admin.from("media_assets").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus aset media" });

    await cleanupReplacedR2Object({
      bucketType: "public",
      oldKey: (existingAsset as { object_key?: string | null } | null)?.object_key,
    });

    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
