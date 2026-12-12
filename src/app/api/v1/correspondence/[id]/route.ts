import { z } from "zod";
import {
  assertCabinetActive,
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
import {
  createUserNotification,
  recordActivityLog,
  recordAuditLog,
} from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const updateCorrespondenceSchema = z
  .object({
    status: z
      .enum([
        "draft",
        "submitted",
        "in_review",
        "revision_needed",
        "approved",
        "completed",
        "rejected",
      ])
      .optional(),
    ditmawa_status: z
      .enum([
        "not_required",
        "not_dispatched",
        "submitted_to_ditmawa",
        "under_review_ditmawa",
        "revision_needed_ditmawa",
        "approved_ditmawa",
      ])
      .optional(),
    reviewer_notes: nullableTrimmed(2000).optional(),
    toggle_checklist_id: z.string().uuid().optional(),
    toggle_checklist_checked: z.boolean().optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Correspondence ID");

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("correspondence_requests")
      .select(
        "*, correspondence_checklists(id, item_label, is_checked, checked_by, sort_order, checked_at)",
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Pengajuan surat tidak ditemukan", "NOT_FOUND");
    }

    const row = data as { cabinet_id: string; submitter_user_id: string; project_id: string | null };
    assertActiveCabinetScope(auth.perms, row.cabinet_id);
    const canRead =
      auth.perms.isSystemAdmin ||
      auth.perms.isTopManagement ||
      auth.perms.isSekum ||
      row.submitter_user_id === auth.userId ||
      (row.project_id && auth.perms.managedProjectIds.includes(row.project_id));
    if (!canRead) {
      throw new ApiError(403, "Anda tidak memiliki akses ke surat ini", "FORBIDDEN");
    }

    return apiOk({ request: data });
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
    const { id } = await context.params;
    assertValidId(id, "Correspondence ID");
    const parsed = updateCorrespondenceSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("correspondence_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Pengajuan surat tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      submitter_user_id: string;
      title: string;
      status: string;
    };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const isReviewer = auth.perms.canReviewLetter;
    const isSubmitter = row.submitter_user_id === auth.userId;

    if (parsed.toggle_checklist_id) {
      if (!isReviewer) {
        throw new ApiError(
          403,
          "Hanya Sekretaris Umum yang dapat mencentang kelengkapan surat",
          "SEKUM_REQUIRED",
        );
      }
      await admin
        .from("correspondence_checklists")
        .update({
          is_checked: Boolean(parsed.toggle_checklist_checked),
          checked_by: auth.userId,
          checked_at: parsed.toggle_checklist_checked ? new Date().toISOString() : null,
        })
        .eq("id", parsed.toggle_checklist_id)
        .eq("correspondence_id", row.id);
    }

    const patch: Record<string, unknown> = {};
    if (parsed.status !== undefined) {
      if (parsed.status === "submitted" && isSubmitter) {
        patch.status = "submitted";
      } else if (isReviewer) {
        patch.status = parsed.status;
        patch.reviewer_user_id = auth.userId;
        if (parsed.status === "completed") {
          patch.completed_at = new Date().toISOString();
        }
      } else {
        throw new ApiError(
          403,
          "Hanya Sekretaris Umum yang dapat mengubah status review surat",
          "SEKUM_REQUIRED",
        );
      }
    }
    if (parsed.ditmawa_status !== undefined) {
      if (!isReviewer) {
        throw new ApiError(403, "Hanya Sekretaris Umum yang dapat memperbarui status Ditmawa", "SEKUM_REQUIRED");
      }
      patch.ditmawa_status = parsed.ditmawa_status;
    }
    if (parsed.reviewer_notes !== undefined) {
      if (!isReviewer) {
        throw new ApiError(403, "Hanya Sekretaris Umum yang dapat menambahkan catatan review", "SEKUM_REQUIRED");
      }
      patch.reviewer_notes = parsed.reviewer_notes;
    }

    if (Object.keys(patch).length > 0) {
      const { error: updateErr } = await admin
        .from("correspondence_requests")
        .update(patch)
        .eq("id", row.id);
      if (updateErr) {
        throwMappedDbError(updateErr, { defaultMessage: "Gagal memperbarui pengajuan surat" });
      }
    }

    const { data: refreshed } = await admin
      .from("correspondence_requests")
      .select(
        "*, correspondence_checklists(id, item_label, is_checked, checked_by, sort_order, checked_at)",
      )
      .eq("id", row.id)
      .single();

    if (parsed.status && parsed.status !== row.status) {
      const actorName = await resolveActorName(admin, auth.userId, auth.email);
      await createUserNotification({
        userId: row.submitter_user_id,
        category: "correspondence",
        title: `Status Surat Diperbarui: ${row.title}`,
        message: `Status pengajuan surat Anda kini: ${parsed.status}.`,
        sourceRoute: `/organization/correspondence/${row.id}`,
      });
      await recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "UPDATE_CORRESPONDENCE_STATUS",
        resourceType: "CorrespondenceRequest",
        resourceId: row.id,
        beforeState: { status: row.status },
        afterState: { status: parsed.status },
      });
      await recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "memperbarui status surat",
        target: `${row.title} -> ${parsed.status}`,
        module: "Persuratan",
      });
    }

    return apiOk({ request: refreshed });
  } catch (error) {
    return apiError(error);
  }
}
