import { sendBrevoEmail } from "@/lib/server/brevo";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import type {
  MedpartDocumentStatus,
  MedpartGateStatus,
  MedpartRequirementProof,
  MedpartStatus,
} from "@/types/domain";

export function parseRequirementItems(
  requirementItemsRaw: unknown,
  requirementsText: unknown,
): string[] {
  if (Array.isArray(requirementItemsRaw)) {
    const cleaned = requirementItemsRaw
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  if (typeof requirementsText === "string" && requirementsText.trim()) {
    return requirementsText
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function parseRequirementProofs(raw: unknown): MedpartRequirementProof[] {
  if (!Array.isArray(raw)) return [];
  const items: MedpartRequirementProof[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const label = typeof obj.requirement_label === "string" ? obj.requirement_label.trim() : "";
    const url = typeof obj.proof_url === "string" ? obj.proof_url.trim() : "";
    if (!label && !url) continue;
    items.push({ requirement_label: label || "Persyaratan", proof_url: url });
  }
  return items;
}

export function serializeMedpartPackage(pkg: Record<string, unknown>) {
  const qrisKey = typeof pkg.qris_image_key === "string" ? pkg.qris_image_key : null;
  const requirementItems = parseRequirementItems(pkg.requirement_items, pkg.requirements);
  const requirementsString =
    typeof pkg.requirements === "string" && pkg.requirements.trim()
      ? pkg.requirements.trim()
      : requirementItems.join("\n");

  return {
    ...pkg,
    description: typeof pkg.description === "string" ? pkg.description : "",
    requirement_items: requirementItems,
    requirements: requirementsString,
    benefits: Array.isArray(pkg.benefits)
      ? pkg.benefits.filter((b): b is string => typeof b === "string" && b.trim().length > 0)
      : [],
    qris_image_key: qrisKey,
    qris_image_url: resolvePublicAssetUrl(qrisKey) ?? null,
    active: typeof pkg.is_active === "boolean" ? pkg.is_active : true,
  };
}

export function resolveGate1Status(row: {
  package_type?: unknown;
  payment_status?: unknown;
  requirement_status?: unknown;
  status?: unknown;
}): MedpartGateStatus {
  const isPaid = row.package_type === "Berbayar";
  const rawGate = isPaid ? row.payment_status : row.requirement_status;
  if (
    rawGate === "not_required" ||
    rawGate === "pending" ||
    rawGate === "approved" ||
    rawGate === "rejected"
  ) {
    return rawGate;
  }
  if (
    row.status === "payment_verified" ||
    row.status === "approved" ||
    row.status === "published"
  ) {
    return "approved";
  }
  if (row.status === "rejected") {
    return "rejected";
  }
  return "pending";
}

export function resolveDocumentGateStatus(row: {
  document_status?: unknown;
  status?: unknown;
}): MedpartDocumentStatus {
  if (
    row.document_status === "pending" ||
    row.document_status === "approved" ||
    row.document_status === "revision_needed" ||
    row.document_status === "rejected"
  ) {
    return row.document_status;
  }
  if (row.status === "approved" || row.status === "published") return "approved";
  if (row.status === "revision_needed") return "revision_needed";
  if (row.status === "rejected") return "rejected";
  return "pending";
}

export function computeOverallMedpartStatus(input: {
  package_type: "Gratis" | "Berbayar";
  payment_status: MedpartGateStatus;
  requirement_status: MedpartGateStatus;
  document_status: MedpartDocumentStatus;
  current_status?: MedpartStatus;
  has_payment_proof?: boolean;
}): MedpartStatus {
  const gate1Approved =
    input.package_type === "Berbayar"
      ? input.payment_status === "approved"
      : input.requirement_status === "approved";
  const gate1Rejected =
    input.package_type === "Berbayar"
      ? input.payment_status === "rejected"
      : input.requirement_status === "rejected";

  if (
    input.current_status === "published" &&
    gate1Approved &&
    input.document_status === "approved"
  ) {
    return "published";
  }
  if (gate1Rejected || input.document_status === "rejected") {
    return "rejected";
  }
  if (input.document_status === "revision_needed") {
    return "revision_needed";
  }
  if (gate1Approved && input.document_status === "approved") {
    return "approved";
  }
  if (gate1Approved) {
    return input.package_type === "Berbayar" ? "payment_verified" : "pending_review";
  }
  if (input.package_type === "Berbayar" && !input.has_payment_proof) {
    return "payment_pending";
  }
  return "pending_review";
}

export function serializeMedpartSubmission(row: Record<string, unknown>) {
  const pkgType = row.package_type === "Berbayar" ? "Berbayar" : "Gratis";
  const paymentStatus = resolveGate1Status({
    ...row,
    package_type: pkgType,
    payment_status: row.payment_status,
  });
  const requirementStatus =
    pkgType === "Gratis"
      ? resolveGate1Status({
          ...row,
          package_type: pkgType,
          requirement_status: row.requirement_status,
        })
      : ("not_required" as MedpartGateStatus);
  const documentStatus = resolveDocumentGateStatus(row);
  const posterLink =
    (typeof row.poster_link === "string" && row.poster_link.trim()) ||
    (typeof row.poster_object_key === "string" && row.poster_object_key.trim()) ||
    "";

  return {
    ...row,
    package_type: pkgType,
    package_name:
      (typeof row.package_name_snapshot === "string" && row.package_name_snapshot) ||
      (typeof row.package_name === "string" && row.package_name) ||
      "",
    event_instagram: typeof row.event_instagram === "string" ? row.event_instagram : "",
    event_description: typeof row.event_description === "string" ? row.event_description : "",
    proposal_link: typeof row.proposal_link === "string" ? row.proposal_link : "",
    poster_link: posterLink,
    poster_url: posterLink,
    requirement_proofs: parseRequirementProofs(row.requirement_proofs),
    payment_status: pkgType === "Berbayar" ? paymentStatus : "not_required",
    payment_reject_reason:
      typeof row.payment_reject_reason === "string" ? row.payment_reject_reason : undefined,
    requirement_status: pkgType === "Gratis" ? requirementStatus : "not_required",
    requirement_reject_reason:
      typeof row.requirement_reject_reason === "string" ? row.requirement_reject_reason : undefined,
    document_status: documentStatus,
    document_revision_reason:
      typeof row.document_revision_reason === "string" ? row.document_revision_reason : undefined,
    payment_proof_url:
      typeof row.payment_proof_key === "string" && row.payment_proof_key
        ? row.payment_proof_key
        : undefined,
  };
}

/**
 * Best-effort non-blocking email notification for Media Partner status updates.
 */
export async function trySendMedpartNotificationEmail(input: {
  toEmail: string;
  recipientName: string;
  trackingCode: string;
  eventName: string;
  packageName: string;
  heading: string;
  message: string;
  originUrl?: string;
}) {
  if (!input.toEmail || !input.toEmail.includes("@")) return;
  const baseUrl = input.originUrl?.replace(/\/+$/, "") || "https://hipmitelkom.id";
  const trackUrl = `${baseUrl}/aktivitas/media-partner/cek-status?code=${encodeURIComponent(
    input.trackingCode,
  )}&event_name=${encodeURIComponent(input.eventName)}`;

  const escape = (v: string) =>
    v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));

  try {
    await sendBrevoEmail({
      toEmail: input.toEmail,
      toName: input.recipientName,
      subject: `[${input.trackingCode}] ${input.heading} — Media Partner HIPMI PT Telkom`,
      htmlContent: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#FBF7F4;color:#2E1216;">
          <div style="background:#FFFFFF;border:1px solid #E9E1DC;border-radius:16px;padding:24px;">
            <p style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#6E1B28;margin:0 0 8px;">HIPMI PT UNIVERSITAS TELKOM • MEDIA PARTNER</p>
            <h2 style="margin:0 0 12px;font-size:20px;color:#2E1216;">${escape(input.heading)}</h2>
            <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Halo <strong>${escape(input.recipientName)}</strong>,</p>
            <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">${escape(input.message)}</p>
            <div style="background:#FCF8F6;border:1px solid #E9E1DC;border-radius:12px;padding:14px;font-size:13px;margin:0 0 20px;">
              <div><strong>ID Pengajuan:</strong> ${escape(input.trackingCode)}</div>
              <div><strong>Nama Event:</strong> ${escape(input.eventName)}</div>
              <div><strong>Paket:</strong> ${escape(input.packageName)}</div>
            </div>
            <a href="${trackUrl}" style="display:inline-block;padding:12px 20px;background:#6E1B28;color:#FFFFFF;text-decoration:none;border-radius:999px;font-size:13px;font-weight:600;">Cek Status &amp; Tindak Lanjut</a>
          </div>
        </div>
      `,
    });
  } catch (err) {
    console.warn("[medpart] notification email skipped:", err instanceof Error ? err.message : err);
  }
}
