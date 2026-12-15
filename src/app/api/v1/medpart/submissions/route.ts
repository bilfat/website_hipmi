import crypto from "crypto";
import { z } from "zod";
import { idParamSchema, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import {
  computeOverallMedpartStatus,
  parseRequirementItems,
  serializeMedpartSubmission,
  trySendMedpartNotificationEmail,
} from "@/lib/server/medpart-sync";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const requirementProofSchema = z.object({
  requirement_label: z.string().trim().min(1).max(200),
  proof_url: z.string().trim().min(1).max(600),
});

const submitMedpartSchema = z
  .object({
    package_id: idParamSchema,
    organization: z.string().trim().min(2).max(160).optional(),
    organization_name: z.string().trim().min(2).max(160).optional(),
    event_name: z.string().trim().min(2).max(200),
    applicant_name: z.string().trim().min(2).max(150).optional(),
    contact_name: z.string().trim().min(2).max(150).optional(),
    contact_email: z.string().trim().toLowerCase().pipe(z.email("Email penanggung jawab tidak valid")),
    contact_phone: z.string().trim().min(6).max(30),
    event_instagram: z.string().trim().max(160).optional().default(""),
    requested_publish_date: nullableTrimmed(20).optional(),
    event_date: nullableTrimmed(20).optional(),
    proposal_link: z.string().trim().max(600).optional().default(""),
    poster_link: z.string().trim().max(600).optional().default(""),
    poster_object_key: nullableTrimmed(600).optional(),
    material_link: nullableTrimmed(600).optional(),
    event_description: z.string().trim().max(3000).optional().default(""),
    payment_proof_key: nullableTrimmed(300).optional(),
    requirement_proofs: z.array(requirementProofSchema).max(25).optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewMedpart && !auth.perms.isTopManagement && !auth.perms.isBendum) {
      throw new ApiError(403, "Akses pengajuan media partner ditolak", "FORBIDDEN");
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("medpart_submissions")
      .select("*, medpart_packages(id, name, type, price)")
      .order("created_at", { ascending: false });

    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat pengajuan medpart" });
    return apiOk({
      submissions: ((data ?? []) as Array<Record<string, unknown>>).map(serializeMedpartSubmission),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "medpart-submit", 8, 600);
    const parsed = submitMedpartSchema.parse(await parseJsonBody(request));

    const applicantName = parsed.applicant_name ?? parsed.contact_name ?? "";
    const organization = parsed.organization ?? parsed.organization_name ?? "";
    const requestedPublishDate =
      parsed.requested_publish_date ?? parsed.event_date ?? new Date().toISOString().slice(0, 10);
    const posterLink =
      parsed.poster_link || parsed.poster_object_key || parsed.material_link || "";

    if (applicantName.length < 2 || organization.length < 2) {
      throw new ApiError(
        400,
        "Nama penanggung jawab dan asal instansi/organisasi wajib diisi",
        "VALIDATION_ERROR",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: pkg } = await admin
      .from("medpart_packages")
      .select("id, name, type, price, requirements, requirement_items, is_active")
      .eq("id", parsed.package_id)
      .maybeSingle();

    if (!pkg) {
      throw new ApiError(404, "Paket media partner tidak ditemukan", "PACKAGE_NOT_FOUND");
    }

    const p = pkg as {
      id: string;
      name: string;
      type: "Gratis" | "Berbayar";
      price: number;
      requirements: string | null;
      requirement_items?: unknown;
      is_active: boolean;
    };

    if (!p.is_active) {
      throw new ApiError(400, "Paket media partner ini sedang tidak aktif", "PACKAGE_INACTIVE");
    }

    const isPaid = p.type === "Berbayar" || p.price > 0;
    if (isPaid && !parsed.payment_proof_key) {
      throw new ApiError(
        400,
        "Bukti pembayaran QRIS wajib diunggah untuk paket berbayar",
        "PAYMENT_PROOF_REQUIRED",
      );
    }

    const expectedReqItems = !isPaid
      ? parseRequirementItems(p.requirement_items, p.requirements)
      : [];
    const submittedProofs = parsed.requirement_proofs ?? [];

    if (!isPaid && expectedReqItems.length > 0 && submittedProofs.length === 0) {
      throw new ApiError(
        400,
        "Link bukti seluruh persyaratan paket gratis wajib diisi",
        "REQUIREMENT_PROOFS_REQUIRED",
      );
    }

    const paymentStatus = isPaid ? "pending" : "not_required";
    const requirementStatus = isPaid ? "not_required" : "pending";
    const documentStatus = "pending";
    const initialStatus = computeOverallMedpartStatus({
      package_type: p.type,
      payment_status: paymentStatus,
      requirement_status: requirementStatus,
      document_status: documentStatus,
      has_payment_proof: Boolean(parsed.payment_proof_key),
    });

    const trackingCode = `MP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const { data, error } = await admin
      .from("medpart_submissions")
      .insert({
        package_id: p.id,
        tracking_code: trackingCode,
        applicant_name: applicantName,
        organization,
        contact_email: parsed.contact_email,
        contact_phone: parsed.contact_phone,
        event_instagram: parsed.event_instagram,
        event_name: parsed.event_name,
        package_type: p.type,
        package_name_snapshot: p.name,
        amount: isPaid ? p.price : 0,
        requested_publish_date: requestedPublishDate,
        proposal_link: parsed.proposal_link,
        poster_link: posterLink,
        poster_object_key: posterLink || null,
        event_description: parsed.event_description,
        requirement_proofs: isPaid ? [] : submittedProofs,
        payment_proof_key: isPaid ? (parsed.payment_proof_key ?? null) : null,
        payment_status: paymentStatus,
        requirement_status: requirementStatus,
        document_status: documentStatus,
        status: initialStatus,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal mengirim pengajuan media partner" });
    }

    const originUrl = new URL(request.url).origin;
    await trySendMedpartNotificationEmail({
      toEmail: parsed.contact_email,
      recipientName: applicantName,
      trackingCode,
      eventName: parsed.event_name,
      packageName: p.name,
      heading: "Pengajuan Media Partner Diterima",
      message: isPaid
        ? "Pengajuan dan bukti pembayaran QRIS Anda telah diterima dan sedang menunggu verifikasi dari tim Medkom HIPMI PT Universitas Telkom."
        : "Pengajuan dan link bukti persyaratan Anda telah diterima dan sedang menunggu verifikasi dari tim Medkom HIPMI PT Universitas Telkom.",
      originUrl,
    });

    return apiOk(
      {
        submission: serializeMedpartSubmission(data as Record<string, unknown>),
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
