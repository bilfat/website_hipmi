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
import { serializeFinanceTransaction } from "@/lib/server/finance-sync";
import { recordAuditLog } from "@/lib/server/logging";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const patchTxSchema = z
  .object({
    status: z.enum(["posted", "rejected"]).optional(),
    rejection_reason: nullableTrimmed(1000).optional(),
    tx_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    type: z.enum(["income", "expense", "transfer"]).optional(),
    activity_name: z.string().trim().max(180).optional(),
    category: z.string().trim().min(2).max(120).optional(),
    amount: z.number().int().positive().optional(),
    description: z.string().trim().max(2000).optional(),
    source_account: z.string().trim().min(2).max(150).optional(),
    destination_account: nullableTrimmed(150).optional(),
    reference_code: nullableTrimmed(120).optional(),
    proof_object_key: nullableTrimmed(300).optional(),
    proof_file_name: nullableTrimmed(200).optional(),
    proof_external_url: nullableTrimmed(600).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Transaction ID");
    const parsed = patchTxSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("finance_transactions")
      .select("id, cabinet_id, status, recorded_by, tranche_id, linked_transaction_id")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Transaksi tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      status: string;
      recorded_by: string;
      tranche_id: string | null;
      linked_transaction_id: string | null;
    };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const isStatusReview = parsed.status !== undefined;
    if (isStatusReview && !auth.perms.isBendum) {
      throw new ApiError(
        403,
        "Hanya Bendahara Umum yang dapat memverifikasi atau menolak transaksi kas pusat",
        "BENDUM_REQUIRED",
      );
    }

    const isContentEdit =
      parsed.tx_date !== undefined ||
      parsed.type !== undefined ||
      parsed.activity_name !== undefined ||
      parsed.category !== undefined ||
      parsed.amount !== undefined ||
      parsed.description !== undefined ||
      parsed.source_account !== undefined ||
      parsed.destination_account !== undefined ||
      parsed.reference_code !== undefined ||
      parsed.proof_object_key !== undefined ||
      parsed.proof_external_url !== undefined;

    if (isContentEdit) {
      if (!auth.perms.isBendum && row.recorded_by !== auth.userId) {
        throw new ApiError(403, "Anda tidak berwenang mengubah transaksi ini", "FORBIDDEN");
      }
      if (row.tranche_id) {
        throw new ApiError(409, "Transaksi pencairan termin otomatis tidak dapat diubah manual", "TRANCHE_TX_LOCKED");
      }
      if (!auth.perms.isBendum && row.status === "posted") {
        throw new ApiError(409, "Transaksi yang sudah posted tidak dapat diubah oleh non-Bendum", "POSTED_TX_LOCKED");
      }
    }

    const updatePayload: Record<string, unknown> = {};
    if (parsed.tx_date !== undefined) updatePayload.tx_date = parsed.tx_date;
    if (parsed.type !== undefined) updatePayload.type = parsed.type;
    if (parsed.activity_name !== undefined) updatePayload.activity_name = parsed.activity_name;
    if (parsed.category !== undefined) updatePayload.category = parsed.category;
    if (parsed.amount !== undefined) updatePayload.amount = parsed.amount;
    if (parsed.description !== undefined) updatePayload.description = parsed.description;
    if (parsed.source_account !== undefined) updatePayload.source_account = parsed.source_account;
    if (parsed.destination_account !== undefined) updatePayload.destination_account = parsed.destination_account;
    if (parsed.reference_code !== undefined) updatePayload.reference_code = parsed.reference_code;
    if (parsed.proof_object_key !== undefined) updatePayload.proof_object_key = parsed.proof_object_key;
    if (parsed.proof_file_name !== undefined) updatePayload.proof_file_name = parsed.proof_file_name;
    if (parsed.proof_external_url !== undefined) updatePayload.proof_external_url = parsed.proof_external_url;

    if (parsed.status !== undefined) {
      if (parsed.status === "rejected" && !(parsed.rejection_reason ?? "").trim()) {
        throw new ApiError(400, "Alasan penolakan/pembatalan wajib diisi", "REASON_REQUIRED");
      }
      updatePayload.status = parsed.status;
      updatePayload.confirmed_by = auth.userId;
      updatePayload.confirmed_at = new Date().toISOString();
      updatePayload.rejection_reason = parsed.status === "rejected" ? parsed.rejection_reason ?? null : null;
    }

    const { data, error } = await admin
      .from("finance_transactions")
      .update(updatePayload)
      .eq("id", row.id)
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui status transaksi" });
    }

    // Keep linked two-wallet partner synchronized when rejecting/confirming transfer
    let linkedUpdated: Record<string, unknown> | null = null;
    if (parsed.status !== undefined && row.linked_transaction_id) {
      const { data: partnerData } = await admin
        .from("finance_transactions")
        .update({
          status: parsed.status,
          confirmed_by: auth.userId,
          confirmed_at: new Date().toISOString(),
          rejection_reason:
            parsed.status === "rejected" ? parsed.rejection_reason ?? null : null,
        })
        .eq("id", row.linked_transaction_id)
        .select("*")
        .single();
      if (partnerData) linkedUpdated = partnerData as Record<string, unknown>;
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: isStatusReview ? "REVIEW_FINANCE_TRANSACTION" : "UPDATE_FINANCE_TRANSACTION",
      resourceType: "FinanceTransaction",
      resourceId: row.id,
      beforeState: { status: row.status },
      afterState: { status: (data as { status: string }).status },
    });

    return apiOk({
      transaction: serializeFinanceTransaction(data as Record<string, unknown>),
      ...(linkedUpdated
        ? { linked_transaction: serializeFinanceTransaction(linkedUpdated) }
        : {}),
    });
  } catch (error) {
    return apiError(error);
  }
}
