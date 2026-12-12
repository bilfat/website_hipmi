import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateFeedbackSchema = z
  .object({
    status: z.enum(["submitted", "under_review", "routed_to_unit", "in_progress", "closed"]).optional(),
    routed_compartment_id: z.string().uuid().optional().nullable(),
    routed_unit_label: nullableTrimmed(200).optional(),
    routed_unit_name: nullableTrimmed(200).optional(),
    followup_notes: nullableTrimmed(2000).optional(),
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

    const updatePayload: Record<string, unknown> = {
      handled_by: auth.userId,
    };
    if (parsed.status !== undefined) updatePayload.status = parsed.status;
    if (parsed.routed_compartment_id !== undefined) {
      updatePayload.routed_compartment_id = parsed.routed_compartment_id;
    }
    if (parsed.routed_unit_label !== undefined || parsed.routed_unit_name !== undefined) {
      updatePayload.routed_unit_label = parsed.routed_unit_label ?? parsed.routed_unit_name ?? null;
    }
    if (parsed.followup_notes !== undefined || parsed.internal_notes !== undefined) {
      updatePayload.followup_notes = parsed.followup_notes ?? parsed.internal_notes ?? null;
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("feedback_submissions")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui masukan" });
    return apiOk({ feedback: data });
  } catch (error) {
    return apiError(error);
  }
}
