import { ApiError } from "@/lib/server/http";
import type { ServerPermissions } from "@/lib/server/permissions";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { FinanceTransferKind, FinanceWalletScope } from "@/types/domain";

export interface TwoWalletTxInput {
  cabinet_id: string;
  field_id?: string | null;
  compartment_id?: string | null;
  project_id?: string | null;
  event_id?: string | null;
  medpart_submission_id?: string | null;
  tranche_id?: string | null;
  tx_date: string;
  type: "income" | "expense" | "transfer";
  wallet_scope?: FinanceWalletScope;
  transfer_kind?: FinanceTransferKind;
  activity_name?: string;
  category: string;
  amount: number;
  description?: string;
  source_account: string;
  destination_account?: string | null;
  reference_code?: string | null;
  proof_object_key?: string | null;
  proof_file_name?: string | null;
  proof_external_url?: string | null;
}

export function serializeFinanceTransaction(row: Record<string, unknown>) {
  return {
    ...row,
    unit_id: row.compartment_id ?? row.field_id ?? null,
    date: row.tx_date,
    reference_id: row.reference_code ?? null,
    wallet_scope: row.wallet_scope ?? "cabinet",
    transfer_kind: row.transfer_kind ?? "standard",
    activity_name: typeof row.activity_name === "string" ? row.activity_name : "",
    proof_external_url:
      typeof row.proof_external_url === "string" ? row.proof_external_url : null,
  };
}

export async function resolveUnitTargetName(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  scope: {
    project_id?: string | null;
    compartment_id?: string | null;
    field_id?: string | null;
  },
): Promise<string> {
  if (scope.project_id) {
    const { data } = await admin
      .from("projects")
      .select("name")
      .eq("id", scope.project_id)
      .maybeSingle();
    if (data?.name) return `Proker: ${data.name}`;
  }
  if (scope.compartment_id) {
    const { data } = await admin
      .from("compartments")
      .select("name")
      .eq("id", scope.compartment_id)
      .maybeSingle();
    if (data?.name) return data.name;
  }
  if (scope.field_id) {
    const { data } = await admin
      .from("fields")
      .select("name")
      .eq("id", scope.field_id)
      .maybeSingle();
    if (data?.name) return data.name;
  }
  return "Unit Organisasi";
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Prevents double-counting when both Bendum and Unit record the same Cabinet -> Unit transfer.
 */
export async function assertNoDuplicateBendumTransfer(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  input: {
    cabinet_id: string;
    project_id?: string | null;
    compartment_id?: string | null;
    field_id?: string | null;
    amount: number;
    tx_date: string;
    attempting_kind: "bendum_to_unit" | "unit_claim_from_bendum";
  },
) {
  let query = admin
    .from("finance_transactions")
    .select("id, transfer_kind, tx_date, amount")
    .eq("cabinet_id", input.cabinet_id)
    .eq("wallet_scope", "unit")
    .in("transfer_kind", ["bendum_to_unit", "unit_claim_from_bendum"])
    .eq("amount", input.amount)
    .neq("status", "rejected")
    .gte("tx_date", addDaysIso(input.tx_date, -3))
    .lte("tx_date", addDaysIso(input.tx_date, 3));

  if (input.project_id) query = query.eq("project_id", input.project_id);
  else if (input.compartment_id) query = query.eq("compartment_id", input.compartment_id);
  else if (input.field_id) query = query.eq("field_id", input.field_id);

  const { data } = await query.limit(1);
  if (data && data.length > 0) {
    const existingKind = (data[0] as { transfer_kind?: string }).transfer_kind;
    if (input.attempting_kind === "unit_claim_from_bendum") {
      throw new ApiError(
        409,
        existingKind === "bendum_to_unit"
          ? "Ditolak (Anti-Dobel): Dana dari Bendum ini sudah dicatat langsung oleh Bendahara Umum."
          : "Ditolak (Duplikat): Penerimaan dari Bendum dengan nominal & tanggal ini sudah tercatat.",
        "DUPLICATE_BENDUM_TRANSFER",
      );
    }
    throw new ApiError(
      409,
      existingKind === "unit_claim_from_bendum"
        ? "Unit/Proker sudah mencatat penerimaan dana ini terlebih dahulu dan kas kabinet sudah otomatis berkurang. Periksa riwayat kas Bendum."
        : "Transfer dari Bendum ke unit dengan nominal & tanggal berdekatan sudah tercatat sebelumnya.",
      "DUPLICATE_BENDUM_TRANSFER",
    );
  }
}

export function assertCanWriteScope(
  perms: ServerPermissions,
  input: {
    wallet_scope: FinanceWalletScope;
    transfer_kind: FinanceTransferKind;
    project_id?: string | null;
    compartment_id?: string | null;
    field_id?: string | null;
  },
) {
  if (perms.isBendum || perms.isSystemAdmin) return;

  if (input.wallet_scope === "cabinet" || input.transfer_kind === "bendum_to_unit") {
    throw new ApiError(
      403,
      "Hanya Bendahara Umum yang dapat mencatat transaksi langsung pada Kas Pusat Kabinet.",
      "BENDUM_REQUIRED",
    );
  }

  const hasUnitScope =
    (input.project_id && perms.managedProjectIds.includes(input.project_id)) ||
    (input.compartment_id && perms.managedCompartmentIds.includes(input.compartment_id)) ||
    (input.field_id && perms.managedFieldIds.includes(input.field_id)) ||
    perms.isTopManagement ||
    perms.isSekum;

  if (!hasUnitScope) {
    throw new ApiError(
      403,
      "Anda tidak memiliki akses menulis buku kas untuk unit atau proker ini.",
      "FINANCE_SCOPE_FORBIDDEN",
    );
  }
}

/**
 * Atomically inserts 1 (standard) or 2 linked (transfer between Cabinet <-> Unit) rows
 * so both wallets remain consistent and can be cleanly rejected/reverted together.
 */
export async function createTwoWalletTransactions(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  actorUserId: string,
  perms: ServerPermissions,
  input: TwoWalletTxInput,
): Promise<{ primary: Record<string, unknown>; linked: Record<string, unknown> | null }> {
  const walletScope: FinanceWalletScope =
    input.wallet_scope ??
    (input.project_id || input.compartment_id || input.field_id ? "unit" : "cabinet");
  const transferKind: FinanceTransferKind = input.transfer_kind ?? "standard";

  assertCanWriteScope(perms, {
    wallet_scope: walletScope,
    transfer_kind: transferKind,
    project_id: input.project_id,
    compartment_id: input.compartment_id,
    field_id: input.field_id,
  });

  if (
    transferKind !== "standard" &&
    !input.project_id &&
    !input.compartment_id &&
    !input.field_id
  ) {
    throw new ApiError(
      400,
      "Pilih target Proker, Kompartemen, atau Bidang untuk transaksi transfer antar-kas.",
      "UNIT_TARGET_REQUIRED",
    );
  }

  if (transferKind === "bendum_to_unit" || transferKind === "unit_claim_from_bendum") {
    await assertNoDuplicateBendumTransfer(admin, {
      cabinet_id: input.cabinet_id,
      project_id: input.project_id,
      compartment_id: input.compartment_id,
      field_id: input.field_id,
      amount: input.amount,
      tx_date: input.tx_date,
      attempting_kind: transferKind,
    });
  }

  const nowIso = new Date().toISOString();
  const unitName =
    transferKind === "standard"
      ? input.source_account
      : await resolveUnitTargetName(admin, input);

  // 1. Standard single-wallet entry
  if (transferKind === "standard") {
    const { data, error } = await admin
      .from("finance_transactions")
      .insert({
        cabinet_id: input.cabinet_id,
        field_id: input.field_id ?? null,
        compartment_id: input.compartment_id ?? null,
        project_id: input.project_id ?? null,
        event_id: input.event_id ?? null,
        medpart_submission_id: input.medpart_submission_id ?? null,
        tranche_id: input.tranche_id ?? null,
        tx_date: input.tx_date,
        type: input.type,
        wallet_scope: walletScope,
        transfer_kind: "standard",
        activity_name: (input.activity_name ?? "").trim(),
        category: input.category,
        amount: input.amount,
        description: input.description ?? "",
        source_account: input.source_account,
        destination_account: input.destination_account ?? null,
        status: "posted",
        reference_code: input.reference_code ?? null,
        proof_object_key: input.proof_object_key ?? null,
        proof_file_name: input.proof_file_name ?? null,
        proof_external_url: input.proof_external_url ?? null,
        recorded_by: actorUserId,
        confirmed_by: perms.isBendum ? actorUserId : null,
        confirmed_at: perms.isBendum ? nowIso : null,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new ApiError(500, error?.message || "Gagal mencatat transaksi kas", "TX_INSERT_FAILED");
    }
    return { primary: data as Record<string, unknown>, linked: null };
  }

  // 2. Two-wallet linked transfer (Bendum <-> Unit)
  const isCabinetToUnit =
    transferKind === "bendum_to_unit" || transferKind === "unit_claim_from_bendum";
  const activityLabel = (input.activity_name ?? "").trim() || (isCabinetToUnit ? "Dana dari Bendum" : "Setoran ke Bendum");

  const cabinetRowPayload = {
    cabinet_id: input.cabinet_id,
    field_id: input.field_id ?? null,
    compartment_id: input.compartment_id ?? null,
    project_id: input.project_id ?? null,
    tx_date: input.tx_date,
    type: (isCabinetToUnit ? "expense" : "income") as "income" | "expense",
    wallet_scope: "cabinet" as FinanceWalletScope,
    transfer_kind: transferKind,
    activity_name: activityLabel,
    category:
      transferKind === "bendum_to_unit"
        ? `Kirim Dana ke ${unitName}`
        : transferKind === "unit_claim_from_bendum"
          ? `Pengeluaran ke ${unitName} (Dicatat Unit)`
          : `Setoran Masuk dari ${unitName}`,
    amount: input.amount,
    description:
      input.description?.trim() ||
      (isCabinetToUnit
        ? `Penyaluran dana ke ${unitName}${activityLabel ? ` (${activityLabel})` : ""}`
        : `Setoran dana dari ${unitName}`),
    source_account: isCabinetToUnit ? "Kas Pusat Kabinet" : unitName,
    destination_account: isCabinetToUnit ? unitName : "Kas Pusat Kabinet",
    status: "posted" as const,
    reference_code: input.reference_code ?? null,
    proof_object_key: input.proof_object_key ?? null,
    proof_file_name: input.proof_file_name ?? null,
    proof_external_url: input.proof_external_url ?? null,
    recorded_by: actorUserId,
    confirmed_by: perms.isBendum ? actorUserId : null,
    confirmed_at: perms.isBendum ? nowIso : null,
  };

  const unitRowPayload = {
    cabinet_id: input.cabinet_id,
    field_id: input.field_id ?? null,
    compartment_id: input.compartment_id ?? null,
    project_id: input.project_id ?? null,
    tx_date: input.tx_date,
    type: (isCabinetToUnit ? "income" : "expense") as "income" | "expense",
    wallet_scope: "unit" as FinanceWalletScope,
    transfer_kind: transferKind,
    activity_name: activityLabel,
    category:
      isCabinetToUnit ? "Terima dari Bendum" : "Setor ke Bendum",
    amount: input.amount,
    description:
      input.description?.trim() ||
      (isCabinetToUnit
        ? `Dana diterima dari Kas Kabinet (Bendum)`
        : `Setoran / kirim dana ke Kas Kabinet (Bendum)`),
    source_account: isCabinetToUnit ? "Kas Pusat Kabinet (Bendum)" : unitName,
    destination_account: isCabinetToUnit ? unitName : "Kas Pusat Kabinet (Bendum)",
    status: "posted" as const,
    reference_code: input.reference_code ?? null,
    proof_object_key: input.proof_object_key ?? null,
    proof_file_name: input.proof_file_name ?? null,
    proof_external_url: input.proof_external_url ?? null,
    recorded_by: actorUserId,
    confirmed_by: perms.isBendum ? actorUserId : null,
    confirmed_at: perms.isBendum ? nowIso : null,
  };

  const { data: firstInserted, error: firstErr } = await admin
    .from("finance_transactions")
    .insert(transferKind === "bendum_to_unit" ? cabinetRowPayload : unitRowPayload)
    .select("*")
    .single();

  if (firstErr || !firstInserted) {
    throw new ApiError(500, firstErr?.message || "Gagal mencatat transfer utama", "TX_INSERT_FAILED");
  }

  const firstId = (firstInserted as { id: string }).id;
  const secondPayload = {
    ...(transferKind === "bendum_to_unit" ? unitRowPayload : cabinetRowPayload),
    linked_transaction_id: firstId,
  };

  const { data: secondInserted, error: secondErr } = await admin
    .from("finance_transactions")
    .insert(secondPayload)
    .select("*")
    .single();

  if (secondErr || !secondInserted) {
    // Best-effort rollback of first row
    await admin.from("finance_transactions").delete().eq("id", firstId);
    throw new ApiError(
      500,
      secondErr?.message || "Gagal menyinkronkan mutasi dua dompet",
      "TX_LINK_FAILED",
    );
  }

  const secondId = (secondInserted as { id: string }).id;
  await admin
    .from("finance_transactions")
    .update({ linked_transaction_id: secondId })
    .eq("id", firstId);

  return {
    primary: { ...(firstInserted as Record<string, unknown>), linked_transaction_id: secondId },
    linked: secondInserted as Record<string, unknown>,
  };
}

/**
 * Synchronizes a single cumulative income row in `finance_transactions` (`wallet_scope = "unit"`)
 * for an event's paid ticket revenue. Only unit/proker-owned events with revenue > 0 keep a row.
 */
export async function syncEventRevenueToUnitWallet(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  eventId: string,
): Promise<Record<string, unknown> | null> {
  const { data: txId, error } = await admin.rpc("sync_event_revenue_to_unit_wallet", {
    p_event_id: eventId,
  });

  if (error) {
    console.error("event_wallet_sync_failed", {
      eventId,
      error: error.message,
    });
    return null;
  }

  if (!txId || typeof txId !== "string") {
    return null;
  }

  const { data: row } = await admin
    .from("finance_transactions")
    .select("*")
    .eq("id", txId)
    .maybeSingle();

  return row ? serializeFinanceTransaction(row as Record<string, unknown>) : null;
}
