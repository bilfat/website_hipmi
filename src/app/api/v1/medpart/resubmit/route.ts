import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import {
  computeOverallMedpartStatus,
  resolveDocumentGateStatus,
  resolveGate1Status,
  trySendMedpartNotificationEmail,
} from "@/lib/server/medpart-sync";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const requirementProofSchema = z.object({
  requirement_label: z.string().trim().min(1).max(200),
  proof_url: z.string().trim().min(1).max(600),
});

const resubmitSchema = z
  .object({
    tracking_code: z.string().trim().min(4).max(40),
    current_event_name: z.string().trim().min(2).max(200),
    resubmit_type: z.enum(["payment", "requirement", "document"]),
    payment_proof_key: z.string().trim().min(5).max(300).optional(),
    requirement_proofs: z.array(requirementProofSchema).min(1).max(25).optional(),
    applicant_name: z.string().trim().min(2).max(150).optional(),
    organization: z.string().trim().min(2).max(160).optional(),
    contact_email: z.string().trim().toLowerCase().pipe(z.email()).optional(),
    contact_phone: z.string().trim().min(6).max(30).optional(),
    event_instagram: z.string().trim().max(160).optional(),
    event_name: z.string().trim().min(2).max(200).optional(),
    requested_publish_date: z.string().trim().min(8).max(20).optional(),
    proposal_link: z.string().trim().max(600).optional(),
    poster_link: z.string().trim().max(600).optional(),
    event_description: z.string().trim().max(3000).optional(),
  })
  .strict();

function escapeLikeExact(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "medpart-resubmit", 10, 600);
    const parsed = resubmitSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existingRow, error: fetchErr } = await admin
      .from("medpart_submissions")
      .select("*")
      .ilike("tracking_code", escapeLikeExact(parsed.tracking_code))
      .ilike("event_name", escapeLikeExact(parsed.current_event_name))
      .limit(1)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, { defaultMessage: "Gagal memeriksa pengajuan media partner" });
    }
    if (!existingRow) {
      throw new ApiError(
        404,
        "ID Pengajuan dan Nama Event tidak cocok atau tidak ditemukan",
        "MEDPART_NOT_FOUND",
      );
    }

    const row = existingRow as Record<string, unknown>;
    const pkgType: "Gratis" | "Berbayar" =
      row.package_type === "Berbayar" ? "Berbayar" : "Gratis";
    let paymentStatus = pkgType === "Berbayar" ? resolveGate1Status(row) : "not_required";
    let requirementStatus = pkgType === "Gratis" ? resolveGate1Status(row) : "not_required";
    let documentStatus = resolveDocumentGateStatus(row);

    const updates: Record<string, unknown> = {
      resubmitted_at: new Date().toISOString(),
    };

    if (parsed.resubmit_type === "payment") {
      if (pkgType !== "Berbayar" || paymentStatus !== "rejected") {
        throw new ApiError(
          409,
          "Upload ulang pembayaran hanya tersedia saat status pembayaran ditolak",
          "RESUBMIT_NOT_ALLOWED",
        );
      }
      if (!parsed.payment_proof_key) {
        throw new ApiError(400, "Unggah bukti pembayaran baru terlebih dahulu", "PAYMENT_PROOF_REQUIRED");
      }
      paymentStatus = "pending";
      updates.payment_proof_key = parsed.payment_proof_key;
      updates.payment_status = "pending";
      updates.payment_reject_reason = null;
    } else if (parsed.resubmit_type === "requirement") {
      if (pkgType !== "Gratis" || requirementStatus !== "rejected") {
        throw new ApiError(
          409,
          "Submit ulang persyaratan hanya tersedia saat persyaratan paket gratis ditolak",
          "RESUBMIT_NOT_ALLOWED",
        );
      }
      if (!parsed.requirement_proofs || parsed.requirement_proofs.length === 0) {
        throw new ApiError(400, "Isi kembali link bukti persyaratan terlebih dahulu", "REQUIREMENT_PROOFS_REQUIRED");
      }
      requirementStatus = "pending";
      updates.requirement_proofs = parsed.requirement_proofs;
      updates.requirement_status = "pending";
      updates.requirement_reject_reason = null;
    } else {
      if (documentStatus !== "revision_needed") {
        throw new ApiError(
          409,
          "Ajukan kembali formulir hanya tersedia saat dokumen berstatus Perlu Revisi",
          "RESUBMIT_NOT_ALLOWED",
        );
      }
      if (parsed.applicant_name !== undefined) updates.applicant_name = parsed.applicant_name;
      if (parsed.organization !== undefined) updates.organization = parsed.organization;
      if (parsed.contact_email !== undefined) updates.contact_email = parsed.contact_email;
      if (parsed.contact_phone !== undefined) updates.contact_phone = parsed.contact_phone;
      if (parsed.event_instagram !== undefined) updates.event_instagram = parsed.event_instagram;
      if (parsed.event_name !== undefined) updates.event_name = parsed.event_name;
      if (parsed.requested_publish_date !== undefined) {
        updates.requested_publish_date = parsed.requested_publish_date;
      }
      if (parsed.proposal_link !== undefined) updates.proposal_link = parsed.proposal_link;
      if (parsed.poster_link !== undefined) {
        updates.poster_link = parsed.poster_link;
        updates.poster_object_key = parsed.poster_link || null;
      }
      if (parsed.event_description !== undefined) updates.event_description = parsed.event_description;

      documentStatus = "pending";
      updates.document_status = "pending";
      updates.document_revision_reason = null;
    }

    updates.status = computeOverallMedpartStatus({
      package_type: pkgType,
      payment_status: paymentStatus,
      requirement_status: requirementStatus,
      document_status: documentStatus,
      has_payment_proof: Boolean(updates.payment_proof_key ?? row.payment_proof_key),
    });

    const { data: updated, error: updateErr } = await admin
      .from("medpart_submissions")
      .update(updates)
      .eq("id", row.id)
      .select("tracking_code, event_name, status, payment_status, requirement_status, document_status, resubmitted_at")
      .single();

    if (updateErr || !updated) {
      throwMappedDbError(updateErr, { defaultMessage: "Gagal mengirim ulang pengajuan medpart" });
    }

    if (parsed.resubmit_type === "payment" && parsed.payment_proof_key) {
      await cleanupReplacedR2Object({
        bucketType: "private",
        oldKey: typeof row.payment_proof_key === "string" ? row.payment_proof_key : null,
        newKey: parsed.payment_proof_key,
      });
    }

    const updatedRow = updated as {
      tracking_code: string;
      event_name: string;
      status: string;
      payment_status: string;
      requirement_status: string;
      document_status: string;
      resubmitted_at: string;
    };

    const recipientEmail =
      parsed.contact_email || (typeof row.contact_email === "string" ? row.contact_email : "");
    const recipientName =
      parsed.applicant_name || (typeof row.applicant_name === "string" ? row.applicant_name : "PJ");

    await trySendMedpartNotificationEmail({
      toEmail: recipientEmail,
      recipientName,
      trackingCode: updatedRow.tracking_code,
      eventName: updatedRow.event_name,
      packageName: String(row.package_name_snapshot ?? ""),
      heading: "Perbaikan Pengajuan Diterima",
      message:
        parsed.resubmit_type === "payment"
          ? "Bukti pembayaran terbaru Anda telah diterima dan kembali masuk antrian verifikasi Medkom."
          : parsed.resubmit_type === "requirement"
            ? "Perbaikan link bukti persyaratan Anda telah diterima dan kembali masuk antrian verifikasi Medkom."
            : "Revisi data & materi kegiatan Anda telah dikirim ulang. Gunakan Nama Event terbaru (jika diubah) bersama ID Pengajuan untuk melacak status.",
      originUrl: new URL(request.url).origin,
    });

    return apiOk({ submission: updatedRow });
  } catch (error) {
    return apiError(error);
  }
}
