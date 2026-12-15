import type {
  CabinetDuesConfig,
  CabinetDuesOfficerRow,
  CabinetDuesPayment,
  CabinetDuesTerm,
  DuesPaymentEffectiveStatus,
  DuesPaymentStatus,
  DuesRoleKey,
  PersonalDuesSummary,
} from "@/types/domain";
import {
  createEmptyRoleAmounts,
  DUES_ROLE_KEYS,
  DUES_ROLE_ORDER,
  getDuesRoleLabel,
  getDuesRoleRank,
  isDuesRoleKey,
  normalizeRoleAmounts,
} from "@/lib/dues-roles";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export {
  createEmptyRoleAmounts,
  DUES_ROLE_KEYS,
  DUES_ROLE_ORDER,
  getDuesRoleLabel,
  getDuesRoleRank,
  isDuesRoleKey,
  normalizeRoleAmounts,
};

export function serializeDuesConfig(
  cabinetId: string,
  row: Record<string, unknown> | null | undefined,
): CabinetDuesConfig {
  const qrisKey =
    typeof row?.qris_image_key === "string" && row.qris_image_key.trim()
      ? row.qris_image_key.trim()
      : null;
  return {
    id: typeof row?.id === "string" ? row.id : `dues-cfg-${cabinetId}`,
    cabinet_id: cabinetId,
    annual_amounts: normalizeRoleAmounts(row?.annual_amounts),
    qris_image_key: qrisKey,
    qris_image_url: resolvePublicAssetUrl(qrisKey),
    payment_note: typeof row?.payment_note === "string" ? row.payment_note : "",
    updated_by: typeof row?.updated_by === "string" ? row.updated_by : null,
    updated_at:
      typeof row?.updated_at === "string"
        ? row.updated_at
        : new Date().toISOString(),
  };
}

export function serializeDuesTerm(row: Record<string, unknown>): CabinetDuesTerm {
  return {
    id: String(row.id),
    cabinet_id: String(row.cabinet_id),
    term_number: Number(row.term_number || 1),
    title: String(row.title || `Termin ${row.term_number || 1}`),
    due_at: String(row.due_at),
    role_amounts: normalizeRoleAmounts(row.role_amounts),
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

export function serializeDuesPayment(row: Record<string, unknown>): CabinetDuesPayment {
  const rawRole = String(row.role_at_payment || "staff");
  return {
    id: String(row.id),
    cabinet_id: String(row.cabinet_id),
    term_id: String(row.term_id),
    user_id: String(row.user_id),
    role_at_payment: isDuesRoleKey(rawRole) ? rawRole : "staff",
    expected_amount: Number(row.expected_amount || 0),
    paid_amount: Number(row.paid_amount || 0),
    proof_object_key:
      typeof row.proof_object_key === "string" && row.proof_object_key.trim()
        ? row.proof_object_key
        : null,
    proof_file_name:
      typeof row.proof_file_name === "string" ? row.proof_file_name : null,
    status: (row.status as DuesPaymentStatus) || "pending_review",
    rejection_reason:
      typeof row.rejection_reason === "string" ? row.rejection_reason : null,
    submitted_at:
      typeof row.submitted_at === "string" ? row.submitted_at : null,
    is_late: Boolean(row.is_late),
    reviewed_by: typeof row.reviewed_by === "string" ? row.reviewed_by : null,
    reviewed_at: typeof row.reviewed_at === "string" ? row.reviewed_at : null,
    finance_transaction_id:
      typeof row.finance_transaction_id === "string"
        ? row.finance_transaction_id
        : null,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

export function pickPrimaryOfficerAssignment(
  assignments: Array<{
    cabinet_id?: string | null;
    base_role?: string | null;
    position_title?: string | null;
    status?: string | null;
  }>,
  cabinetId?: string | null,
): { baseRole: DuesRoleKey; positionTitle: string } | null {
  let best: { baseRole: DuesRoleKey; positionTitle: string; rank: number } | null =
    null;
  for (const a of assignments) {
    if (a.status && a.status !== "active") continue;
    if (cabinetId && a.cabinet_id && a.cabinet_id !== cabinetId) continue;
    if (!isDuesRoleKey(a.base_role)) continue;
    const rank = getDuesRoleRank(a.base_role);
    if (!best || rank < best.rank) {
      best = {
        baseRole: a.base_role,
        positionTitle:
          (a.position_title || "").trim() || getDuesRoleLabel(a.base_role),
        rank,
      };
    }
  }
  return best
    ? { baseRole: best.baseRole, positionTitle: best.positionTitle }
    : null;
}

export function computeEffectiveDuesStatus(
  term: Pick<CabinetDuesTerm, "due_at">,
  payment: CabinetDuesPayment | null | undefined,
  nowMs = Date.now(),
): { status: DuesPaymentEffectiveStatus; is_late: boolean } {
  const dueMs = new Date(term.due_at).getTime();
  const isPastDeadline = Number.isFinite(dueMs) && nowMs > dueMs;

  if (!payment) {
    return {
      status: isPastDeadline ? "overdue" : "unpaid",
      is_late: isPastDeadline,
    };
  }
  if (payment.status === "approved") {
    return { status: "approved", is_late: Boolean(payment.is_late) };
  }
  if (payment.status === "rejected") {
    return { status: "rejected", is_late: isPastDeadline };
  }
  return {
    status: "pending_review",
    is_late: Boolean(payment.is_late) || isPastDeadline,
  };
}

export function computePersonalDuesSummary(params: {
  cabinetId: string | null;
  role: DuesRoleKey | null;
  positionTitle: string | null;
  config: CabinetDuesConfig | null;
  terms: CabinetDuesTerm[];
  ownPayments: CabinetDuesPayment[];
  nowMs?: number;
}): PersonalDuesSummary | null {
  if (!params.cabinetId || !params.role) return null;
  const { role, config, terms, ownPayments } = params;
  const configuredAnnual = config ? config.annual_amounts[role] || 0 : 0;
  const termsSum = terms.reduce(
    (sum, t) => sum + Number(t.role_amounts[role] || 0),
    0,
  );
  const annualTarget = configuredAnnual > 0 ? configuredAnnual : termsSum;

  const paymentByTermId = new Map(ownPayments.map((p) => [p.term_id, p]));
  let paidTotal = 0;
  let approvedTermsCount = 0;
  let pendingReviewCount = 0;
  let rejectedCount = 0;
  let nextDueAt: string | null = null;
  let nextDueTitle: string | null = null;

  const sortedTerms = [...terms].sort((a, b) => a.term_number - b.term_number);
  for (const term of sortedTerms) {
    const payment = paymentByTermId.get(term.id);
    if (payment?.status === "approved") {
      paidTotal +=
        payment.paid_amount > 0
          ? payment.paid_amount
          : Number(term.role_amounts[role] || 0);
      approvedTermsCount += 1;
    } else {
      if (!nextDueAt && Number(term.role_amounts[role] || 0) > 0) {
        nextDueAt = term.due_at;
        nextDueTitle = term.title;
      }
      if (payment?.status === "pending_review") pendingReviewCount += 1;
      if (payment?.status === "rejected") rejectedCount += 1;
    }
  }

  return {
    cabinet_id: params.cabinetId,
    role,
    position_title: params.positionTitle,
    annual_target: annualTarget,
    paid_total: paidTotal,
    approved_terms_count: approvedTermsCount,
    total_terms_count: sortedTerms.length,
    pending_review_count: pendingReviewCount,
    rejected_count: rejectedCount,
    next_due_at: nextDueAt,
    next_due_title: nextDueTitle,
  };
}

export interface DuesOfficerProfile {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  base_role: DuesRoleKey;
  position_title: string;
}

export async function loadCabinetStructuralOfficers(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  cabinetId: string,
): Promise<DuesOfficerProfile[]> {
  const { data: assignmentRows, error: assignErr } = await admin
    .from("cabinet_assignments")
    .select("user_id, base_role, position_title, status, started_at")
    .eq("cabinet_id", cabinetId)
    .eq("status", "active");

  if (assignErr) {
    throw new Error(`Gagal memuat penugasan pengurus: ${assignErr.message}`);
  }

  const rows = (assignmentRows ?? []) as Array<{
    user_id: string;
    base_role: string;
    position_title: string;
    status: string;
  }>;

  const bestByUser = new Map<
    string,
    { base_role: DuesRoleKey; position_title: string; rank: number }
  >();
  for (const r of rows) {
    if (!isDuesRoleKey(r.base_role)) continue;
    const rank = getDuesRoleRank(r.base_role);
    const existing = bestByUser.get(r.user_id);
    if (!existing || rank < existing.rank) {
      bestByUser.set(r.user_id, {
        base_role: r.base_role,
        position_title:
          (r.position_title || "").trim() || getDuesRoleLabel(r.base_role),
        rank,
      });
    }
  }

  const userIds = Array.from(bestByUser.keys());
  if (userIds.length === 0) return [];

  const { data: profileRows, error: profErr } = await admin
    .from("profiles")
    .select("id, name, email, phone, account_status")
    .in("id", userIds);

  if (profErr) {
    throw new Error(`Gagal memuat profil pengurus: ${profErr.message}`);
  }

  const officers: DuesOfficerProfile[] = [];
  for (const prof of (profileRows ?? []) as Array<{
    id: string;
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    account_status?: string | null;
  }>) {
    if (prof.account_status && prof.account_status !== "active") continue;
    const roleMeta = bestByUser.get(prof.id);
    if (!roleMeta) continue;
    officers.push({
      user_id: prof.id,
      name: (prof.name || "").trim() || "Pengurus",
      email: (prof.email || "").trim() || "-",
      phone: (prof.phone || "").trim() || "-",
      base_role: roleMeta.base_role,
      position_title: roleMeta.position_title,
    });
  }

  return officers.sort(
    (a, b) =>
      getDuesRoleRank(a.base_role) - getDuesRoleRank(b.base_role) ||
      a.name.localeCompare(b.name, "id-ID"),
  );
}

export function buildTermOfficerRows(params: {
  officers: DuesOfficerProfile[];
  term: CabinetDuesTerm;
  payments: CabinetDuesPayment[];
  nowMs?: number;
}): CabinetDuesOfficerRow[] {
  const paymentByUser = new Map<string, CabinetDuesPayment>();
  for (const p of params.payments) {
    if (p.term_id === params.term.id) {
      paymentByUser.set(p.user_id, p);
    }
  }

  return params.officers.map((officer) => {
    const payment = paymentByUser.get(officer.user_id) ?? null;
    const expectedAmount =
      payment?.expected_amount && payment.expected_amount > 0
        ? payment.expected_amount
        : Number(params.term.role_amounts[officer.base_role] || 0);
    const eff = computeEffectiveDuesStatus(params.term, payment, params.nowMs);
    return {
      user_id: officer.user_id,
      name: officer.name,
      email: officer.email,
      phone: officer.phone,
      base_role: officer.base_role,
      position_title: officer.position_title,
      expected_amount: expectedAmount,
      payment,
      effective_status: eff.status,
      is_late: eff.is_late,
    };
  });
}
