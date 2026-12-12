import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateFeedbackSchema = z
  .object({
    status: z.enum(["submitted", "under_review", "routed_to_unit", "in_progress", "closed"]).optional(),
    routed_unit_name: nullableTrimmed(200).optional(),
    internal_notes: nullableTrimmed(2000).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (auth.perms.isSystemAdmin || !auth.perms.canManageFeedback) {
      throw new ApiError(403, "Hanya kompartemen berwenang yang dapat mengelola Kotak Suara", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Feedback ID");
    const parsed = updateFeedbackSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("feedback_submissions")
      .update({
        ...parsed,
        handled_by: auth.userId,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui masukan" });
    return apiOk({ feedback: data });
  } catch (error) {
    return apiError(error);
  }
}
