import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateMedpartSchema = z
  .object({
    review_status: z
      .enum(["submitted", "in_review", "revision_needed", "approved", "rejected", "published", "completed"])
      .optional(),
    payment_status: z
      .enum(["not_required", "awaiting_payment", "pending_verification", "payment_verified", "rejected"])
      .optional(),
    reviewer_notes: nullableTrimmed(2000).optional(),
    publication_proof_url: nullableTrimmed(500).optional(),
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

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("medpart_submissions")
      .update({
        ...parsed,
        reviewer_user_id: auth.userId,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui pengajuan medpart" });
    return apiOk({ submission: data });
  } catch (error) {
    return apiError(error);
  }
}
