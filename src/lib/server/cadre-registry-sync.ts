import { resolveOrGenerateUniqueMemberId } from "./admin-domain";
import { createSupabaseAdminClient } from "./supabase";
import type { AccountStatus, CadreStatus } from "@/types/domain";

export type NimValidationReason =
  | "already_in_database"
  | "in_batch_duplicate"
  | "invalid_format";

export interface NimBatchIssue {
  index: number;
  rowNumber: number;
  nim: string;
  reason: NimValidationReason;
  message: string;
  duplicateOfRow?: number;
}

export interface NimBatchValidationResult {
  valid: boolean;
  totalCount: number;
  validCount: number;
  issueCount: number;
  issues: NimBatchIssue[];
  cleanNims: string[];
}

export function normalizeNimCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return "";
    return String(Math.trunc(raw));
  }
  if (typeof raw === "object" && "text" in (raw as Record<string, unknown>)) {
    return String((raw as { text?: unknown }).text ?? "").trim();
  }
  if (typeof raw === "object" && "result" in (raw as Record<string, unknown>)) {
    return normalizeNimCell((raw as { result?: unknown }).result);
  }
  return String(raw).trim();
}

export function validateNimBatch(
  rows: Array<{ rowNumber: number; nim: string }>,
  existingNimLowerSet: Set<string>,
): NimBatchValidationResult {
  const issues: NimBatchIssue[] = [];
  const cleanNims: string[] = [];
  const seenInBatch = new Map<string, number>();

  rows.forEach((row, index) => {
    const clean = row.nim.trim();
    const lower = clean.toLowerCase();

    if (clean.length < 3 || clean.length > 40 || !/^[A-Za-z0-9._/-]+$/.test(clean)) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        nim: clean,
        reason: "invalid_format",
        message: "Format NIM tidak valid (harus 3–40 karakter huruf/angka tanpa spasi).",
      });
      return;
    }

    const firstRow = seenInBatch.get(lower);
    if (firstRow !== undefined) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        nim: clean,
        reason: "in_batch_duplicate",
        message: `Duplikat dengan baris #${firstRow} pada data yang diinput.`,
        duplicateOfRow: firstRow,
      });
      return;
    }

    seenInBatch.set(lower, row.rowNumber);

    if (existingNimLowerSet.has(lower)) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        nim: clean,
        reason: "already_in_database",
        message: "NIM ini sudah terdaftar di Database Kader.",
      });
      return;
    }

    cleanNims.push(clean);
  });

  return {
    valid: issues.length === 0 && cleanNims.length > 0,
    totalCount: rows.length,
    validCount: cleanNims.length,
    issueCount: issues.length,
    issues,
    cleanNims,
  };
}

export interface ProfileMatchCandidate {
  id: string;
  nim: string | null;
  account_status: AccountStatus;
  cadre_status: CadreStatus;
  cadre_level: number | null;
  member_id: string | null;
}

/**
 * Option B Automatic Cadre Promotion:
 * - If account is active (email confirmed) and status is not_verified / candidate / pending_verification:
 *   automatically promotes to verified, generates unique e-KTA member_id, and sends in-app notification.
 * - If account is still verification_pending:
 *   flags pending_verification so handle_auth_user_email_confirmed() promotes it upon email confirmation.
 */
export async function syncProfileWithCadreRegistry(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  profile: ProfileMatchCandidate,
  nim: string,
  presetMemberId?: string | null,
): Promise<{
  outcome: "auto_verified" | "flagged_pending" | "already_verified" | "skipped";
  memberId: string | null;
}> {
  if (profile.cadre_status === "verified") {
    return { outcome: "already_verified", memberId: profile.member_id };
  }

  if (profile.account_status === "suspended" || profile.account_status === "inactive") {
    return { outcome: "skipped", memberId: profile.member_id };
  }

  const eligibleStatuses: CadreStatus[] = [
    "not_verified",
    "candidate",
    "pending_verification",
  ];
  if (!eligibleStatuses.includes(profile.cadre_status)) {
    return { outcome: "skipped", memberId: profile.member_id };
  }

  if (profile.account_status === "active") {
    const resolvedMemberId =
      profile.member_id && profile.member_id.trim().length > 0
        ? profile.member_id
        : await resolveOrGenerateUniqueMemberId(admin, {
            userId: profile.id,
            nim,
            explicitMemberId: presetMemberId ?? undefined,
          });

    const { error: updateErr } = await admin
      .from("profiles")
      .update({
        cadre_status: "verified",
        cadre_level: profile.cadre_level ?? 1,
        member_id: resolvedMemberId,
      })
      .eq("id", profile.id);

    if (updateErr) {
      throw updateErr;
    }

    try {
      await admin.from("notifications").insert({
        user_id: profile.id,
        category: "system",
        title: "Akun Kader Resmi Terverifikasi",
        message: `Selamat! NIM Anda (${nim}) tercatat di Database Kader HIPMI PT Universitas Telkom. Status Kader aktif dan e-KTA ${resolvedMemberId} telah diterbitkan otomatis.`,
        source_route: "/personal/keanggotaan",
      });
    } catch {
      // Non-fatal notification insert
    }

    return { outcome: "auto_verified", memberId: resolvedMemberId };
  }

  // Account exists but email is still verification_pending
  if (profile.cadre_status !== "pending_verification") {
    const { error: flagErr } = await admin
      .from("profiles")
      .update({ cadre_status: "pending_verification" })
      .eq("id", profile.id);
    if (flagErr) {
      throw flagErr;
    }
  }

  return { outcome: "flagged_pending", memberId: profile.member_id };
}
