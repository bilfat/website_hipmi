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
  assertCanWriteScope,
  serializeFinanceTransaction,
} from "@/lib/server/finance-sync";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { recordAuditLog } from "@/lib/server/logging";
import {
  assertActiveCabinetScope,
  assertWritableProjectScope,
} from "@/lib/server/scope-access";
import type { FinanceTransferKind, FinanceWalletScope } from "@/types/domain";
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
      .select(
        "id, cabinet_id, status, recorded_by, tranche_id, event_id, linked_transaction_id, wallet_scope, transfer_kind, project_id, compartment_id, field_id, proof_object_key",
      )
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
      event_id: string | null;
      linked_transaction_id: string | null;
      wallet_scope: FinanceWalletScope | null;
      transfer_kind: FinanceTransferKind | null;
      project_id: string | null;
      compartment_id: string | null;
      field_id: string | null;
      proof_object_key: string | null;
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

    const effectiveScope: FinanceWalletScope = row.wallet_scope ?? "cabinet";
    const effectiveTransferKind: FinanceTransferKind = row.transfer_kind ?? "standard";
    const isBendumTransferContentEdit =
      isContentEdit &&
      effectiveScope === "cabinet" &&
      effectiveTransferKind === "bendum_to_unit" &&
      Boolean(row.linked_transaction_id) &&
      auth.perms.isBendum;

    if (isContentEdit) {
      if (row.tranche_id) {
        throw new ApiError(
          409,
          "Transaksi pencairan termin otomatis tidak dapat diubah manual",
          "TRANCHE_TX_LOCKED",
        );
      }
      if (row.event_id) {
        throw new ApiError(
          409,
          "Pemasukan otomatis dari tiket event tidak dapat diubah manual",
          "EVENT_TX_LOCKED",
        );
      }
      if (row.status === "rejected") {
        throw new ApiError(
          409,
          "Transaksi yang sudah ditolak tidak dapat diubah lagi",
          "REJECTED_TX_LOCKED",
        );
      }

      const { data: duesLink } = await admin
        .from("cabinet_dues_payments")
        .select("id")
        .eq("finance_transaction_id", row.id)
        .maybeSingle();
      if (duesLink) {
        throw new ApiError(
          409,
          "Pemasukan otomatis dari Kas Pengurus tidak dapat diubah manual",
          "DUES_TX_LOCKED",
        );
      }

      if (
        (effectiveTransferKind !== "standard" || row.linked_transaction_id) &&
        !isBendumTransferContentEdit
      ) {
        throw new ApiError(
          409,
          "Transaksi transfer antar-dompet Bendum terkunci dan tidak dapat diedit langsung",
          "LINKED_TX_LOCKED",
        );
      }

      if (isBendumTransferContentEdit && parsed.type !== undefined) {
        throw new ApiError(
          409,
          "Jenis transaksi transfer antar-dompet tidak dapat diubah",
          "LINKED_TX_TYPE_LOCKED",
        );
      }

      if (effectiveScope === "unit") {
        if (row.project_id) {
          await assertWritableProjectScope(admin, auth.perms, row.cabinet_id, row.project_id);
        } else {
          assertCanWriteScope(auth.perms, {
            wallet_scope: "unit",
            transfer_kind: "standard",
            project_id: row.project_id,
            compartment_id: row.compartment_id,
            field_id: row.field_id,
          });
        }
      } else {
        if (!auth.perms.isBendum && row.recorded_by !== auth.userId) {
          throw new ApiError(403, "Anda tidak berwenang mengubah transaksi ini", "FORBIDDEN");
        }
        if (!auth.perms.isBendum && row.status === "posted") {
          throw new ApiError(409, "Transaksi yang sudah posted tidak dapat diubah oleh non-Bendum", "POSTED_TX_LOCKED");
        }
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

    if (parsed.proof_object_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "private",
        oldKey: row.proof_object_key,
        newKey: parsed.proof_object_key,
      });
    }

    // Keep linked two-wallet partner synchronized when rejecting/confirming or editing bendum_to_unit transfer
    let linkedUpdated: Record<string, unknown> | null = null;
    if (row.linked_transaction_id) {
      const partnerPayload: Record<string, unknown> = {};
      if (parsed.status !== undefined) {
        partnerPayload.status = parsed.status;
        partnerPayload.confirmed_by = auth.userId;
        partnerPayload.confirmed_at = new Date().toISOString();
        partnerPayload.rejection_reason =
          parsed.status === "rejected" ? parsed.rejection_reason ?? null : null;
      }
      if (isBendumTransferContentEdit) {
        if (parsed.tx_date !== undefined) partnerPayload.tx_date = parsed.tx_date;
        if (parsed.activity_name !== undefined) partnerPayload.activity_name = parsed.activity_name;
        if (parsed.amount !== undefined) partnerPayload.amount = parsed.amount;
        if (parsed.description !== undefined) partnerPayload.description = parsed.description;
        if (parsed.proof_object_key !== undefined) partnerPayload.proof_object_key = parsed.proof_object_key;
        if (parsed.proof_file_name !== undefined) partnerPayload.proof_file_name = parsed.proof_file_name;
        if (parsed.proof_external_url !== undefined) partnerPayload.proof_external_url = parsed.proof_external_url;
      }

      if (Object.keys(partnerPayload).length > 0) {
        const { data: partnerData } = await admin
          .from("finance_transactions")
          .update(partnerPayload)
          .eq("id", row.linked_transaction_id)
          .select("*")
          .single();
        if (partnerData) linkedUpdated = partnerData as Record<string, unknown>;
      }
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
