import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
} from "@/lib/server/admin-domain";
import {
  computePersonalDuesSummary,
  pickPrimaryOfficerAssignment,
  serializeDuesConfig,
  serializeDuesPayment,
  serializeDuesTerm,
} from "@/lib/server/dues-sync";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { sanitizePrivateObjectKey } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const submitPaymentSchema = z.object({
  term_id: idParamSchema,
  proof_object_key: z.string().trim().min(5).max(300),
  proof_file_name: nullableTrimmed(160).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    const parsed = submitPaymentSchema.parse(await parseJsonBody(request));
    const cabinetId = auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(403, "Kabinet aktif tidak ditemukan", "FORBIDDEN");
    }

    const primaryRole = pickPrimaryOfficerAssignment(
      auth.perms.activeAssignments,
      cabinetId,
    );
    if (!primaryRole) {
      throw new ApiError(
        403,
        "Hanya pengurus aktif kabinet yang dapat membayar kas pengurus.",
        "FORBIDDEN",
      );
    }

    const cleanKey = sanitizePrivateObjectKey(parsed.proof_object_key);
    if (!cleanKey.startsWith(`dues/${auth.userId}/`)) {
      throw new ApiError(
        400,
        "Key bukti pembayaran tidak valid atau bukan milik akun ini.",
        "INVALID_OBJECT_KEY",
      );
    }

    const admin = createSupabaseAdminClient();
    await assertCabinetActive(admin, cabinetId);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    const { data: termRow, error: termErr } = await admin
      .from("cabinet_dues_terms")
      .select("*")
      .eq("id", parsed.term_id)
      .eq("cabinet_id", cabinetId)
      .maybeSingle();

    if (termErr || !termRow) {
      throw new ApiError(404, "Termin kas tidak ditemukan", "NOT_FOUND");
    }

    const term = serializeDuesTerm(termRow as Record<string, unknown>);
    const expectedAmount = Number(term.role_amounts[primaryRole.baseRole] || 0);
    if (expectedAmount <= 0) {
      throw new ApiError(
        400,
        `Nominal kas untuk jabatan ${primaryRole.positionTitle} pada ${term.title} belum ditetapkan oleh Bendum.`,
        "DUES_AMOUNT_NOT_SET",
      );
    }

    const { data: existingPay } = await admin
      .from("cabinet_dues_payments")
      .select("*")
      .eq("cabinet_id", cabinetId)
      .eq("term_id", term.id)
      .eq("user_id", auth.userId)
      .maybeSingle();

    if (existingPay) {
      const prevStatus = (existingPay as { status?: string }).status;
      if (prevStatus === "approved") {
        throw new ApiError(
          409,
          `${term.title} Anda sudah di-ACC lunas oleh Bendum.`,
          "DUES_ALREADY_APPROVED",
        );
      }
      if (prevStatus === "pending_review") {
        throw new ApiError(
          409,
          `Bukti pembayaran ${term.title} masih menunggu review Bendum.`,
          "DUES_PENDING_REVIEW",
        );
      }
    }

    const now = new Date();
    const isLate = now.getTime() > new Date(term.due_at).getTime();

    const { data: savedRow, error: saveErr } = await admin
      .from("cabinet_dues_payments")
      .upsert(
        {
          cabinet_id: cabinetId,
          term_id: term.id,
          user_id: auth.userId,
          role_at_payment: primaryRole.baseRole,
          expected_amount: expectedAmount,
          paid_amount: expectedAmount,
          proof_object_key: cleanKey,
          proof_file_name: parsed.proof_file_name ?? "bukti-kas.webp",
          status: "pending_review",
          rejection_reason: null,
          submitted_at: now.toISOString(),
          is_late: isLate,
          reviewed_by: null,
          reviewed_at: null,
        },
        { onConflict: "cabinet_id,term_id,user_id" },
      )
      .select("*")
      .single();

    if (saveErr || !savedRow) {
      throw new ApiError(
        500,
        saveErr?.message || "Gagal menyimpan bukti pembayaran kas",
        "DUES_PAYMENT_SAVE_FAILED",
      );
    }

    const payment = serializeDuesPayment(savedRow as Record<string, unknown>);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: existingPay ? "RESUBMIT_DUES_PAYMENT" : "SUBMIT_DUES_PAYMENT",
      resourceType: "CabinetDuesPayment",
      resourceId: payment.id,
      beforeState: existingPay ?? null,
      afterState: savedRow,
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: `mengunggah bukti pembayaran kas ${term.title}`,
      target: `${primaryRole.positionTitle} • Rp ${expectedAmount.toLocaleString("id-ID")}`,
      module: "Keuangan",
    });

    // Return refreshed personal summary for dropdown sync
    const [cfgRes, allTermsRes, ownPayRes] = await Promise.all([
      admin
        .from("cabinet_dues_configs")
        .select("id, cabinet_id, annual_amounts, qris_image_key, payment_note, updated_by, updated_at")
        .eq("cabinet_id", cabinetId)
        .maybeSingle(),
      admin
        .from("cabinet_dues_terms")
        .select("*")
        .eq("cabinet_id", cabinetId)
        .order("term_number", { ascending: true }),
      admin
        .from("cabinet_dues_payments")
        .select("*")
        .eq("cabinet_id", cabinetId)
        .eq("user_id", auth.userId),
    ]);

    const config = serializeDuesConfig(
      cabinetId,
      (cfgRes.data as Record<string, unknown> | null) ?? null,
    );
    const terms = ((allTermsRes.data ?? []) as Record<string, unknown>[]).map(
      serializeDuesTerm,
    );
    const ownPayments = ((ownPayRes.data ?? []) as Record<string, unknown>[]).map(
      serializeDuesPayment,
    );
    const summary = computePersonalDuesSummary({
      cabinetId,
      role: primaryRole.baseRole,
      positionTitle: primaryRole.positionTitle,
      config,
      terms,
      ownPayments,
    });

    return apiOk({ payment, summary }, 201);
  } catch (error) {
    return apiError(error);
  }
}
