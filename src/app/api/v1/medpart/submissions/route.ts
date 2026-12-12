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
    organization_name: z.string().trim().min(2).max(160),
    event_name: z.string().trim().min(2).max(200),
    contact_name: z.string().trim().min(2).max(150),
    contact_email: z.string().trim().toLowerCase().pipe(z.email()),
    contact_phone: z.string().trim().min(6).max(30),
    event_date: nullableTrimmed(20).optional(),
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
    const admin = createSupabaseAdminClient();
    const { data: pkg } = await admin
      .from("medpart_packages")
      .select("id, name, type, price")
      .eq("id", parsed.package_id)
      .maybeSingle();

    if (!pkg) {
      throw new ApiError(404, "Paket media partner tidak ditemukan", "PACKAGE_NOT_FOUND");
    }

    const p = pkg as { id: string; name: string; type: string; price: number };
    const trackingCode = `MP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const { data, error } = await admin
      .from("medpart_submissions")
      .insert({
        package_id: p.id,
        tracking_code: trackingCode,
        organization_name: parsed.organization_name,
        event_name: parsed.event_name,
        contact_name: parsed.contact_name,
        contact_email: parsed.contact_email,
        contact_phone: parsed.contact_phone,
        event_date: parsed.event_date ?? null,
        material_link: parsed.material_link ?? null,
        price_snapshot: p.price,
        payment_proof_key: parsed.payment_proof_key ?? null,
        payment_status: p.type === "Gratis" ? "not_required" : parsed.payment_proof_key ? "pending_verification" : "awaiting_payment",
        review_status: "submitted",
      })
      .select("id, tracking_code, review_status, payment_status, created_at")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal mengirim pengajuan media partner" });
    return apiOk({ submission: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
