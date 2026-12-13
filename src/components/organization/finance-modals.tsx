"use client";

import { useState, useEffect } from "react";
import { MockStoreData, User, FundRequest } from "@/types/domain";
import { apiFetch } from "@/lib/client/api";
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
  const { refresh, permissions } = useAppData();
  const isBendum = Boolean(permissions?.isBendum);
  const [txType, setTxType] = useState<"income" | "expense">(isBendum ? "expense" : "income");
  const [category, setCategory] = useState(isBendum ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
  const [selectedProjectId, setSelectedProjectId] = useState(lockedProjectId || "");
  const [amount, setAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [proofKey, setProofKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const defaultType = isBendum ? "expense" : "income";
    setTxType(defaultType);
    setCategory(defaultType === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
    setSelectedProjectId(lockedProjectId || "");
    setAmount("");
    setTxDate(new Date().toISOString().slice(0, 10));
    setDescription("");
    setProofKey("");
    setErrorMsg("");
  }, [isOpen, isBendum, lockedProjectId]);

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
          project_id: lockedProjectId || selectedProjectId || null,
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
        {!lockedProjectId && (
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Cakupan Program Kerja {isBendum ? "(Opsional — Kosongkan untuk Kas Pusat)" : "(Wajib untuk Pengeluaran Proker)"}
            </label>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            >
              <option value="">-- Kas Pusat / Setoran Internal Umum --</option>
              {store.projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        )}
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
      subtitle={`Unit: ${request.unit_name} • Diajukan: Rp ${request.requested_amount.toLocaleString("id-ID")}${
        request.approved_amount !== undefined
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
