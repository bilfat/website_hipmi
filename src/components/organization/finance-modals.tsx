"use client";

import { useState, useEffect } from "react";
import { MockStoreData, User, FundRequest, FinanceTransaction } from "@/types/domain";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFinanceTxFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { useAppData } from "@/lib/client/app-data";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { Send, CheckCircle2, AlertCircle, Banknote, Plus, Trash2, Download } from "lucide-react";

const INCOME_CATEGORIES = [
  "Dana dari Bendum",
  "Setoran Internal Tiket",
  "Setoran Internal Medpart",
  "Sponsorship",
  "Donasi",
  "Iuran & Kas Organisasi",
  "Pemasukan Lainnya",
];

const EXPENSE_CATEGORIES = [
  "Konsumsi",
  "Transportasi",
  "Perlengkapan",
  "Publikasi & Dekorasi",
  "Honor Pembicara / Sewa Venue",
  "Pengeluaran Lainnya",
];

const FUND_STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Menunggu Review Bendum",
  in_review: "Diperiksa Bendum",
  revision_needed: "Perlu Revisi",
  approved: "Disetujui (Siap Cair)",
  partially_disbursed: "Cair Sebagian",
  fully_disbursed: "Sudah Ditransfer (Menunggu Settlement)",
  settled: "Settled (Tuntas)",
  rejected: "Ditolak",
};

interface CreateFundRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: MockStoreData;
  currentUser?: User | null;
  defaultUnitName: string;
  lockedProjectId?: string;
  unitOnly?: boolean;
  onSuccess?: (msg: string) => void;
}

export function CreateFundRequestModal({
  isOpen,
  onClose,
  store,
  defaultUnitName,
  lockedProjectId,
  unitOnly = false,
  onSuccess,
}: CreateFundRequestModalProps) {
  const { refresh } = useAppData();
  const [purpose, setPurpose] = useState("");
  const [items, setItems] = useState<{ description: string; amount: string }[]>([
    { description: "", amount: "" },
  ]);
  const [projectId, setProjectId] = useState(lockedProjectId || "");
  const [proposalUrl, setProposalUrl] = useState("");
  const [bank, setBank] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setPurpose("");
    setItems([{ description: "", amount: "" }]);
    setProjectId(lockedProjectId || "");
    setProposalUrl("");
    setBank("");
    setAccountNumber("");
    setErrorMsg("");
  }, [isOpen, lockedProjectId]);

  const computedTotal = items.reduce(
    (sum, item) => sum + (Math.round(Number(item.amount) || 0) > 0 ? Math.round(Number(item.amount)) : 0),
    0,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items
      .map((item) => ({
        description: item.description.trim(),
        amount: Math.round(Number(item.amount) || 0),
      }))
      .filter((item) => item.description.length > 0 && item.amount > 0);

    if (!purpose.trim() || validItems.length === 0) {
      setErrorMsg("Keperluan dan minimal 1 baris rincian RAB yang valid wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const resolvedProjectId = unitOnly ? null : lockedProjectId || projectId || null;
      const proj = resolvedProjectId
        ? store.projects.find((p) => p.id === resolvedProjectId)
        : undefined;
      const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];

      await apiFetch("/api/v1/finance/fund-requests", {
        method: "POST",
        body: {
          cabinet_id: activeCab?.id,
          project_id: resolvedProjectId,
          unit_name: proj ? proj.name : defaultUnitName,
          purpose: purpose.trim(),
          items: validItems,
          proposal_external_url: proposalUrl.trim() || null,
          disbursement_bank: bank.trim() || null,
          disbursement_account_number: accountNumber.trim() || null,
          status: "submitted",
        },
      });
      await refresh();
      onSuccess?.(
        `Pengajuan RAB "${purpose.trim()}" (Rp ${computedTotal.toLocaleString("id-ID")}) berhasil dikirim ke Bendahara Umum.`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim pengajuan dana.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <EditorialModal
      isOpen={isOpen}
      onClose={onClose}
      badge="Pengajuan Dana (RAB)"
      title="Ajukan Dana Operasional / Proker"
      subtitle="Pengajuan dana akan diverifikasi dan dicairkan oleh Bendahara Umum beserta bukti transfer."
      maxWidth="md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
          >
            Batal
          </button>
          <button
            type="submit"
            form="shared-fund-req-form"
            disabled={isSubmitting}
            className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isSubmitting ? "Mengirim..." : "Kirim Pengajuan RAB"}</span>
          </button>
        </>
      }
    >
      <form id="shared-fund-req-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Keperluan Dana *</label>
          <input
            type="text"
            required
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Contoh: Konsumsi Seminar & Sewa Sound System"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="font-semibold text-wine-950">Rincian Pos RAB *</label>
            <button
              type="button"
              onClick={() => setItems((prev) => [...prev, { description: "", amount: "" }])}
              className="text-[11px] font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Tambah Pos
            </button>
          </div>
          <div className="space-y-2">
            {items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={item.description}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...next[idx], description: e.target.value };
                    setItems(next);
                  }}
                  placeholder={`Pos ${idx + 1} (misal: Sewa Sound)`}
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
                />
                <input
                  type="number"
                  required
                  min={1}
                  value={item.amount}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...next[idx], amount: e.target.value };
                    setItems(next);
                  }}
                  placeholder="Rp"
                  className="w-28 px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] font-mono text-right"
                />
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                    title="Hapus baris"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC]">
            <span className="text-neutral-dark font-medium">Total RAB Dihitung Sistem:</span>
            <strong className="font-mono text-brand-burgundy">
              Rp {computedTotal.toLocaleString("id-ID")}
            </strong>
          </div>
        </div>
        {!lockedProjectId && !unitOnly && (
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Terkait Proker (Opsional)</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
            >
              <option value="">-- Operasional Umum --</option>
              {store.projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Bank Tujuan</label>
            <input
              type="text"
              value={bank}
              onChange={(e) => setBank(e.target.value)}
              placeholder="BCA / Mandiri / BSI"
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">No. Rekening</label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] font-mono"
            />
          </div>
        </div>
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Link Proposal / Spreadsheet RAB</label>
          <input
            type="url"
            value={proposalUrl}
            onChange={(e) => setProposalUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
          />
        </div>
      </form>
    </EditorialModal>
  );
}

interface RecordTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: MockStoreData;
  currentUser?: User | null;
  lockedProjectId?: string;
  unitOnly?: boolean;
  sourceAccountLabel?: string;
  initialTransaction?: FinanceTransaction | null;
  onSuccess?: (msg: string) => void;
}

export function RecordTransactionModal({
  isOpen,
  onClose,
  store,
  lockedProjectId,
  unitOnly = false,
  sourceAccountLabel,
  initialTransaction = null,
  onSuccess,
}: RecordTransactionModalProps) {
  const { refresh, patchPayload, permissions } = useAppData();
  const isBendum = Boolean(permissions?.isBendum);
  const isEditMode = Boolean(initialTransaction);
  const isLinkedBendumTransfer =
    initialTransaction?.transfer_kind === "bendum_to_unit";
  const [txType, setTxType] = useState<"income" | "expense">(isBendum ? "expense" : "income");
  const [bendumMode, setBendumMode] = useState<"general" | "send_to_unit">("general");
  const [targetUnitType, setTargetUnitType] = useState<"project" | "compartment" | "field">("project");
  const [targetUnitId, setTargetUnitId] = useState("");
  const [activityName, setActivityName] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [proofKey, setProofKey] = useState("");
  const [proofName, setProofName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTransaction) {
      setTxType(initialTransaction.type === "income" ? "income" : "expense");
      setBendumMode(
        initialTransaction.transfer_kind === "bendum_to_unit" ? "send_to_unit" : "general",
      );
      setTargetUnitType("project");
      setTargetUnitId("");
      setActivityName(initialTransaction.activity_name || "");
      setCategory(initialTransaction.category || "");
      setAmount(String(initialTransaction.amount || ""));
      setTxDate(initialTransaction.date || new Date().toISOString().slice(0, 10));
      setDescription(initialTransaction.description || "");
      setProofKey(initialTransaction.proof_object_key || "");
      setProofName(initialTransaction.proof_file_name || "");
      setErrorMsg("");
      return;
    }
    const defaultType = isBendum ? "expense" : "income";
    setTxType(defaultType);
    setBendumMode("general");
    setTargetUnitType("project");
    setTargetUnitId(lockedProjectId || "");
    setActivityName("");
    setCategory("");
    setAmount("");
    setTxDate(new Date().toISOString().slice(0, 10));
    setDescription("");
    setProofKey("");
    setProofName("");
    setErrorMsg("");
  }, [isOpen, isBendum, lockedProjectId, initialTransaction]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) {
      setErrorMsg("Nominal transaksi wajib lebih dari 0.");
      return;
    }

    if (initialTransaction) {
      if (!isLinkedBendumTransfer && !category.trim()) {
        setErrorMsg(
          txType === "income" ? "Sumber pemasukan wajib diisi." : "Tujuan pengeluaran wajib diisi.",
        );
        return;
      }

      setIsSubmitting(true);
      setErrorMsg("");
      try {
        const res = await apiFetch<{
          transaction: Record<string, unknown>;
          linked_transaction?: Record<string, unknown>;
        }>(`/api/v1/finance/transactions/${encodeURIComponent(initialTransaction.id)}`, {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: isLinkedBendumTransfer
            ? {
                tx_date: txDate,
                activity_name: activityName.trim(),
                amount: Math.round(num),
                description: description.trim(),
                proof_object_key: proofKey || null,
                proof_file_name: proofKey ? proofName || "bukti-kas.webp" : null,
              }
            : {
                tx_date: txDate,
                type: txType,
                category: category.trim(),
                amount: Math.round(num),
                description: description.trim(),
                proof_object_key: proofKey || null,
                proof_file_name: proofKey ? proofName || "bukti-kas.webp" : null,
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

        onSuccess?.(
          isLinkedBendumTransfer
            ? `Transfer dana ke unit (Rp ${Math.round(num).toLocaleString("id-ID")}) berhasil diperbarui di Buku Kas Pusat & Unit.`
            : `Transaksi "${category.trim()}" (Rp ${Math.round(num).toLocaleString("id-ID")}) berhasil diperbarui.`,
        );
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Gagal memperbarui transaksi.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (isBendum && txType === "expense" && bendumMode === "send_to_unit" && !targetUnitId) {
      setErrorMsg("Pilih target Proker, Kompartemen, atau Bidang tujuan dana.");
      return;
    }
    if (!(isBendum && txType === "expense" && bendumMode === "send_to_unit") && !category.trim()) {
      setErrorMsg(txType === "income" ? "Sumber pemasukan wajib diisi." : "Tujuan pengeluaran wajib diisi.");
      return;
    }
    if (!proofKey) {
      setErrorMsg("Bukti transaksi / nota wajib diunggah terlebih dahulu (maks. 5 MB → ≤ 1 MB).");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
      const isSendToUnit = isBendum && txType === "expense" && bendumMode === "send_to_unit";
      await apiFetch("/api/v1/finance/transactions", {
        method: "POST",
        body: {
          cabinet_id: activeCab?.id,
          wallet_scope: "cabinet",
          transfer_kind: isSendToUnit ? "bendum_to_unit" : "standard",
          project_id: isSendToUnit && targetUnitType === "project" ? targetUnitId : null,
          compartment_id: isSendToUnit && targetUnitType === "compartment" ? targetUnitId : null,
          field_id: isSendToUnit && targetUnitType === "field" ? targetUnitId : null,
          activity_name: isSendToUnit ? activityName.trim() : "",
          tx_date: txDate,
          type: txType,
          category: isSendToUnit ? "Kirim Dana ke Unit" : category.trim(),
          amount: num,
          description: description.trim(),
          source_account: sourceAccountLabel || "Kas Pusat HIPMI PT Telkom",
          proof_object_key: proofKey,
          proof_file_name: proofName || "bukti-kas.webp",
        },
      });
      await refresh();
      onSuccess?.(
        isSendToUnit
          ? `Dana Rp ${num.toLocaleString("id-ID")} dikirim ke unit dan otomatis tercatat di buku kas unit tersebut.`
          : `Transaksi ${txType === "income" ? "Pemasukan" : "Pengeluaran"} (Rp ${num.toLocaleString("id-ID")}) berhasil dicatat.`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mencatat transaksi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <EditorialModal
      isOpen={isOpen}
      onClose={onClose}
      badge="Buku Kas Pusat Kabinet"
      title={isEditMode ? "Edit Transaksi Kas Kabinet" : "Catat Transaksi Kas Kabinet"}
      subtitle={
        isLinkedBendumTransfer
          ? "Edit pengiriman dana ke unit; perubahan nominal, tanggal, dan bukti otomatis menyinkronkan buku kas unit tujuan."
          : "Pencatatan pemasukan kas, pengeluaran operasional kabinet, atau kirim dana ke Proker/Kompartemen/Bidang."
      }
      maxWidth="md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
          >
            Batal
          </button>
          <button
            type="submit"
            form="shared-tx-form"
            disabled={isSubmitting}
            className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>
              {isSubmitting
                ? "Menyimpan..."
                : isEditMode
                  ? "Simpan Perubahan"
                  : "Simpan Transaksi"}
            </span>
          </button>
        </>
      }
    >
      <form id="shared-tx-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Jenis</label>
            <select
              value={txType}
              disabled={isLinkedBendumTransfer}
              onChange={(e) => {
                const next = e.target.value as "income" | "expense";
                setTxType(next);
                setBendumMode("general");
              }}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] disabled:bg-[#FAF6F3] disabled:text-neutral-dark"
            >
              <option value="expense">Pengeluaran Kas Kabinet</option>
              <option value="income">Pemasukan Kas Kabinet</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Tanggal</label>
            <input
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>
        </div>

        {isLinkedBendumTransfer && (
          <div className="p-3 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2">
            <span className="text-[11px] font-semibold text-brand-burgundy block">
              Transfer Terhubung ke Buku Kas Unit (Nominal &amp; tanggal ikut tersinkron)
            </span>
            <input
              type="text"
              value={activityName}
              onChange={(e) => setActivityName(e.target.value)}
              placeholder="Nama kegiatan tujuan di unit (opsional)"
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>
        )}

        {!isEditMode && isBendum && txType === "expense" && (
          <div className="p-3 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2.5">
            <label className="font-semibold text-wine-950 block">Jalur Pengeluaran Kabinet</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBendumMode("general")}
                className={`p-2 rounded-xl border text-left font-semibold ${
                  bendumMode === "general"
                    ? "bg-white border-brand-burgundy text-brand-burgundy"
                    : "bg-white/60 border-[#E9E1DC] text-wine-950"
                }`}
              >
                Pengeluaran Umum Kabinet
              </button>
              <button
                type="button"
                onClick={() => setBendumMode("send_to_unit")}
                className={`p-2 rounded-xl border text-left font-semibold ${
                  bendumMode === "send_to_unit"
                    ? "bg-gold-50 border-brand-burgundy text-brand-burgundy"
                    : "bg-white/60 border-[#E9E1DC] text-wine-950"
                }`}
              >
                Kirim ke Proker / Unit
              </button>
            </div>

            {bendumMode === "send_to_unit" && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "project", label: "Proker" },
                      { id: "compartment", label: "Kompartemen" },
                      { id: "field", label: "Bidang" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTargetUnitType(opt.id);
                        setTargetUnitId("");
                      }}
                      className={`py-1.5 rounded-lg border text-[11px] font-semibold ${
                        targetUnitType === opt.id
                          ? "bg-brand-burgundy text-white border-brand-burgundy"
                          : "bg-white border-[#E9E1DC] text-wine-950"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <select
                  required
                  value={targetUnitId}
                  onChange={(e) => setTargetUnitId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
                >
                  <option value="">
                    -- Pilih {targetUnitType === "project" ? "Program Kerja" : targetUnitType === "compartment" ? "Kompartemen" : "Bidang"} Tujuan --
                  </option>
                  {targetUnitType === "project" &&
                    store.projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  {targetUnitType === "compartment" &&
                    store.compartments.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  {targetUnitType === "field" &&
                    store.fields.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                </select>

                <input
                  type="text"
                  value={activityName}
                  onChange={(e) => setActivityName(e.target.value)}
                  placeholder="Nama kegiatan tujuan di unit (opsional, misal: Dana Awal)"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
                />
              </div>
            )}
          </div>
        )}

        {!(isBendum && txType === "expense" && bendumMode === "send_to_unit") && (
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              {txType === "income" ? "Sumber Pemasukan *" : "Tujuan Pengeluaran *"}
            </label>
            <input
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder={
                txType === "income"
                  ? "Contoh: Setoran Event Open Mind / Medpart / Sponsor Pusat"
                  : "Contoh: Biaya Administrasi Bank / Operasional Sekretariat"
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Nominal (Rp) *</label>
          <input
            type="number"
            required
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] font-mono"
          />
        </div>
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Keterangan</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] resize-none"
          />
        </div>
        <FileUploadField
          category="finance_tx_proof"
          entityId={lockedProjectId || "kas-pusat"}
          label="Bukti Transfer / Foto Nota * (maks. 5 MB → ≤ 1 MB)"
          value={proofKey || undefined}
          isPrivate
          disabled={isSubmitting}
          onUploaded={(res) => {
            setProofKey(res.objectKey);
            setProofName(res.fileName);
          }}
        />
      </form>
    </EditorialModal>
  );
}

interface FundRequestDetailModalProps {
  request: FundRequest | null;
  onClose: () => void;
  store: MockStoreData;
  currentUser?: User | null;
  isBendum: boolean;
  canConfirmReceipt: boolean;
  onUpdated?: (msg: string) => void;
}

export function FundRequestDetailModal({
  request,
  onClose,
  isBendum,
  canConfirmReceipt,
  onUpdated,
}: FundRequestDetailModalProps) {
  const { refresh } = useAppData();
  const [approvedInput, setApprovedInput] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [disburseAmount, setDisburseAmount] = useState("");
  const [proofKey, setProofKey] = useState("");
  const [proofFileName, setProofFileName] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!request) return;
    setApprovedInput(String(request.approved_amount ?? request.requested_amount));
    setReviewNotes(request.reviewer_notes ?? "");
    const maxApproved = request.approved_amount ?? request.requested_amount;
    const disbursedSoFar = (request.tranches ?? [])
      .filter((t) => t.disbursement_status === "transferred" || t.disbursement_status === "confirmed")
      .reduce((sum, t) => sum + t.amount, 0);
    const remaining = Math.max(0, maxApproved - disbursedSoFar);
    setDisburseAmount(remaining > 0 ? String(remaining) : "");
    setProofKey("");
    setProofFileName("");
  }, [request]);

  if (!request) return null;

  const statusLabel = FUND_STATUS_LABELS[request.status] || request.status;
  const maxApproved = request.approved_amount ?? request.requested_amount;
  const disbursedSoFar = (request.tranches ?? [])
    .filter((t) => t.disbursement_status === "transferred" || t.disbursement_status === "confirmed")
    .reduce((sum, t) => sum + t.amount, 0);
  const remainingDisbursable = Math.max(0, maxApproved - disbursedSoFar);
  const allTranchesConfirmed =
    (request.tranches?.length ?? 0) > 0 &&
    request.tranches.every((t) => t.disbursement_status === "confirmed");

  const handleDownloadProof = async (key: string) => {
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(key)}`,
      );
      if (res.downloadUrl) window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal membuka bukti transfer.");
    }
  };

  const handleAction = async (payload: Record<string, unknown>, successMsg: string) => {
    setIsBusy(true);
    try {
      await apiFetch(`/api/v1/finance/fund-requests/${encodeURIComponent(request.id)}`, {
        method: "PATCH",
        body: payload,
      });
      await refresh();
      onUpdated?.(successMsg);
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal memproses pengajuan dana.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <EditorialModal
      isOpen={Boolean(request)}
      onClose={onClose}
      badge={statusLabel}
      title={request.purpose}
      subtitle={`Unit: ${request.unit_name} • Diajukan: Rp ${request.requested_amount.toLocaleString("id-ID")}${request.approved_amount !== undefined
        ? ` • Disetujui: Rp ${request.approved_amount.toLocaleString("id-ID")}`
        : ""
        }`}
      maxWidth="lg"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
        >
          Tutup
        </button>
      }
    >
      <div className="space-y-4 text-xs">
        {request.items && request.items.length > 0 && (
          <div className="rounded-2xl border border-[#E9E1DC] overflow-hidden">
            <div className="px-3.5 py-2 bg-[#FCF8F6] border-b border-[#E9E1DC] font-semibold text-wine-950">
              Rincian Pos RAB ({request.items.length} item)
            </div>
            <div className="divide-y divide-[#E9E1DC]">
              {request.items.map((item, idx) => (
                <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-3">
                  <span className="text-wine-950">{item.description}</span>
                  <span className="font-mono font-semibold text-wine-950 shrink-0">
                    Rp {item.amount.toLocaleString("id-ID")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {request.reviewer_notes && (
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 text-amber-950">
            <strong className="block mb-0.5">Catatan Bendum:</strong>
            <span>{request.reviewer_notes}</span>
          </div>
        )}

        {request.tranches && request.tranches.length > 0 && (
          <div className="space-y-2">
            <strong className="text-wine-950 block">Riwayat Termin Pencairan</strong>
            <div className="space-y-2">
              {request.tranches.map((tr) => (
                <div
                  key={tr.tranche_number}
                  className="p-3 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-wine-950">
                      Termin #{tr.tranche_number} • Rp {tr.amount.toLocaleString("id-ID")}
                    </div>
                    <div className="text-[11px] text-neutral-dark">
                      Status: <span className="font-mono uppercase">{tr.disbursement_status}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {tr.proof_object_key && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadProof(tr.proof_object_key!)}
                        className="px-3 py-1.5 rounded-full bg-white border border-[#E9E1DC] text-wine-950 font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> Bukti
                      </button>
                    )}
                    {canConfirmReceipt && tr.disbursement_status === "transferred" && tr.id && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(
                            { action: "confirm_tranche", tranche_id: tr.id },
                            `Penerimaan Termin #${tr.tranche_number} dikonfirmasi.`,
                          )
                        }
                        className="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-semibold"
                      >
                        Konfirmasi Terima
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {isBendum && ["submitted", "in_review", "revision_needed"].includes(request.status) && (
          <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-3">
            <strong className="text-wine-950 block">Keputusan Review Bendahara Umum</strong>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Nominal Disetujui (Rp)</label>
                <input
                  type="number"
                  min={1}
                  value={approvedInput}
                  onChange={(e) => setApprovedInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Catatan Review</label>
                <input
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Opsional (wajib jika revisi/tolak)"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isBusy || !Number(approvedInput)}
                onClick={() =>
                  void handleAction(
                    {
                      action: "review",
                      status: "approved",
                      approved_amount: Number(approvedInput),
                      reviewer_notes: reviewNotes.trim() || null,
                    },
                    "Pengajuan dana disetujui.",
                  )
                }
                className="px-4 py-2 rounded-full bg-emerald-700 text-white font-semibold disabled:opacity-40"
              >
                Setujui RAB
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void handleAction(
                    {
                      action: "review",
                      status: "revision_needed",
                      reviewer_notes: reviewNotes.trim() || null,
                    },
                    "Pengajuan dikembalikan untuk revisi.",
                  )
                }
                className="px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-semibold"
              >
                Minta Revisi
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void handleAction(
                    {
                      action: "review",
                      status: "rejected",
                      reviewer_notes: reviewNotes.trim() || null,
                    },
                    "Pengajuan dana ditolak.",
                  )
                }
                className="px-4 py-2 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold"
              >
                Tolak
              </button>
            </div>
          </div>
        )}

        {isBendum && ["approved", "partially_disbursed"].includes(request.status) && (
          <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-wine-950 block">Cairkan Termin Dana (Wajib Bukti Transfer)</strong>
              <span className="text-[11px] font-mono text-brand-burgundy">
                Sisa Plafon: Rp {remainingDisbursable.toLocaleString("id-ID")}
              </span>
            </div>
            <input
              type="number"
              min={1}
              max={remainingDisbursable || undefined}
              value={disburseAmount}
              onChange={(e) => setDisburseAmount(e.target.value)}
              placeholder={`Maksimal Rp ${remainingDisbursable.toLocaleString("id-ID")}`}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] font-mono"
            />
            <FileUploadField
              category="finance_disbursement_proof"
              entityId={request.id}
              label="Bukti Transfer Pencairan * (maks. 5 MB → ≤ 1 MB)"
              value={proofKey || undefined}
              isPrivate
              disabled={isBusy}
              onUploaded={(res) => {
                setProofKey(res.objectKey);
                setProofFileName(res.fileName);
              }}
            />
            <button
              type="button"
              disabled={
                isBusy ||
                !proofKey ||
                !Number(disburseAmount) ||
                Number(disburseAmount) > remainingDisbursable
              }
              onClick={() =>
                void handleAction(
                  {
                    action: "disburse_tranche",
                    amount: Number(disburseAmount),
                    proof_object_key: proofKey,
                    proof_file_name: proofFileName || "bukti-transfer",
                  },
                  "Termin pencairan dana berhasil dikirim.",
                )
              }
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white font-semibold disabled:opacity-40"
            >
              Cairkan Termin
            </button>
          </div>
        )}

        {isBendum && request.status === "fully_disbursed" && (
          <div className="space-y-2">
            {!allTranchesConfirmed && (
              <p className="text-[11px] text-amber-800">
                Menunggu unit penerima mengonfirmasi semua termin sebelum dapat ditandai tuntas (settled).
              </p>
            )}
            <button
              type="button"
              disabled={isBusy || !allTranchesConfirmed}
              onClick={() =>
                void handleAction(
                  { action: "settle" },
                  "Pengajuan dana ditandai tuntas (settled).",
                )
              }
              className="px-5 py-2 rounded-full bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Tandai Tuntas (Settled)</span>
            </button>
          </div>
        )}
      </div>
    </EditorialModal>
  );
}
