import { assertValidId, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Business ID");

    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from("cadre_businesses")
      .select("id, owner_user_id, review_status")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, { defaultMessage: "Gagal memeriksa data bisnis" });
    }
    if (!existing) {
      throw new ApiError(404, "Bisnis kader tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as { id: string; owner_user_id: string; review_status: string };
    if (row.owner_user_id !== auth.userId && !auth.perms.canManageBusinesses) {
      throw new ApiError(403, "Anda hanya dapat mengajukan kurasi untuk usaha milik Anda sendiri", "FORBIDDEN");
    }

    if (!["draft", "revision_needed", "rejected"].includes(row.review_status)) {
      throw new ApiError(
        409,
        "Usaha sudah dalam proses kurasi atau telah disetujui",
        "INVALID_REVIEW_STATE",
      );
    }

    const { data, error } = await admin
      .from("cadre_businesses")
      .update({
        review_status: "in_review",
        publication_status: "unpublished",
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal mengajukan kurasi bisnis" });
    }

    return apiOk({ business: data });
  } catch (error) {
    return apiError(error);
  }
}
