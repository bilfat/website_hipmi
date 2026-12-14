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

const fundRequestItemSchema = z
  .object({
    description: z.string().trim().min(1).max(300),
    amount: z.number().int().positive(),
  })
  .strict();

const patchFundSchema = z
  .object({
    action: z.enum([
      "review",
      "resubmit",
      "disburse_tranche",
      "confirm_tranche",
      "settle",
    ]),
    status: z
      .enum(["draft", "submitted", "in_review", "revision_needed", "approved", "rejected"])
      .optional(),
    approved_amount: z.number().int().nonnegative().optional(),
    reviewer_notes: nullableTrimmed(2000).optional(),
    // For resubmit
    unit_name: z.string().trim().min(2).max(200).optional(),
    purpose: z.string().trim().min(3).max(2000).optional(),
    requested_amount: z.number().int().positive().optional(),
    items: z.array(fundRequestItemSchema).min(1).max(100).optional(),
    proposal_external_url: nullableTrimmed(500).optional(),
    disbursement_bank: nullableTrimmed(80).optional(),
    disbursement_account_number: nullableTrimmed(80).optional(),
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
        "*, fund_request_items(id, description, amount, sort_order), fund_disbursement_tranches(id, tranche_number, amount, disbursement_status, proof_object_key, proof_file_name, transferred_by, transferred_at, confirmed_by, confirmed_at)",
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
      unit_name: string;
      purpose: string;
      requested_amount: number;
      approved_amount: number | null;
      status: string;
    };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    if (parsed.action === "resubmit") {
      const canEdit =
        row.submitter_user_id === auth.userId ||
        Boolean(row.project_id && auth.perms.managedProjectIds.includes(row.project_id));
      if (!canEdit) {
        throw new ApiError(403, "Hanya pengaju atau pengelola proker yang dapat merevisi pengajuan", "FORBIDDEN");
      }
      if (!["draft", "revision_needed"].includes(row.status)) {
        throw new ApiError(409, "Pengajuan hanya dapat diedit saat status Draf atau Perlu Revisi", "INVALID_STATUS");
      }
      const nextStatus = parsed.status === "draft" ? "draft" : "submitted";
      const computedAmount = parsed.items
        ? parsed.items.reduce((sum, item) => sum + item.amount, 0)
        : parsed.requested_amount ?? row.requested_amount;

      const { error: updErr } = await admin
        .from("fund_requests")
        .update({
          unit_name: parsed.unit_name ?? row.unit_name,
          purpose: parsed.purpose ?? row.purpose,
          requested_amount: computedAmount,
          ...(parsed.proposal_external_url !== undefined
            ? { proposal_external_url: parsed.proposal_external_url }
            : {}),
          ...(parsed.disbursement_bank !== undefined
            ? { disbursement_bank: parsed.disbursement_bank }
            : {}),
          ...(parsed.disbursement_account_number !== undefined
            ? { disbursement_account_number: parsed.disbursement_account_number }
            : {}),
          status: nextStatus,
        })
        .eq("id", row.id);
      if (updErr) throwMappedDbError(updErr, { defaultMessage: "Gagal memperbarui pengajuan dana" });

      if (parsed.items && parsed.items.length > 0) {
        await admin.from("fund_request_items").delete().eq("fund_request_id", row.id);
        const { error: itemsErr } = await admin.from("fund_request_items").insert(
          parsed.items.map((item, idx) => ({
            fund_request_id: row.id,
            description: item.description,
            amount: item.amount,
            sort_order: idx,
          })),
        );
        if (itemsErr) throwMappedDbError(itemsErr, { defaultMessage: "Gagal memperbarui rincian RAB" });
      }
    } else if (parsed.action === "review") {
      if (!auth.perms.isBendum) {
        throw new ApiError(403, "Hanya Bendahara Umum yang dapat mereview RAB", "BENDUM_REQUIRED");
      }
      if (row.submitter_user_id === auth.userId) {
        throw new ApiError(403, "Tidak dapat menyetujui pengajuan dana milik sendiri", "SELF_APPROVAL_FORBIDDEN");
      }
      if (!["draft", "submitted", "in_review", "revision_needed"].includes(row.status)) {
        throw new ApiError(409, `Pengajuan berstatus ${row.status} tidak dapat direview ulang`, "INVALID_STATUS");
      }
      const nextReviewStatus = parsed.status ?? "in_review";
      if (!["in_review", "revision_needed", "approved", "rejected"].includes(nextReviewStatus)) {
        throw new ApiError(400, "Status review tidak valid", "INVALID_REVIEW_STATUS");
      }
      if (nextReviewStatus === "approved" && (!parsed.approved_amount || parsed.approved_amount <= 0)) {
        throw new ApiError(400, "Nominal disetujui wajib lebih dari 0 saat menyetujui RAB", "APPROVED_AMOUNT_REQUIRED");
      }
      const { error } = await admin
        .from("fund_requests")
        .update({
          status: nextReviewStatus,
          approved_amount:
            nextReviewStatus === "approved" ? parsed.approved_amount ?? row.requested_amount : null,
          reviewer_user_id: auth.userId,
          reviewer_notes: parsed.reviewer_notes ?? null,
        })
        .eq("id", row.id);
      if (error) throwMappedDbError(error, { defaultMessage: "Gagal mereview pengajuan dana" });

      await createUserNotification({
        userId: row.submitter_user_id,
        category: "finance",
        title: `Review Pengajuan Dana: ${row.purpose}`,
        message: `Status pengajuan dana Anda kini: ${nextReviewStatus}.`,
        sourceRoute: `/organization/finance/requests/${row.id}`,
      });
    } else if (parsed.action === "disburse_tranche") {
      if (!auth.perms.isBendum) {
        throw new ApiError(403, "Hanya Bendahara Umum yang dapat mencairkan dana", "BENDUM_REQUIRED");
      }
      if (row.submitter_user_id === auth.userId) {
        throw new ApiError(403, "Tidak dapat mencairkan pengajuan dana milik sendiri", "SELF_DISBURSE_FORBIDDEN");
      }
      if (!["approved", "partially_disbursed"].includes(row.status)) {
        throw new ApiError(
          409,
          `Pengajuan berstatus "${row.status}" belum disetujui atau sudah selesai dicairkan`,
          "DISBURSE_INVALID_STATUS",
        );
      }
      if (!parsed.amount || !parsed.proof_object_key) {
        throw new ApiError(400, "Nominal dan bukti transfer pencairan wajib diisi", "PROOF_REQUIRED");
      }

      const maxApproved = Number(row.approved_amount ?? row.requested_amount ?? 0);
      const { data: existingTranches, error: trErr } = await admin
        .from("fund_disbursement_tranches")
        .select("id, tranche_number, amount, disbursement_status")
        .eq("fund_request_id", row.id)
        .order("tranche_number", { ascending: true });
      if (trErr) throwMappedDbError(trErr, { defaultMessage: "Gagal memeriksa termin pencairan" });

      const tranches = (existingTranches ?? []) as Array<{
        id: string;
        tranche_number: number;
        amount: number;
        disbursement_status: string;
      }>;
      const alreadyDisbursed = tranches
        .filter((t) => t.disbursement_status === "transferred" || t.disbursement_status === "confirmed")
        .reduce((sum, t) => sum + Number(t.amount || 0), 0);

      if (alreadyDisbursed + parsed.amount > maxApproved) {
        throw new ApiError(
          409,
          `Total pencairan (Rp ${(alreadyDisbursed + parsed.amount).toLocaleString("id-ID")}) melebihi nominal disetujui (Rp ${maxApproved.toLocaleString("id-ID")})`,
          "DISBURSEMENT_EXCEEDS_APPROVED",
        );
      }

      const matchingPending = parsed.tranche_number
        ? tranches.find((t) => t.tranche_number === parsed.tranche_number && t.disbursement_status === "pending")
        : undefined;
      const targetTrancheNumber =
        matchingPending?.tranche_number ??
        (tranches.reduce((max, t) => Math.max(max, t.tranche_number), 0) + 1);

      let insertedPendingId: string | null = null;
      if (!matchingPending) {
        const { data: newTranche, error: insTrErr } = await admin
          .from("fund_disbursement_tranches")
          .insert({
            fund_request_id: row.id,
            tranche_number: targetTrancheNumber,
            amount: parsed.amount,
            disbursement_status: "pending",
          })
          .select("id")
          .single();
        if (insTrErr || !newTranche) {
          throwMappedDbError(insTrErr, { defaultMessage: "Gagal membuat baris termin pencairan" });
        }
        insertedPendingId = (newTranche as { id: string }).id;
      }

      const { error: rpcErr } = await admin.rpc("disburse_fund_tranche", {
        p_fund_request_id: row.id,
        p_tranche_number: targetTrancheNumber,
        p_proof_key: parsed.proof_object_key,
        p_proof_file_name: parsed.proof_file_name ?? "bukti-transfer",
        p_actor_id: auth.userId,
      });
      if (rpcErr) {
        if (insertedPendingId) {
          await admin.from("fund_disbursement_tranches").delete().eq("id", insertedPendingId);
        }
        throw new ApiError(409, rpcErr.message || "Gagal mencairkan termin dana", "DISBURSE_FAILED");
      }

      if (alreadyDisbursed + parsed.amount >= maxApproved) {
        const { error: fullErr } = await admin
          .from("fund_requests")
          .update({ status: "fully_disbursed" })
          .eq("id", row.id);
        if (fullErr) throwMappedDbError(fullErr, { defaultMessage: "Gagal memperbarui status fully_disbursed" });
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
      if (row.status !== "fully_disbursed") {
        throw new ApiError(
          409,
          "Pengajuan hanya dapat ditandai tuntas (settled) setelah seluruh dana cair (fully_disbursed)",
          "SETTLE_INVALID_STATUS",
        );
      }
      const { data: tranches } = await admin
        .from("fund_disbursement_tranches")
        .select("id, disbursement_status")
        .eq("fund_request_id", row.id);
      const allConfirmed =
        Array.isArray(tranches) &&
        tranches.length > 0 &&
        tranches.every((t) => t.disbursement_status === "confirmed");
      if (!allConfirmed) {
        throw new ApiError(
          409,
          "Seluruh termin pencairan wajib dikonfirmasi diterima oleh unit penerima sebelum ditandai tuntas",
          "TRANCHES_NOT_CONFIRMED",
        );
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
        "*, fund_request_items(id, description, amount, sort_order), fund_disbursement_tranches(id, tranche_number, amount, disbursement_status, proof_object_key, proof_file_name, transferred_by, transferred_at, confirmed_by, confirmed_at)",
      )
      .eq("id", row.id)
      .single();

    let disbursedTx: Record<string, unknown> | null = null;
    if (parsed.action === "disburse_tranche") {
      const { data: latestTx } = await admin
        .from("finance_transactions")
        .select("*")
        .eq("reference_id", row.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      disbursedTx = (latestTx as Record<string, unknown> | null) ?? null;
    }

    await Promise.all([
      recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: `FUND_REQUEST_${parsed.action.toUpperCase()}`,
        resourceType: "FundRequest",
        resourceId: row.id,
        beforeState: { status: row.status },
        afterState: refreshed,
      }),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: `memproses pengajuan dana (${parsed.action})`,
        target: row.purpose,
        module: "Keuangan",
      }),
    ]);

    return apiOk({
      request: refreshed,
      ...(disbursedTx ? { transaction: disbursedTx } : {}),
    });
  } catch (error) {
    return apiError(error);
  }
}
