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

const patchFundSchema = z
  .object({
    action: z.enum([
      "review",
      "disburse_tranche",
      "confirm_tranche",
      "settle",
    ]),
    status: z
      .enum(["in_review", "revision_needed", "approved", "rejected"])
      .optional(),
    approved_amount: z.number().int().nonnegative().optional(),
    reviewer_notes: nullableTrimmed(2000).optional(),
    // For disburse_tranche
    tranche_number: z.number().int().positive().optional(),
    amount: z.number().int().positive().optional(),
    proof_object_key: nullableTrimmed(300).optional(),
    proof_file_name: nullableTrimmed(200).optional(),
    // For confirm_tranche
    tranche_id: z.string().uuid().optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Fund Request ID");

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("fund_requests")
      .select(
        "*, fund_disbursement_tranches(id, tranche_number, amount, disbursement_status, proof_object_key, proof_file_name, transferred_by, transferred_at, confirmed_by, confirmed_at)",
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Pengajuan dana tidak ditemukan", "NOT_FOUND");
    }
    assertActiveCabinetScope(auth.perms, data.cabinet_id);
    if (
      !auth.perms.isSystemAdmin && !auth.perms.isTopManagement && !auth.perms.isSekum && !auth.perms.isBendum &&
      data.submitter_user_id !== auth.userId &&
      !(data.project_id && auth.perms.managedProjectIds.includes(data.project_id))
    ) {
      throw new ApiError(403, "Anda tidak berwenang membaca pengajuan ini", "FORBIDDEN");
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
    assertValidId(id, "Fund Request ID");
    const parsed = patchFundSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("fund_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Pengajuan dana tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      project_id: string | null;
      submitter_user_id: string;
      purpose: string;
      status: string;
    };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    if (parsed.action === "review") {
      if (!auth.perms.isBendum) {
        throw new ApiError(403, "Hanya Bendahara Umum yang dapat mereview RAB", "BENDUM_REQUIRED");
      }
      const { error } = await admin
        .from("fund_requests")
        .update({
          status: parsed.status ?? "in_review",
          approved_amount: parsed.approved_amount ?? null,
          reviewer_user_id: auth.userId,
          reviewer_notes: parsed.reviewer_notes ?? null,
        })
        .eq("id", row.id);
      if (error) throwMappedDbError(error, { defaultMessage: "Gagal mereview pengajuan dana" });

      await createUserNotification({
        userId: row.submitter_user_id,
        category: "finance",
        title: `Review Pengajuan Dana: ${row.purpose}`,
        message: `Status pengajuan dana Anda kini: ${parsed.status ?? "in_review"}.`,
        sourceRoute: `/organization/finance/requests/${row.id}`,
      });
    } else if (parsed.action === "disburse_tranche") {
      if (!auth.perms.isBendum) {
        throw new ApiError(403, "Hanya Bendahara Umum yang dapat mencairkan dana", "BENDUM_REQUIRED");
      }
      if (!parsed.amount || !parsed.proof_object_key) {
        throw new ApiError(400, "Nominal dan bukti transfer pencairan wajib diisi", "PROOF_REQUIRED");
      }
      const { error: rpcErr } = await admin.rpc("disburse_fund_tranche", {
        p_fund_request_id: row.id,
        p_amount: parsed.amount,
        p_proof_object_key: parsed.proof_object_key,
        p_proof_file_name: parsed.proof_file_name ?? "bukti-transfer",
        p_actor_id: auth.userId,
      });
      if (rpcErr) {
        throw new ApiError(409, rpcErr.message || "Gagal mencairkan termin dana", "DISBURSE_FAILED");
      }
    } else if (parsed.action === "confirm_tranche") {
      if (!parsed.tranche_id) {
        throw new ApiError(400, "tranche_id wajib diisi", "TRANCHE_ID_REQUIRED");
      }
      let canConfirm = row.submitter_user_id === auth.userId ||
        Boolean(row.project_id && auth.perms.managedProjectIds.includes(row.project_id));
      if (!canConfirm && row.project_id && auth.perms.isKakom) {
        const { data: project } = await admin.from("projects")
          .select("compartment_id").eq("id", row.project_id).maybeSingle();
        canConfirm = Boolean(project?.compartment_id &&
          auth.perms.managedCompartmentIds.includes(project.compartment_id));
      }
      if (!canConfirm) {
        throw new ApiError(403, "Hanya pengaju atau pengelola proker yang dapat mengonfirmasi penerimaan termin", "RECIPIENT_REQUIRED");
      }
      const { data: updated, error } = await admin
        .from("fund_disbursement_tranches")
        .update({
          disbursement_status: "confirmed",
          confirmed_by: auth.userId,
          confirmed_at: new Date().toISOString(),
        })
        .eq("id", parsed.tranche_id)
        .eq("fund_request_id", row.id)
        .eq("disbursement_status", "transferred")
        .select("id")
        .maybeSingle();
      if (error) throwMappedDbError(error, { defaultMessage: "Gagal mengonfirmasi penerimaan dana" });
      if (!updated) throw new ApiError(409, "Termin tidak ditemukan atau sudah diproses", "TRANCHE_NOT_CONFIRMABLE");
    } else if (parsed.action === "settle") {
      if (!auth.perms.isBendum) {
        throw new ApiError(403, "Hanya Bendahara Umum yang dapat menandai pengajuan tuntas (settled)", "BENDUM_REQUIRED");
      }
      const { error } = await admin
        .from("fund_requests")
        .update({
          status: "settled",
          settled_by: auth.userId,
          settled_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (error) throwMappedDbError(error, { defaultMessage: "Gagal menandai pengajuan tuntas" });
    }

    const { data: refreshed } = await admin
      .from("fund_requests")
      .select(
        "*, fund_disbursement_tranches(id, tranche_number, amount, disbursement_status, proof_object_key, proof_file_name, transferred_by, transferred_at, confirmed_by, confirmed_at)",
      )
      .eq("id", row.id)
      .single();

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: `FUND_REQUEST_${parsed.action.toUpperCase()}`,
      resourceType: "FundRequest",
      resourceId: row.id,
      beforeState: { status: row.status },
      afterState: refreshed,
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: `memproses pengajuan dana (${parsed.action})`,
      target: row.purpose,
      module: "Keuangan",
    });

    return apiOk({ request: refreshed });
  } catch (error) {
    return apiError(error);
  }
}
