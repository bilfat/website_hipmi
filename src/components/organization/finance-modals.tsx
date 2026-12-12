"use client";

import { useState, useEffect } from "react";
import { MockStoreData, User, FundRequest } from "@/types/domain";
import { apiFetch } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { Send, CheckCircle2, AlertCircle, Banknote } from "lucide-react";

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
  onSuccess?: (msg: string) => void;
}

export function CreateFundRequestModal({
  isOpen,
  onClose,
  store,
  defaultUnitName,
  lockedProjectId,
  onSuccess,
}: CreateFundRequestModalProps) {
  const { refresh } = useAppData();
  const [purpose, setPurpose] = useState("");
  const [amount, setAmount] = useState("");
  const [projectId, setProjectId] = useState(lockedProjectId || "");
  const [proposalUrl, setProposalUrl] = useState("");
  const [bank, setBank] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setPurpose("");
    setAmount("");
    setProjectId(lockedProjectId || "");
    setProposalUrl("");
    setBank("");
    setAccountNumber("");
    setErrorMsg("");
  }, [isOpen, lockedProjectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!purpose.trim() || !num || num <= 0) {
      setErrorMsg("Keperluan dan nominal dana wajib valid.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const resolvedProjectId = lockedProjectId || projectId || null;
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
          requested_amount: num,
          proposal_external_url: proposalUrl.trim() || null,
          disbursement_bank: bank.trim() || null,
          disbursement_account_number: accountNumber.trim() || null,
          status: "submitted",
        },
      });
      await refresh();
      onSuccess?.(
        `Pengajuan RAB "${purpose.trim()}" (Rp ${num.toLocaleString("id-ID")}) berhasil dikirim ke Bendahara Umum.`,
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
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Nominal Pengajuan (Rp) *</label>
          <input
            type="number"
            required
            min={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
          />
        </div>
        {!lockedProjectId && (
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
  sourceAccountLabel?: string;
  onSuccess?: (msg: string) => void;
}

export function RecordTransactionModal({
  isOpen,
  onClose,
  store,
  lockedProjectId,
  sourceAccountLabel,
  onSuccess,
}: RecordTransactionModalProps) {
  const { refresh } = useAppData();
  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [proofKey, setProofKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTxType("expense");
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount("");
    setTxDate(new Date().toISOString().slice(0, 10));
    setDescription("");
    setProofKey("");
    setErrorMsg("");
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) {
      setErrorMsg("Nominal transaksi wajib lebih dari 0.");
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
      await apiFetch("/api/v1/finance/transactions", {
        method: "POST",
        body: {
          cabinet_id: activeCab?.id,
          project_id: lockedProjectId || null,
          tx_date: txDate,
          type: txType,
          category,
          amount: num,
          description: description.trim(),
          source_account: sourceAccountLabel || "Kas Pusat HIPMI PT Telkom",
          proof_object_key: proofKey,
        },
      });
      await refresh();
      onSuccess?.(
        `Transaksi ${txType === "income" ? "Pemasukan / Setoran" : "Pengeluaran"} (Rp ${num.toLocaleString("id-ID")}) berhasil dicatat.`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mencatat transaksi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const categories = txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <EditorialModal
      isOpen={isOpen}
      onClose={onClose}
      badge="Buku Kas & Bukti Nota"
      title="Catat Transaksi Keuangan"
      subtitle="Unggah foto nota/bukti transfer ke penyimpanan privat (maks. 5 MB → dikompres otomatis ≤ 1 MB)."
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
            <span>{isSubmitting ? "Menyimpan..." : "Simpan Transaksi"}</span>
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
              onChange={(e) => {
                const next = e.target.value as "income" | "expense";
                setTxType(next);
                setCategory(next === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
              }}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            >
              <option value="expense">Pengeluaran</option>
              <option value="income">Pemasukan / Setoran</option>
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
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Kategori</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Nominal (Rp) *</label>
          <input
            type="number"
            required
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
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
          onUploaded={(res) => setProofKey(res.objectKey)}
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
  onUpdated,
}: FundRequestDetailModalProps) {
  const { refresh } = useAppData();
  const [disburseAmount, setDisburseAmount] = useState("");
  const [proofKey, setProofKey] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  if (!request) return null;

  const statusLabel = FUND_STATUS_LABELS[request.status] || request.status;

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
      subtitle={`Unit: ${request.unit_name} • Diajukan: Rp ${request.requested_amount.toLocaleString("id-ID")}`}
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
        {isBendum && ["submitted", "in_review"].includes(request.status) && (
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void handleAction(
                  { action: "review", status: "approved", approved_amount: request.requested_amount },
                  "Pengajuan dana disetujui.",
                )
              }
              className="px-4 py-2 rounded-full bg-emerald-700 text-white font-semibold"
            >
              Setujui RAB
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void handleAction(
                  { action: "review", status: "revision_needed" },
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
                  { action: "review", status: "rejected" },
                  "Pengajuan dana ditolak.",
                )
              }
              className="px-4 py-2 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold"
            >
              Tolak
            </button>
          </div>
        )}

        {isBendum && ["approved", "partially_disbursed"].includes(request.status) && (
          <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-3">
            <strong className="text-wine-950 block">Cairkan Termin Dana (Wajib Bukti Transfer)</strong>
            <input
              type="number"
              value={disburseAmount}
              onChange={(e) => setDisburseAmount(e.target.value)}
              placeholder={`Nominal (misal: ${request.requested_amount})`}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            />
            <FileUploadField
              category="finance_disbursement_proof"
              entityId={request.id}
              label="Bukti Transfer Pencairan * (maks. 5 MB → ≤ 1 MB)"
              value={proofKey || undefined}
              isPrivate
              disabled={isBusy}
              onUploaded={(res) => setProofKey(res.objectKey)}
            />
            <button
              type="button"
              disabled={isBusy || !proofKey || !Number(disburseAmount)}
              onClick={() =>
                void handleAction(
                  {
                    action: "disburse_tranche",
                    amount: Number(disburseAmount),
                    proof_object_key: proofKey,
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
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              void handleAction(
                { action: "settle" },
                "Pengajuan dana ditandai tuntas (settled).",
              )
            }
            className="px-5 py-2 rounded-full bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Tandai Tuntas (Settled)</span>
          </button>
        )}
      </div>
    </EditorialModal>
  );
}
