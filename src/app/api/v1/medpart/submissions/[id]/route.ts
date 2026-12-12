import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateMedpartSchema = z
  .object({
    status: z
      .enum([
        "submitted",
        "payment_pending",
        "payment_verified",
        "pending_review",
        "revision_needed",
        "approved",
        "rejected",
        "published",
      ])
      .optional(),
    reviewer_notes: nullableTrimmed(2000).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewMedpart && !auth.perms.canPublishMedpart) {
      throw new ApiError(403, "Hanya kompartemen Media Partner yang dapat memproses pengajuan", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Submission ID");
    const parsed = updateMedpartSchema.parse(await parseJsonBody(request));

    const updatePayload: Record<string, unknown> = {
      ...parsed,
      reviewer_user_id: auth.userId,
    };
    if (parsed.status === "published") {
      updatePayload.published_at = new Date().toISOString();
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("medpart_submissions")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui pengajuan medpart" });
    return apiOk({ submission: data });
  } catch (error) {
    return apiError(error);
  }
}
