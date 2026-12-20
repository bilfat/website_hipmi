import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import {
  computeOverallMedpartStatus,
  resolveDocumentGateStatus,
  resolveGate1Status,
  serializeMedpartSubmission,
  trySendMedpartNotificationEmail,
} from "@/lib/server/medpart-sync";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { MedpartDocumentStatus, MedpartGateStatus, MedpartStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

const medpartActionEnum = z.enum([
  "approve_payment",
  "reject_payment",
  "approve_requirement",
  "reject_requirement",
  "approve_document",
  "request_document_revision",
  "reject_document",
  "mark_published",
  "requeue_published",
]);

const updateMedpartSchema = z
  .object({
    action: medpartActionEnum.optional(),
    reason: nullableTrimmed(2000).optional(),
    status: z
      .enum([
        "submitted",
        "payment_pending",
        "payment_verified",
        "pending_review",
        "revision_needed",
        "approved",
        "rejected",
        "published",
      ])
      .optional(),
    reviewer_notes: nullableTrimmed(2000).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewMedpart && !auth.perms.canPublishMedpart && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya pengelola Media Partner yang dapat memproses pengajuan",
        "FORBIDDEN",
      );
    }

    const { id } = await context.params;
    assertValidId(id, "Submission ID");
    const parsed = updateMedpartSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existingRow, error: fetchErr } = await admin
      .from("medpart_submissions")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, { defaultMessage: "Gagal memeriksa data pengajuan medpart" });
    }
    if (!existingRow) {
      throw new ApiError(404, "Pengajuan media partner tidak ditemukan", "MEDPART_NOT_FOUND");
    }

    const existing = existingRow as Record<string, unknown>;
    const pkgType: "Gratis" | "Berbayar" =
      existing.package_type === "Berbayar" ? "Berbayar" : "Gratis";
    let paymentStatus: MedpartGateStatus =
      pkgType === "Berbayar" ? resolveGate1Status(existing) : "not_required";
    let requirementStatus: MedpartGateStatus =
      pkgType === "Gratis" ? resolveGate1Status(existing) : "not_required";
    let documentStatus: MedpartDocumentStatus = resolveDocumentGateStatus(existing);
    let paymentRejectReason =
      typeof existing.payment_reject_reason === "string" ? existing.payment_reject_reason : null;
    let requirementRejectReason =
      typeof existing.requirement_reject_reason === "string"
        ? existing.requirement_reject_reason
        : null;
    let documentRevisionReason =
      typeof existing.document_revision_reason === "string"
        ? existing.document_revision_reason
        : null;
    let nextOverallStatus: MedpartStatus | undefined;
    let publishedAt =
      typeof existing.published_at === "string" ? existing.published_at : null;
    let emailHeading: string | null = null;
    let emailMessage: string | null = null;

    if (parsed.action) {
      const reasonText = (parsed.reason ?? parsed.reviewer_notes ?? "").trim();

      switch (parsed.action) {
        case "approve_payment": {
          if (pkgType !== "Berbayar") {
            throw new ApiError(422, "Aksi pembayaran hanya berlaku untuk paket berbayar", "INVALID_GATE");
          }
          paymentStatus = "approved";
          paymentRejectReason = null;
          emailHeading = "Pembayaran Dikonfirmasi";
          emailMessage =
            "Bukti pembayaran QRIS Anda telah di-ACC. Tim Medkom akan melanjutkan review dokumen & materi kegiatan Anda.";
          break;
        }
        case "reject_payment": {
          if (pkgType !== "Berbayar") {
            throw new ApiError(422, "Aksi pembayaran hanya berlaku untuk paket berbayar", "INVALID_GATE");
          }
          if (!reasonText) {
            throw new ApiError(400, "Alasan penolakan pembayaran wajib diisi", "REASON_REQUIRED");
          }
          paymentStatus = "rejected";
          paymentRejectReason = reasonText;
          documentStatus = "pending";
          publishedAt = null;
          emailHeading = "Pembayaran Ditolak — Perlu Upload Ulang";
          emailMessage = `Bukti pembayaran belum dapat di-ACC dengan alasan: "${reasonText}". Silakan buka halaman Cek Status untuk mengunggah ulang bukti bayar.`;
          break;
        }
        case "approve_requirement": {
          if (pkgType !== "Gratis") {
            throw new ApiError(422, "Aksi persyaratan hanya berlaku untuk paket gratis", "INVALID_GATE");
          }
          requirementStatus = "approved";
          requirementRejectReason = null;
          emailHeading = "Persyaratan Paket Gratis Disetujui";
          emailMessage =
            "Link bukti persyaratan paket gratis Anda telah di-ACC. Tim Medkom akan melanjutkan review dokumen kegiatan Anda.";
          break;
        }
        case "reject_requirement": {
          if (pkgType !== "Gratis") {
            throw new ApiError(422, "Aksi persyaratan hanya berlaku untuk paket gratis", "INVALID_GATE");
          }
          if (!reasonText) {
            throw new ApiError(400, "Alasan penolakan persyaratan wajib diisi", "REASON_REQUIRED");
          }
          requirementStatus = "rejected";
          requirementRejectReason = reasonText;
          documentStatus = "pending";
          publishedAt = null;
          emailHeading = "Persyaratan Ditolak — Perlu Perbaikan";
          emailMessage = `Bukti persyaratan belum dapat di-ACC dengan alasan: "${reasonText}". Silakan buka halaman Cek Status untuk memperbarui link bukti persyaratan.`;
          break;
        }
        case "approve_document": {
          const gate1Ok =
            pkgType === "Berbayar"
              ? paymentStatus === "approved"
              : requirementStatus === "approved";
          if (!gate1Ok) {
            throw new ApiError(
              422,
              pkgType === "Berbayar"
                ? "ACC Pembayaran wajib dilakukan sebelum meng-ACC dokumen"
                : "ACC Persyaratan wajib dilakukan sebelum meng-ACC dokumen",
              "GATE1_REQUIRED",
            );
          }
          documentStatus = "approved";
          documentRevisionReason = null;
          emailHeading = "Pengajuan Disetujui (Masuk Antrian Publikasi)";
          emailMessage =
            "Seluruh dokumen & materi kegiatan Anda telah di-ACC dan masuk antrian publikasi sesuai jadwal event terdekat.";
          break;
        }
        case "request_document_revision": {
          const gate1Ok =
            pkgType === "Berbayar"
              ? paymentStatus === "approved"
              : requirementStatus === "approved";
          if (!gate1Ok) {
            throw new ApiError(
              422,
              pkgType === "Berbayar"
                ? "ACC Pembayaran harus selesai sebelum meminta revisi dokumen"
                : "ACC Persyaratan harus selesai sebelum meminta revisi dokumen",
              "GATE1_REQUIRED",
            );
          }
          if (!reasonText) {
            throw new ApiError(400, "Alasan revisi dokumen wajib diisi", "REASON_REQUIRED");
          }
          documentStatus = "revision_needed";
          documentRevisionReason = reasonText;
          publishedAt = null;
          emailHeading = "Dokumen Perlu Revisi";
          emailMessage = `Terdapat revisi pada dokumen/materi kegiatan: "${reasonText}". Silakan buka halaman Cek Status untuk mengedit data form dan mengajukan kembali.`;
          break;
        }
        case "reject_document": {
          if (!reasonText) {
            throw new ApiError(400, "Alasan penolakan dokumen wajib diisi", "REASON_REQUIRED");
          }
          documentStatus = "rejected";
          documentRevisionReason = reasonText;
          publishedAt = null;
          emailHeading = "Pengajuan Dokumen Ditolak";
          emailMessage = `Dokumen kegiatan Anda tidak dapat diproses dengan alasan: "${reasonText}".`;
          break;
        }
        case "mark_published": {
          const gate1Ok =
            pkgType === "Berbayar"
              ? paymentStatus === "approved"
              : requirementStatus === "approved";
          if (!gate1Ok || documentStatus !== "approved") {
            throw new ApiError(
              422,
              "Hanya pengajuan yang sudah ACC Pembayaran/Persyaratan dan ACC Dokumen yang dapat diselesaikan",
              "NOT_READY_FOR_PUBLICATION",
            );
          }
          nextOverallStatus = "published";
          publishedAt = new Date().toISOString();
          emailHeading = "Publikasi Media Partner Selesai (Done)";
          emailMessage =
            "Materi publikasi kegiatan Anda telah dikerjakan dan ditayangkan oleh tim Media Partner HIPMI PT Universitas Telkom.";
          break;
        }
        case "requeue_published": {
          nextOverallStatus = "approved";
          publishedAt = null;
          break;
        }
      }
    } else if (parsed.status) {
      // Legacy status PATCH compatibility
      if (parsed.status === "payment_verified") {
        paymentStatus = pkgType === "Berbayar" ? "approved" : "not_required";
      } else if (parsed.status === "approved") {
        if (pkgType === "Berbayar") paymentStatus = "approved";
        else requirementStatus = "approved";
        documentStatus = "approved";
      } else if (parsed.status === "published") {
        if (pkgType === "Berbayar") paymentStatus = "approved";
        else requirementStatus = "approved";
        documentStatus = "approved";
        publishedAt = new Date().toISOString();
      } else if (parsed.status === "revision_needed") {
        documentStatus = "revision_needed";
        if (parsed.reviewer_notes) documentRevisionReason = parsed.reviewer_notes;
      } else if (parsed.status === "rejected") {
        documentStatus = "rejected";
        if (parsed.reviewer_notes) documentRevisionReason = parsed.reviewer_notes;
      }
      nextOverallStatus = parsed.status;
    }

    const oldPaymentProofKey =
      typeof existing.payment_proof_key === "string" ? existing.payment_proof_key : null;
    const clearPaymentProof = parsed.action === "reject_payment";
    const effectiveHasProof = clearPaymentProof ? false : Boolean(oldPaymentProofKey);

    const computedStatus =
      nextOverallStatus ??
      computeOverallMedpartStatus({
        package_type: pkgType,
        payment_status: paymentStatus,
        requirement_status: requirementStatus,
        document_status: documentStatus,
        current_status: existing.status as MedpartStatus,
        has_payment_proof: effectiveHasProof,
      });

    const updatePayload: Record<string, unknown> = {
      payment_status: paymentStatus,
      payment_reject_reason: paymentRejectReason,
      requirement_status: requirementStatus,
      requirement_reject_reason: requirementRejectReason,
      document_status: documentStatus,
      document_revision_reason: documentRevisionReason,
      status: computedStatus,
      published_at: publishedAt,
      reviewer_user_id: auth.userId,
      ...(clearPaymentProof ? { payment_proof_key: null } : {}),
    };

    if (parsed.reviewer_notes !== undefined) {
      updatePayload.reviewer_notes = parsed.reviewer_notes;
    } else if (parsed.reason !== undefined) {
      updatePayload.reviewer_notes = parsed.reason;
    }

    const { data, error } = await admin
      .from("medpart_submissions")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui pengajuan medpart" });
    }

    if (clearPaymentProof && oldPaymentProofKey) {
      await cleanupReplacedR2Object({
        bucketType: "private",
        oldKey: oldPaymentProofKey,
      });
    }

    if (emailHeading && emailMessage) {
      const originUrl = new URL(request.url).origin;
      await trySendMedpartNotificationEmail({
        toEmail: String(existing.contact_email ?? ""),
        recipientName: String(existing.applicant_name ?? "Penanggung Jawab"),
        trackingCode: String(existing.tracking_code ?? ""),
        eventName: String(existing.event_name ?? ""),
        packageName: String(existing.package_name_snapshot ?? ""),
        heading: emailHeading,
        message: emailMessage,
        originUrl,
      });
    }

    return apiOk({
      submission: serializeMedpartSubmission(data as Record<string, unknown>),
    });
  } catch (error) {
    return apiError(error);
  }
}
