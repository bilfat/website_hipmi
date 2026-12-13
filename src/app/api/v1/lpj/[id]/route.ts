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
  recordAuditLog,
} from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const patchLpjSchema = z
  .object({
    status: z.enum([
      "draft",
      "submitted",
      "in_review",
      "revision_needed",
      "approved",
      "rejected",
    ]),
    reviewer_notes: nullableTrimmed(2000).optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses LPJ ditolak", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "LPJ ID");

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("lpj_reports")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "LPJ tidak ditemukan", "NOT_FOUND");
    }
    assertActiveCabinetScope(auth.perms, data.cabinet_id);
    if (!auth.perms.isSystemAdmin && !auth.perms.canReviewLPJ &&
      data.submitter_user_id !== auth.userId &&
      !(data.project_id && auth.perms.managedProjectIds.includes(data.project_id))) {
      throw new ApiError(403, "Anda tidak berwenang membaca LPJ ini", "FORBIDDEN");
    }

    return apiOk({ lpj: data });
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
    assertValidId(id, "LPJ ID");
    const parsed = patchLpjSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("lpj_reports")
      .select("id, cabinet_id, submitter_user_id, title, status")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "LPJ tidak ditemukan", "NOT_FOUND");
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

    const isSubmitter = row.submitter_user_id === auth.userId;
    const isReviewer = auth.perms.canReviewLPJ;

    if (["in_review", "revision_needed", "approved", "rejected"].includes(parsed.status)) {
      if (!isReviewer) {
        throw new ApiError(
          403,
          "Anda tidak memiliki kewenangan Reviewer LPJ sesuai konfigurasi sistem",
          "LPJ_REVIEWER_REQUIRED",
        );
      }
      if (isSubmitter) {
        throw new ApiError(
          403,
          "Pelanggaran Separation of Duties: Pengaju LPJ tidak boleh menyetujui atau mereview LPJ buatannya sendiri",
          "SELF_APPROVAL_FORBIDDEN",
        );
      }
    }
    if (parsed.status === "draft") {
      if (!isSubmitter && !isReviewer) {
        throw new ApiError(403, "Anda tidak berwenang mengubah LPJ ini menjadi draf", "FORBIDDEN");
      }
      if (!["draft", "revision_needed"].includes(row.status)) {
        throw new ApiError(
          409,
          "LPJ yang sudah diajukan atau disetujui tidak dapat dikembalikan ke draf",
          "INVALID_STATUS_TRANSITION",
        );
      }
    }
    if (parsed.status === "submitted") {
      if (!isSubmitter && !isReviewer) {
        throw new ApiError(403, "Hanya pengaju LPJ yang dapat mengirim LPJ", "FORBIDDEN");
      }
      if (!isReviewer && !["draft", "revision_needed"].includes(row.status)) {
        throw new ApiError(
          409,
          "LPJ hanya dapat diajukan saat berstatus draf atau perlu revisi",
          "INVALID_STATUS_TRANSITION",
        );
      }
    }

    const patch: Record<string, unknown> = { status: parsed.status };
    if (isReviewer) {
      patch.reviewer_user_id = auth.userId;
      patch.reviewer_notes = parsed.reviewer_notes ?? null;
      if (parsed.status === "approved") {
        patch.approved_at = new Date().toISOString();
      }
    }

    const { data, error } = await admin
      .from("lpj_reports")
      .update(patch)
      .eq("id", row.id)
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui status LPJ" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await createUserNotification({
      userId: row.submitter_user_id,
      category: "lpj",
      title: `Status LPJ: ${row.title}`,
      message: `Status LPJ Anda diperbarui menjadi ${parsed.status}.`,
      sourceRoute: `/organization/lpj/${row.id}`,
    });
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_LPJ_STATUS",
      resourceType: "LpjReport",
      resourceId: row.id,
      beforeState: { status: row.status },
      afterState: { status: parsed.status },
    });

    return apiOk({ lpj: data });
  } catch (error) {
    return apiError(error);
  }
}
