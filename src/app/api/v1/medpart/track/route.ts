import { z } from "zod";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import {
  computeOverallMedpartStatus,
  parseRequirementItems,
  parseRequirementProofs,
  resolveDocumentGateStatus,
  resolveGate1Status,
} from "@/lib/server/medpart-sync";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { MedpartStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

const trackQuerySchema = z
  .object({
    code: z.string().trim().min(4, "Kode tracking / ID pengajuan tidak valid").max(40),
    event_name: z.string().trim().max(200).optional(),
    email: z.string().trim().toLowerCase().optional(),
  })
  .superRefine((val, ctx) => {
    const hasEvent = Boolean(val.event_name && val.event_name.length >= 2);
    const hasEmail = Boolean(val.email && val.email.includes("@"));
    if (!hasEvent && !hasEmail) {
      ctx.addIssue({
        code: "custom",
        message: "Masukkan Nama Event (atau email pendaftar) yang sesuai dengan ID Pengajuan",
        path: ["event_name"],
      });
    }
  });

function escapeLikeExact(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function GET(request: Request) {
  try {
    await enforcePublicRateLimit(request, "medpart-track", 20, 600);
    const { searchParams } = new URL(request.url);
    const parsed = trackQuerySchema.parse({
      code: searchParams.get("code") ?? "",
      event_name: searchParams.get("event_name") ?? undefined,
      email: searchParams.get("email") ?? undefined,
    });

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("medpart_submissions")
      .select(
        "id, package_id, tracking_code, applicant_name, organization, event_instagram, event_name, package_type, package_name_snapshot, amount, requested_publish_date, proposal_link, poster_link, poster_object_key, event_description, requirement_proofs, payment_status, payment_reject_reason, requirement_status, requirement_reject_reason, document_status, document_revision_reason, status, reviewer_notes, resubmitted_at, published_at, created_at",
      )
      .ilike("tracking_code", escapeLikeExact(parsed.code));

    if (parsed.event_name && parsed.event_name.trim()) {
      query = query.ilike("event_name", escapeLikeExact(parsed.event_name.trim()));
    } else if (parsed.email && parsed.email.trim()) {
      query = query.ilike("contact_email", escapeLikeExact(parsed.email.trim()));
    }

    const { data, error } = await query.limit(1).maybeSingle();

    if (error) {
      throw new ApiError(500, "Gagal memeriksa status pengajuan media partner", "TRACK_QUERY_FAILED");
    }

    if (!data) {
      throw new ApiError(
        404,
        "Pengajuan tidak ditemukan atau Nama Event / verifikasi tidak cocok dengan ID Pengajuan tersebut.",
        "MEDPART_NOT_FOUND",
      );
    }

    const row = data as Record<string, unknown>;
    const pkgType: "Gratis" | "Berbayar" =
      row.package_type === "Berbayar" ? "Berbayar" : "Gratis";
    const paymentStatus =
      pkgType === "Berbayar" ? resolveGate1Status(row) : "not_required";
    const requirementStatus =
      pkgType === "Gratis" ? resolveGate1Status(row) : "not_required";
    const documentStatus = resolveDocumentGateStatus(row);
    const posterLink =
      (typeof row.poster_link === "string" && row.poster_link.trim()) ||
      (typeof row.poster_object_key === "string" && row.poster_object_key.trim()) ||
      "";

    let packageQrisUrl: string | null = null;
    let packageQrisNote: string | null = null;
    let packageRequirements: string[] = [];

    if (typeof row.package_id === "string" && row.package_id) {
      const { data: pkg } = await admin
        .from("medpart_packages")
        .select("qris_image_key, qris_note, requirements, requirement_items")
        .eq("id", row.package_id)
        .maybeSingle();
      if (pkg) {
        const pkgRow = pkg as {
          qris_image_key: string | null;
          qris_note: string | null;
          requirements: string | null;
          requirement_items?: unknown;
        };
        packageQrisUrl = resolvePublicAssetUrl(pkgRow.qris_image_key) ?? null;
        packageQrisNote = pkgRow.qris_note ?? null;
        packageRequirements = parseRequirementItems(
          pkgRow.requirement_items,
          pkgRow.requirements,
        );
      }
    }

    const overallStatus =
      typeof row.status === "string"
        ? (row.status as MedpartStatus)
        : computeOverallMedpartStatus({
            package_type: pkgType,
            payment_status: paymentStatus,
            requirement_status: requirementStatus,
            document_status: documentStatus,
          });

    // Strict non-PII public response: omits contact_email, contact_phone, and raw payment_proof_key
    return apiOk({
      submission: {
        tracking_code: row.tracking_code,
        applicant_name: row.applicant_name,
        organization: row.organization,
        event_instagram: typeof row.event_instagram === "string" ? row.event_instagram : "",
        event_name: row.event_name,
        package_type: pkgType,
        package_name_snapshot: row.package_name_snapshot,
        amount: row.amount,
        requested_publish_date: row.requested_publish_date,
        proposal_link: typeof row.proposal_link === "string" ? row.proposal_link : "",
        poster_link: posterLink,
        event_description: typeof row.event_description === "string" ? row.event_description : "",
        requirement_proofs: parseRequirementProofs(row.requirement_proofs),
        package_qris_image_url: packageQrisUrl,
        package_qris_note: packageQrisNote,
        package_requirement_items: packageRequirements,
        payment_status: paymentStatus,
        payment_reject_reason: row.payment_reject_reason ?? null,
        requirement_status: requirementStatus,
        requirement_reject_reason: row.requirement_reject_reason ?? null,
        document_status: documentStatus,
        document_revision_reason: row.document_revision_reason ?? null,
        status: overallStatus,
        reviewer_notes: row.reviewer_notes ?? null,
        resubmitted_at: row.resubmitted_at ?? null,
        published_at: row.published_at ?? null,
        created_at: row.created_at ?? null,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
