"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFinanceTxFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { RecordTransactionModal } from "@/components/organization/finance-modals";
import { ScopedFinanceHub } from "@/components/organization/scoped-finance-hub";
import { EditorialModal } from "@/components/ui/editorial-modal";
import type { FinanceTransaction } from "@/types/domain";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Pencil,
  Search,
  Ticket,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
} from "lucide-react";

function formatRp(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

export default function FinanceMultiUnitPage() {
  const { store, currentUser, permissions, patchPayload } = useAppData();

  const profile = permissions?.orgRoleProfile;
  const isUnitScoped = profile === "kakom" || profile === "kabid" || profile === "staff";
  const myComp =
    (profile === "kakom" || profile === "staff") && permissions?.managedCompartmentId
      ? store.compartments.find((c) => c.id === permissions.managedCompartmentId)
      : null;
  const myField =
    profile === "kabid" && permissions?.managedFieldId
      ? store.fields.find((f) => f.id === permissions.managedFieldId)
      : null;
  const myUnitName = myComp?.name || myField?.name || "";

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [filterMode, setFilterMode] = useState<
    "all" | "income" | "expense" | "unit_transfers" | "rejected"
  >("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [serverRevenueTotal, setServerRevenueTotal] = useState<number | null>(null);

  // Reject/Cancel transfer modal (Bendum safeguard)
  const [rejectTarget, setRejectTarget] = useState<FinanceTransaction | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectBusy, setRejectBusy] = useState(false);

  // Proof photo modal
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofTitle, setProofTitle] = useState("");

  useEffect(() => {
    if (isUnitScoped) return;
    if (!permissions?.isBendum && !permissions?.isTopManagement && !permissions?.isSekum) {
      return;
    }
    let cancelled = false;
    apiFetch<{
      ticket_revenue_aggregate: number;
    }>("/api/v1/finance/revenue-summary")
      .then((res) => {
        if (!cancelled) {
          setServerRevenueTotal(res.ticket_revenue_aggregate || 0);
        }
      })
      .catch(() => {
        // fallback below
      });
    return () => {
      cancelled = true;
    };
  }, [isUnitScoped, permissions?.isBendum, permissions?.isTopManagement, permissions?.isSekum]);

  const allTransactions = useMemo(
    () => store.finance_transactions || [],
    [store.finance_transactions],
  );

  // If Kakom / Kabid / Staff, show compact Unified Finance Hub with Source/Compartment/Proker filters
  if (isUnitScoped) {
    const fieldComps = myField
      ? store.compartments.filter((c) => c.field_id === myField.id)
      : [];
    const fieldCompIdSet = new Set(fieldComps.map((c) => c.id));
    const scopedProjects = myField
      ? store.projects.filter(
          (p) =>
            p.field_id === myField.id ||
            (p.compartment_id && fieldCompIdSet.has(p.compartment_id)),
        )
      : myComp
        ? store.projects.filter((p) => p.compartment_id === myComp.id)
        : [];

    return (
      <div className="space-y-6 pb-12">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            {profile === "kabid" ? "Administrasi Bidang" : "Administrasi Unit"} • Keuangan{" "}
            {myUnitName || "Unit"}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Keuangan {myUnitName || "Unit"}
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            {profile === "kabid"
              ? `Pantau terpadu kas khusus ${myUnitName || "Bidang"}, kompartemen bawahan, dan seluruh program kerja dalam satu tampilan filter.`
              : `Kelola kas ${myUnitName || "Kompartemen"} dan pantau transaksi seluruh program kerja di bawah unit ini menggunakan filter sumber.`}
          </p>
        </div>

        <ScopedFinanceHub
          mode="admin_unit"
          field={myField}
          compartment={myComp}
          compartments={fieldComps}
          projects={scopedProjects}
          canWriteUnit={true}
          canWriteProject={profile === "kakom" || profile === "staff"}
        />
      </div>
    );
  }

  // Cabinet cashbook transactions (wallet_scope === "cabinet")
  const cabinetTransactions = allTransactions.filter(
    (t) => (t.wallet_scope ?? "cabinet") === "cabinet",
  );
  const postedCabinetTx = cabinetTransactions.filter((t) => t.status === "posted");

  const cabinetIncome = postedCabinetTx
    .filter((t) => t.type === "income")
    .reduce((acc, t) => acc + t.amount, 0);
  const cabinetExpense = postedCabinetTx
    .filter((t) => t.type === "expense")
    .reduce((acc, t) => acc + t.amount, 0);
  const cabinetBalance = cabinetIncome - cabinetExpense;

  const unitTransferPendingReviewCount = cabinetTransactions.filter(
    (t) =>
      t.status !== "rejected" &&
      (t.transfer_kind === "unit_claim_from_bendum" || t.transfer_kind === "unit_to_bendum"),
  ).length;

  const eventTicketRevenue =
    serverRevenueTotal ??
    store.reservations
      .filter((r) => r.payment_status === "paid")
      .reduce((acc, r) => acc + (r.amount || 0), 0);

  const filteredCabinetTx = cabinetTransactions.filter((t) => {
    if (filterMode === "income" && (t.type !== "income" || t.status === "rejected")) return false;
    if (filterMode === "expense" && (t.type !== "expense" || t.status === "rejected")) return false;
    if (
      filterMode === "unit_transfers" &&
      (!t.transfer_kind || t.transfer_kind === "standard")
    ) {
      return false;
    }
    if (filterMode === "rejected" && t.status !== "rejected") return false;

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      return (
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.source_account.toLowerCase().includes(q) ||
        (t.destination_account || "").toLowerCase().includes(q) ||
        (t.activity_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleRejectTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !rejectReason.trim()) return;
    setRejectBusy(true);
    try {
      const res = await apiFetch<{
        transaction: Record<string, unknown>;
        linked_transaction?: Record<string, unknown>;
      }>(`/api/v1/finance/transactions/${encodeURIComponent(rejectTarget.id)}`, {
        method: "PATCH",
        skipGlobalMutationEvent: true,
        body: {
          status: "rejected",
          rejection_reason: rejectReason.trim(),
        },
      });
      patchPayload((prev) => {
        let next = upsertEntityInSlice(
          prev.transactions,
          normalizeFinanceTxFromApi(res.transaction),
        );
        if (res.linked_transaction) {
          next = upsertEntityInSlice(
            next,
            normalizeFinanceTxFromApi(res.linked_transaction),
          );
        }
        return { ...prev, transactions: next };
      });
      setRejectTarget(null);
      setRejectReason("");
      setFeedback({
        type: "ok",
        text: "Transaksi transfer ditolak/dibatalkan. Saldo Kas Kabinet dan Saldo Unit otomatis disinkronkan kembali.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menolak transaksi.",
      });
    } finally {
      setRejectBusy(false);
    }
  };

  const handleOpenProof = async (tx: FinanceTransaction) => {
    if (!tx.proof_object_key) return;
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(tx.proof_object_key)}`,
      );
      setProofTitle(`${tx.category} (${tx.date})`);
      setProofPreviewUrl(res.downloadUrl);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal membuka bukti foto.",
      });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-0.5">
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8C563E] font-bold">
            Kebendaharaan Kabinet • Kas Pusat &amp; Arus Transfer Unit
          </span>
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            Buku Kas Kabinet
          </h1>
          <p className="text-xs text-[#5E524E] max-w-2xl">
            Kelola kas pusat kabinet, kirim dana langsung ke Proker / Kompartemen / Bidang tanpa RAB, dan pantau mutasi transfer dari unit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Link
            href="/organization/finance/kas"
            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Wallet className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Kas Pengurus</span>
          </Link>
          <Link
            href="/organization/finance/units"
            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Building2 className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Pantau Keuangan Unit</span>
          </Link>
          <Link
            href="/organization/finance/revenue"
            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Ticket className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Audit Event</span>
          </Link>
          <Link
            href="/organization/finance/medpart"
            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Megaphone className="w-3.5 h-3.5 text-[#8A5A2B]" />
            <span>Audit Medpart</span>
          </Link>
          {permissions?.isBendum && (
            <button
              type="button"
              onClick={() => setTxModalOpen(true)}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>Catat Transaksi / Kirim Dana</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="p-3 sm:p-4 rounded-xl bg-[#26090E] text-white border border-[#E8B577]/40 space-y-1">
          <span className="text-[11px] font-semibold text-[#E8B577] flex items-center justify-between gap-1">
            <span className="truncate">Saldo Kas Kabinet</span>
            <Wallet className="w-4 h-4 shrink-0" />
          </span>
          <strong className="font-serif text-base sm:text-xl font-bold block tabular-nums truncate">
            {formatRp(cabinetBalance)}
          </strong>
          <span className="text-[11px] text-white/75 block truncate">
            Pemasukan dikurangi pengeluaran pusat
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
          <span className="text-[11px] font-semibold text-[#5E524E] flex items-center justify-between gap-1">
            <span className="truncate">Pemasukan Kas Pusat</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </span>
          <strong className="font-serif text-base sm:text-xl font-bold text-emerald-700 block tabular-nums truncate">
            +{formatRp(cabinetIncome)}
          </strong>
          <span className="text-[11px] text-[#5E524E] block truncate">
            Setoran event, medpart, dan unit
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
          <span className="text-[11px] font-semibold text-[#5E524E] flex items-center justify-between gap-1">
            <span className="truncate">Pengeluaran &amp; Kirim Unit</span>
            <TrendingDown className="w-4 h-4 text-rose-600 shrink-0" />
          </span>
          <strong className="font-serif text-base sm:text-xl font-bold text-rose-700 block tabular-nums truncate">
            -{formatRp(cabinetExpense)}
          </strong>
          <span className="text-[11px] text-[#5E524E] block truncate">
            {unitTransferPendingReviewCount} mutasi transfer unit
          </span>
        </div>

        <Link
          href="/organization/finance/revenue"
          className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 space-y-1 transition-colors"
        >
          <span className="text-[11px] font-semibold text-[#5E524E] flex items-center justify-between gap-1">
            <span className="truncate">Audit Tiket Event</span>
            <Layers className="w-4 h-4 text-[#8A5A2B] shrink-0" />
          </span>
          <strong className="font-serif text-base sm:text-xl font-bold text-wine-950 block tabular-nums truncate">
            {formatRp(eventTicketRevenue)}
          </strong>
          <span className="text-[11px] text-brand-burgundy font-semibold block truncate">
            Rekap per Proker &amp; Unit →
          </span>
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="p-3 rounded-xl bg-white border border-[#E6DCD6] flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#5E524E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari keterangan, tujuan, sumber, atau nama unit/proker..."
            className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg bg-[#FAF6F3] border border-[#E6DCD6] text-xs text-wine-950"
          />
        </div>
        <select
          value={filterMode}
          onChange={(e) => setFilterMode(e.target.value as typeof filterMode)}
          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FAF6F3] border border-[#E6DCD6] text-xs text-wine-950"
        >
          <option value="all">Semua Mutasi Kas ({cabinetTransactions.length})</option>
          <option value="income">Pemasukan Kas Pusat</option>
          <option value="expense">Pengeluaran &amp; Kirim ke Unit</option>
          <option value="unit_transfers">Mutasi Transfer ↔ Unit/Proker</option>
          <option value="rejected">Ditolak / Dibatalkan</option>
        </select>
      </div>

      {/* Cabinet Cashbook Table */}
      <div className="rounded-xl bg-white border border-[#E6DCD6] overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="bg-[#FAF4F0] border-b border-[#E2D7D0] text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
              <th className="py-3.5 px-4">Tanggal</th>
              <th className="py-3.5 px-4">Jenis &amp; Alur</th>
              <th className="py-3.5 px-4">Kategori / Tujuan &amp; Keterangan</th>
              <th className="py-3.5 px-4 text-right">Nominal</th>
              <th className="py-3.5 px-4 text-right">Bukti &amp; Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFE7E2] text-xs">
            {filteredCabinetTx.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-neutral-dark">
                  Belum ada catatan mutasi kas kabinet yang sesuai filter.
                </td>
              </tr>
            ) : (
              filteredCabinetTx.map((tx) => {
                const isInc = tx.type === "income";
                const isRejected = tx.status === "rejected";
                const isUnitTriggered =
                  tx.transfer_kind === "unit_claim_from_bendum" ||
                  tx.transfer_kind === "unit_to_bendum";
                const canReject =
                  Boolean(permissions?.isBendum) && !isRejected && isUnitTriggered;
                const isDuesSynced = tx.activity_name === "Kas Pengurus Kabinet";
                const canEdit =
                  Boolean(permissions?.isBendum) &&
                  !isRejected &&
                  !tx.tranche_id &&
                  !tx.event_id &&
                  !isDuesSynced &&
                  (!tx.transfer_kind ||
                    tx.transfer_kind === "standard" ||
                    tx.transfer_kind === "bendum_to_unit");

                return (
                  <tr
                    key={tx.id}
                    className={
                      isRejected ? "bg-rose-50/40 opacity-75" : "hover:bg-[#FCF8F6]/70"
                    }
                  >
                    <td className="py-3.5 px-4 font-mono text-wine-950 whitespace-nowrap align-top">
                      {tx.date}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap align-top">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                          isRejected
                            ? "bg-rose-100 text-rose-800 border-rose-200"
                            : isInc
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-rose-50 text-rose-800 border-rose-200"
                        }`}
                      >
                        {isInc ? (
                          <ArrowDownLeft className="w-3 h-3" />
                        ) : (
                          <ArrowUpRight className="w-3 h-3" />
                        )}
                        {isRejected ? "Dibatalkan" : isInc ? "Masuk" : "Keluar"}
                      </span>
                      {tx.transfer_kind === "unit_claim_from_bendum" && (
                        <span className="mt-1 block text-[10px] font-mono text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full w-fit">
                          Dicatat Duluan oleh Unit
                        </span>
                      )}
                      {tx.transfer_kind === "bendum_to_unit" && (
                        <span className="mt-1 block text-[10px] font-mono text-brand-burgundy bg-gold-50 border border-gold-300 px-2 py-0.5 rounded-full w-fit">
                          Kirim ke Unit
                        </span>
                      )}
                      {tx.transfer_kind === "unit_to_bendum" && (
                        <span className="mt-1 block text-[10px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full w-fit">
                          Setoran dari Unit
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <strong className="text-wine-950 block">{tx.category}</strong>
                      <span className="text-[11px] text-neutral-dark block">
                        {tx.description || "-"}
                      </span>
                      {tx.activity_name && (
                        <span className="text-[10px] font-mono text-brand-burgundy block mt-0.5">
                          Kegiatan: {tx.activity_name}
                        </span>
                      )}
                      {tx.rejection_reason && (
                        <span className="text-[11px] text-rose-700 block mt-0.5">
                          Alasan batal: {tx.rejection_reason}
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono font-bold whitespace-nowrap align-top ${
                        isRejected
                          ? "line-through text-neutral-light"
                          : isInc
                            ? "text-emerald-700"
                            : "text-rose-700"
                      }`}
                    >
                      {isInc ? "+" : "-"}
                      {formatRp(tx.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-1.5">
                        {tx.proof_object_key && (
                          <button
                            type="button"
                            onClick={() => void handleOpenProof(tx)}
                            className="px-2.5 py-1 rounded-full bg-[#FCF8F6] border border-[#E2D7D0] text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-gold-50"
                          >
                            <ImageIcon className="w-3 h-3" /> Bukti
                          </button>
                        )}
                        {tx.proof_external_url && (
                          <a
                            href={tx.proof_external_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-full bg-white border border-[#E2D7D0] text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-gold-50"
                          >
                            <ExternalLink className="w-3 h-3" /> Link
                          </a>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setEditingTx(tx)}
                            className="px-2.5 py-1 rounded-full bg-white border border-[#E2D7D0] text-wine-950 text-[11px] font-semibold inline-flex items-center gap-1 hover:border-brand-burgundy/40 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3 text-brand-burgundy" /> Edit
                          </button>
                        )}
                        {canReject && (
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(tx);
                              setRejectReason("");
                            }}
                            className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-rose-100"
                          >
                            <XCircle className="w-3 h-3" /> Tolak / Batal
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Record / Edit Bendum Transaction Modal */}
      <RecordTransactionModal
        isOpen={txModalOpen || Boolean(editingTx)}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        store={store}
        currentUser={currentUser}
        initialTransaction={editingTx}
        onSuccess={(msg) => setFeedback({ type: "ok", text: msg })}
      />

      {/* Reject/Cancel Unit-Initiated Transfer Modal */}
      <EditorialModal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Tolak / Batalkan Transaksi Unit"
        subtitle={
          rejectTarget
            ? `${rejectTarget.category} • ${formatRp(rejectTarget.amount)}`
            : ""
        }
        maxWidth="sm"
      >
        <form onSubmit={handleRejectTransfer} className="space-y-4 text-xs">
          <p className="text-neutral-dark leading-relaxed">
            Membatalkan transaksi ini otomatis <strong>mengembalikan Saldo Kas Kabinet maupun Saldo Unit/Proker</strong> terkait ke keadaan sebelum dicatat.
          </p>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950 block">
              Alasan Penolakan / Pembatalan *
            </label>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Nominal tidak sesuai transfer atau bukan dana dari Kas Pusat..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] text-neutral-dark font-semibold"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={rejectBusy || !rejectReason.trim()}
              className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50"
            >
              {rejectBusy ? "Memproses..." : "Ya, Tolak & Batalkan"}
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* Proof Preview Modal */}
      <EditorialModal
        isOpen={Boolean(proofPreviewUrl)}
        onClose={() => setProofPreviewUrl(null)}
        title={proofTitle || "Bukti Transaksi"}
        maxWidth="md"
      >
        {proofPreviewUrl && (
          <div className="space-y-3 text-center text-xs">
            <img
              src={proofPreviewUrl}
              alt={proofTitle}
              className="max-h-96 mx-auto rounded-2xl border border-[#E9E1DC] object-contain"
            />
            <a
              href={proofPreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-brand-burgundy hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Buka Gambar Asli
            </a>
          </div>
        )}
      </EditorialModal>
    </div>
  );
}
