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
import { appendRevisionNote } from "@/lib/correspondence-notes";
import { createUserNotification } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";

export const dynamic = "force-dynamic";

const updateCorrespondenceSchema = z
  .object({
    unit_name: z.string().trim().min(2).max(200).optional(),
    title: z.string().trim().min(2).max(250).optional(),
    destination_scope: z.enum(["internal", "external"]).optional(),
    destination_target: z.string().trim().min(2).max(250).optional(),
    event_name: z.string().trim().min(1).max(200).optional(),
    routing: z.enum(["Surat Umum", "Untuk Ditmawa"]).optional(),
    description: z.string().trim().max(4000).optional(),
    document_external_url: nullableTrimmed(500).optional(),
    document_key: nullableTrimmed(300).optional(),
    checklists: z.array(z.string().trim().min(1).max(300)).optional(),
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
        "approved_by_ditmawa",
        "revision_requested",
        "completed",
      ])
      .optional(),
    ditmawa_notes: nullableTrimmed(2000).optional(),
    reviewer_notes: nullableTrimmed(2000).optional(),
    toggle_checklist_id: z.string().uuid().optional(),
    toggle_checklist_checked: z.boolean().optional(),
    mark_all_checklists_done: z.boolean().optional(),
  })
  .strict();

function canUnitUserAccessCorrespondence(
  authPerms: {
    isSystemAdmin: boolean;
    isTopManagement: boolean;
    isSekum: boolean;
    managedProjectIds: string[];
    managedCompartmentIds: string[];
    managedFieldIds: string[];
  },
  row: {
    submitter_user_id: string;
    project_id?: string | null;
    compartment_id?: string | null;
    field_id?: string | null;
  },
  userId: string,
): boolean {
  if (authPerms.isSystemAdmin || authPerms.isTopManagement || authPerms.isSekum) {
    return true;
  }
  if (row.submitter_user_id === userId) return true;
  if (row.project_id && authPerms.managedProjectIds.includes(row.project_id)) {
    return true;
  }
  if (row.compartment_id && authPerms.managedCompartmentIds.includes(row.compartment_id)) {
    return true;
  }
  if (row.field_id && authPerms.managedFieldIds.includes(row.field_id)) {
    return true;
  }
  return false;
}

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

    const row = data as {
      cabinet_id: string;
      submitter_user_id: string;
      project_id: string | null;
      compartment_id?: string | null;
      field_id?: string | null;
    };
    assertActiveCabinetScope(auth.perms, row.cabinet_id);
    const canRead = canUnitUserAccessCorrespondence(auth.perms, row, auth.userId);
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
      .select(
        "*, correspondence_checklists(id, item_label, is_checked, checked_by, sort_order, checked_at)",
      )
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Pengajuan surat tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      project_id: string | null;
      compartment_id?: string | null;
      field_id?: string | null;
      submitter_user_id: string;
      title: string;
      status: string;
      reviewer_notes?: string | null;
      correspondence_checklists?: Array<{
        id: string;
        item_label: string;
        is_checked: boolean;
        checked_by?: string | null;
        sort_order?: number | null;
        checked_at?: string | null;
      }>;
    };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const isReviewer = auth.perms.canReviewLetter;
    const isSubmitter =
      row.submitter_user_id === auth.userId ||
      (row.project_id ? auth.perms.managedProjectIds.includes(row.project_id) : false) ||
      (row.compartment_id
        ? auth.perms.managedCompartmentIds.includes(row.compartment_id)
        : false) ||
      (row.field_id ? auth.perms.managedFieldIds.includes(row.field_id) : false);

    const patch: Record<string, unknown> = {};

    if (parsed.toggle_checklist_id) {
      if (!isReviewer) {
        throw new ApiError(
          403,
          "Hanya Sekretaris Umum yang dapat mencentang kelengkapan surat",
          "SEKUM_REQUIRED",
        );
      }
      const checkedAtIso = parsed.toggle_checklist_checked ? new Date().toISOString() : null;
      await admin
        .from("correspondence_checklists")
        .update({
          is_checked: Boolean(parsed.toggle_checklist_checked),
          checked_by: auth.userId,
          checked_at: checkedAtIso,
        })
        .eq("id", parsed.toggle_checklist_id)
        .eq("correspondence_id", row.id);

      if (row.correspondence_checklists) {
        row.correspondence_checklists = row.correspondence_checklists.map((c) =>
          c.id === parsed.toggle_checklist_id
            ? {
                ...c,
                is_checked: Boolean(parsed.toggle_checklist_checked),
                checked_by: auth.userId,
                checked_at: checkedAtIso,
              }
            : c,
        );
      }

      if (parsed.status === undefined) {
        const list = row.correspondence_checklists ?? [];
        const allChecked = list.length > 0 && list.every((c) => Boolean(c.is_checked));
        if (allChecked && row.status !== "completed") {
          patch.status = "completed";
          patch.reviewer_user_id = auth.userId;
          patch.completed_at = new Date().toISOString();
        } else if (!allChecked && row.status === "completed") {
          patch.status = "in_review";
          patch.reviewer_user_id = auth.userId;
          patch.completed_at = null;
        } else if (
          parsed.toggle_checklist_checked &&
          (row.status === "submitted" || row.status === "revision_needed")
        ) {
          patch.status = "in_review";
          patch.reviewer_user_id = auth.userId;
        }
      }
    }

    if (parsed.mark_all_checklists_done) {
      if (!isReviewer) {
        throw new ApiError(
          403,
          "Hanya Sekretaris Umum yang dapat menyelesaikan ceklis surat",
          "SEKUM_REQUIRED",
        );
      }
      await admin
        .from("correspondence_checklists")
        .update({
          is_checked: true,
          checked_by: auth.userId,
          checked_at: new Date().toISOString(),
        })
        .eq("correspondence_id", row.id);
      patch.status = "completed";
      patch.reviewer_user_id = auth.userId;
      patch.completed_at = new Date().toISOString();
    }
    const hasContentEdits =
      parsed.unit_name !== undefined ||
      parsed.title !== undefined ||
      parsed.destination_scope !== undefined ||
      parsed.destination_target !== undefined ||
      parsed.event_name !== undefined ||
      parsed.routing !== undefined ||
      parsed.description !== undefined ||
      parsed.document_external_url !== undefined ||
      parsed.document_key !== undefined ||
      parsed.checklists !== undefined;

    if (hasContentEdits) {
      if (!isSubmitter && !isReviewer) {
        throw new ApiError(403, "Anda tidak berwenang menyunting isi surat ini", "FORBIDDEN");
      }
      if (["approved", "completed"].includes(row.status)) {
        throw new ApiError(
          409,
          "Isi surat yang telah disetujui atau selesai tidak dapat disunting lagi",
          "LETTER_LOCKED",
        );
      }
      if (!isReviewer && !["draft", "revision_needed"].includes(row.status)) {
        throw new ApiError(
          409,
          "Isi surat hanya dapat disunting saat berstatus draf atau perlu revisi",
          "INVALID_STATUS",
        );
      }
      if (parsed.unit_name !== undefined) patch.unit_name = parsed.unit_name;
      if (parsed.title !== undefined) patch.title = parsed.title;
      if (parsed.destination_scope !== undefined) patch.destination_scope = parsed.destination_scope;
      if (parsed.destination_target !== undefined) patch.destination_target = parsed.destination_target;
      if (parsed.event_name !== undefined) patch.event_name = parsed.event_name;
      if (parsed.routing !== undefined) patch.routing = parsed.routing;
      if (parsed.description !== undefined) patch.description = parsed.description;
      if (parsed.document_external_url !== undefined) {
        patch.document_external_url = parsed.document_external_url;
      }
      if (parsed.document_key !== undefined) patch.document_key = parsed.document_key;

      if (parsed.checklists !== undefined) {
        await admin.from("correspondence_checklists").delete().eq("correspondence_id", row.id);
        if (parsed.checklists.length > 0) {
          await admin.from("correspondence_checklists").insert(
            parsed.checklists.map((itemLabel, idx) => ({
              correspondence_id: row.id,
              item_label: itemLabel,
              is_checked: false,
              sort_order: idx,
            })),
          );
        }
      }
    }

    if (parsed.status !== undefined) {
      if ((parsed.status === "draft" || parsed.status === "submitted") && isSubmitter && !isReviewer) {
        if (!["draft", "revision_needed"].includes(row.status)) {
          throw new ApiError(
            409,
            "Surat hanya dapat dikirim ulang saat berstatus draf atau perlu revisi",
            "INVALID_STATUS_TRANSITION",
          );
        }
        patch.status = parsed.status;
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
    if (parsed.ditmawa_notes !== undefined) {
      if (!isReviewer) {
        throw new ApiError(403, "Hanya Sekretaris Umum yang dapat menambahkan catatan Ditmawa", "SEKUM_REQUIRED");
      }
      patch.ditmawa_notes = parsed.ditmawa_notes;
    }
    if (parsed.reviewer_notes !== undefined) {
      if (!isReviewer) {
        throw new ApiError(403, "Hanya Sekretaris Umum yang dapat menambahkan catatan review", "SEKUM_REQUIRED");
      }
      if (parsed.reviewer_notes && parsed.status === "revision_needed") {
        patch.reviewer_notes = appendRevisionNote(row.reviewer_notes, parsed.reviewer_notes);
      } else if (parsed.reviewer_notes) {
        patch.reviewer_notes = parsed.reviewer_notes;
      }
    }

    let refreshed: unknown = null;
    if (Object.keys(patch).length > 0) {
      const { data: updatedRow, error: updateErr } = await admin
        .from("correspondence_requests")
        .update(patch)
        .eq("id", row.id)
        .select(
          "*, correspondence_checklists(id, item_label, is_checked, checked_by, sort_order, checked_at)",
        )
        .single();
      if (updateErr) {
        throwMappedDbError(updateErr, { defaultMessage: "Gagal memperbarui pengajuan surat" });
      }
      refreshed = updatedRow;
    } else if (parsed.toggle_checklist_id && !hasContentEdits && !parsed.mark_all_checklists_done) {
      refreshed = row;
    } else {
      const { data: freshRow } = await admin
        .from("correspondence_requests")
        .select(
          "*, correspondence_checklists(id, item_label, is_checked, checked_by, sort_order, checked_at)",
        )
        .eq("id", row.id)
        .single();
      refreshed = freshRow;
    }

    const nextStatus = typeof patch.status === "string" ? patch.status : null;
    if (nextStatus && nextStatus !== row.status) {
      const revNote =
        typeof patch.reviewer_notes === "string" && patch.reviewer_notes.trim()
          ? patch.reviewer_notes.trim()
          : "";
      const notifMessage =
        nextStatus === "revision_needed" && revNote
          ? `Surat membutuhkan revisi. Alasan Sekum: "${revNote}"`
          : nextStatus === "completed"
            ? `Seluruh kebutuhan surat "${row.title}" telah diverifikasi selesai oleh Sekum.`
            : `Status pengajuan surat Anda kini: ${nextStatus}.`;

      await createUserNotification({
        userId: row.submitter_user_id,
        category: "correspondence",
        title: `Status Surat Diperbarui: ${row.title}`,
        message: notifMessage,
        sourceRoute: `/organization/correspondence`,
      });
    }

    return apiOk({ request: refreshed });
  } catch (error) {
    return apiError(error);
  }
}
