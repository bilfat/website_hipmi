import crypto from "crypto";
import { z } from "zod";
import { idParamSchema, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const submitMedpartSchema = z
  .object({
    package_id: idParamSchema,
    organization: z.string().trim().min(2).max(160).optional(),
    organization_name: z.string().trim().min(2).max(160).optional(),
    event_name: z.string().trim().min(2).max(200),
    applicant_name: z.string().trim().min(2).max(150).optional(),
    contact_name: z.string().trim().min(2).max(150).optional(),
    contact_email: z.string().trim().toLowerCase().pipe(z.email()),
    contact_phone: z.string().trim().min(6).max(30),
    requested_publish_date: nullableTrimmed(20).optional(),
    event_date: nullableTrimmed(20).optional(),
    poster_object_key: nullableTrimmed(400).optional(),
    material_link: nullableTrimmed(400).optional(),
    payment_proof_key: nullableTrimmed(300).optional(),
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
    return apiOk({ submissions: data ?? [] });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "medpart-submit", 5, 600);
    const parsed = submitMedpartSchema.parse(await parseJsonBody(request));

    const applicantName = parsed.applicant_name ?? parsed.contact_name ?? "";
    const organization = parsed.organization ?? parsed.organization_name ?? "";
    const requestedPublishDate =
      parsed.requested_publish_date ?? parsed.event_date ?? new Date().toISOString().slice(0, 10);
    const posterObjectKey = parsed.poster_object_key ?? parsed.material_link ?? null;

    if (applicantName.length < 2 || organization.length < 2) {
      throw new ApiError(
        400,
        "Nama pemohon dan nama organisasi/instansi wajib diisi",
        "VALIDATION_ERROR",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: pkg } = await admin
      .from("medpart_packages")
      .select("id, name, type, price")
      .eq("id", parsed.package_id)
      .maybeSingle();

    if (!pkg) {
      throw new ApiError(404, "Paket media partner tidak ditemukan", "PACKAGE_NOT_FOUND");
    }

    const p = pkg as { id: string; name: string; type: "Gratis" | "Berbayar"; price: number };
    const trackingCode = `MP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const initialStatus =
      p.type === "Gratis" || p.price === 0
        ? "submitted"
        : parsed.payment_proof_key
          ? "pending_review"
          : "payment_pending";

    const { data, error } = await admin
      .from("medpart_submissions")
      .insert({
        package_id: p.id,
        tracking_code: trackingCode,
        applicant_name: applicantName,
        organization,
        contact_email: parsed.contact_email,
        contact_phone: parsed.contact_phone,
        event_name: parsed.event_name,
        package_type: p.type,
        package_name_snapshot: p.name,
        amount: p.price,
        requested_publish_date: requestedPublishDate,
        poster_object_key: posterObjectKey,
        payment_proof_key: parsed.payment_proof_key ?? null,
        status: initialStatus,
      })
      .select("id, tracking_code, status, amount, package_name_snapshot, requested_publish_date, created_at")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal mengirim pengajuan media partner" });
    return apiOk({ submission: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
