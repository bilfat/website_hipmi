import { z } from "zod";
import { idParamSchema } from "@/lib/server/admin-domain";
import {
  getDuesRoleLabel,
  serializeDuesPayment,
} from "@/lib/server/dues-sync";
import { serializeFinanceTransaction } from "@/lib/server/finance-sync";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { deletePrivateObject } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const reviewPaymentSchema = z
  .object({
    action: z.enum(["approve", "reject"]),
    rejection_reason: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (
      val.action === "reject" &&
      (!val.rejection_reason || val.rejection_reason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejection_reason"],
        message: "Alasan penolakan wajib diisi agar pengurus dapat mengunggah ulang bukti yang benar.",
      });
    }
  });

function getJakartaDateYmd(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isBendum && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya Bendahara Umum yang berwenang memverifikasi pembayaran kas.",
        "FORBIDDEN",
      );
    }

    const { id } = await context.params;
    const paymentId = idParamSchema.parse(id);
    const parsed = reviewPaymentSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    const { data: existingRow, error: loadErr } = await admin
      .from("cabinet_dues_payments")
      .select("*")
      .eq("id", paymentId)
      .maybeSingle();

    if (loadErr || !existingRow) {
      throw new ApiError(404, "Data pembayaran kas tidak ditemukan", "NOT_FOUND");
    }

    const existing = serializeDuesPayment(existingRow as Record<string, unknown>);
    if (
      auth.perms.activeCabinetId &&
      existing.cabinet_id !== auth.perms.activeCabinetId &&
      !auth.perms.isSystemAdmin
    ) {
      throw new ApiError(403, "Kabinet tidak sesuai", "FORBIDDEN");
    }

    if (existing.status === "approved") {
      throw new ApiError(
        409,
        "Pembayaran kas ini sudah di-ACC lunas dan masuk ke Buku Kas Kabinet.",
        "DUES_ALREADY_APPROVED",
      );
    }

    const [{ data: termRow }, { data: payerProfile }] = await Promise.all([
      admin
        .from("cabinet_dues_terms")
        .select("id, title, term_number")
        .eq("id", existing.term_id)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("id, name, email")
        .eq("id", existing.user_id)
        .maybeSingle(),
    ]);

    const termTitle = (termRow as { title?: string } | null)?.title || "Termin Kas";
    const payerName = (payerProfile as { name?: string } | null)?.name || "Pengurus";
    const roleLabel = getDuesRoleLabel(existing.role_at_payment);
    const nowIso = new Date().toISOString();

    if (parsed.action === "approve") {
      if (!existing.proof_object_key) {
        throw new ApiError(
          400,
          "Pengurus belum mengunggah bukti pembayaran.",
          "DUES_PROOF_MISSING",
        );
      }

      const amount =
        existing.paid_amount > 0 ? existing.paid_amount : existing.expected_amount;

      // 1. Automatically post income into Cabinet Cash Ledger (Buku Kas Kabinet)
      const { data: insertedTx, error: txErr } = await admin
        .from("finance_transactions")
        .insert({
          cabinet_id: existing.cabinet_id,
          field_id: null,
          compartment_id: null,
          project_id: null,
          tx_date: getJakartaDateYmd(),
          type: "income",
          wallet_scope: "cabinet",
          transfer_kind: "standard",
          activity_name: "Kas Pengurus Kabinet",
          category: `Kas Pengurus • ${termTitle}`,
          amount,
          description: `Pembayaran ${termTitle} oleh ${payerName} (${roleLabel})`,
          source_account: `${payerName} (${roleLabel})`,
          destination_account: "Kas Pusat Kabinet",
          status: "posted",
          proof_object_key: existing.proof_object_key,
          proof_file_name: existing.proof_file_name,
          recorded_by: auth.userId,
          confirmed_by: auth.userId,
          confirmed_at: nowIso,
        })
        .select("*")
        .single();

      if (txErr || !insertedTx) {
        throw new ApiError(
          500,
          txErr?.message || "Gagal mencatat pemasukan kas pengurus ke Buku Kas Kabinet",
          "DUES_LEDGER_INSERT_FAILED",
        );
      }

      const txId = String((insertedTx as { id: string }).id);
      const { data: updatedPayment, error: updErr } = await admin
        .from("cabinet_dues_payments")
        .update({
          status: "approved",
          rejection_reason: null,
          paid_amount: amount,
          reviewed_by: auth.userId,
          reviewed_at: nowIso,
          finance_transaction_id: txId,
        })
        .eq("id", existing.id)
        .select("*")
        .single();

      if (updErr || !updatedPayment) {
        // Rollback inserted finance_transaction
        await admin.from("finance_transactions").delete().eq("id", txId);
        throw new ApiError(
          500,
          updErr?.message || "Gagal memperbarui status ACC pembayaran kas",
          "DUES_APPROVE_FAILED",
        );
      }

      await recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "APPROVE_DUES_PAYMENT",
        resourceType: "CabinetDuesPayment",
        resourceId: existing.id,
        beforeState: existingRow,
        afterState: updatedPayment,
      });
      await recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: `menyetujui (ACC) kas ${termTitle}`,
        target: `${payerName} (${roleLabel}) • Rp ${amount.toLocaleString("id-ID")}`,
        module: "Keuangan",
      });

      try {
        await admin.from("notifications").insert({
          user_id: existing.user_id,
          category: "finance",
          title: `Pembayaran ${termTitle} Di-ACC`,
          message: `Bukti pembayaran kas ${termTitle} sebesar Rp ${amount.toLocaleString("id-ID")} telah disetujui Bendum dan masuk Kas Kabinet.`,
          source_route: "/personal/kas",
        });
      } catch {
        // Non-blocking notification
      }

      return apiOk({
        payment: serializeDuesPayment(updatedPayment as Record<string, unknown>),
        transaction: serializeFinanceTransaction(insertedTx as Record<string, unknown>),
      });
    }

    // Reject path: remove proof key reference + delete R2 object + record rejection_reason
    const oldProofKey = existing.proof_object_key;
    const reason = parsed.rejection_reason!.trim();

    const { data: rejectedRow, error: rejErr } = await admin
      .from("cabinet_dues_payments")
      .update({
        status: "rejected",
        rejection_reason: reason,
        proof_object_key: null,
        proof_file_name: null,
        reviewed_by: auth.userId,
        reviewed_at: nowIso,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (rejErr || !rejectedRow) {
      throw new ApiError(
        500,
        rejErr?.message || "Gagal menolak bukti pembayaran kas",
        "DUES_REJECT_FAILED",
      );
    }

    if (oldProofKey) {
      await deletePrivateObject(oldProofKey);
    }

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "REJECT_DUES_PAYMENT",
      resourceType: "CabinetDuesPayment",
      resourceId: existing.id,
      beforeState: existingRow,
      afterState: rejectedRow,
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: `menolak bukti kas ${termTitle} untuk upload ulang`,
      target: `${payerName} (${roleLabel})`,
      module: "Keuangan",
    });

    try {
      await admin.from("notifications").insert({
        user_id: existing.user_id,
        category: "finance",
        title: `Bukti Kas ${termTitle} Ditolak`,
        message: `Mohon unggah kembali bukti pembayaran ${termTitle}. Catatan Bendum: ${reason}`,
        source_route: "/personal/kas",
      });
    } catch {
      // Non-blocking notification
    }

    return apiOk({
      payment: serializeDuesPayment(rejectedRow as Record<string, unknown>),
      transaction: null,
    });
  } catch (error) {
    return apiError(error);
  }
}
