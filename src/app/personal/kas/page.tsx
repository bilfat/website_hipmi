"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  DUES_ROLE_ORDER,
  getDuesRoleLabel,
} from "@/lib/dues-roles";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { ModalPortal } from "@/components/ui/modal-portal";
import type {
  CabinetDuesConfig,
  CabinetDuesPayment,
  CabinetDuesTerm,
  DuesRoleKey,
  PersonalDuesSummary,
} from "@/types/domain";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Info,
  QrCode,
  Upload,
  Wallet,
  X,
} from "lucide-react";

interface PersonalDuesResponse {
  eligible: boolean;
  role: DuesRoleKey | null;
  position_title: string | null;
  config: CabinetDuesConfig | null;
  terms: CabinetDuesTerm[];
  own_payments: CabinetDuesPayment[];
  summary: PersonalDuesSummary | null;
}

function formatRp(val: number): string {
  return `Rp ${Number(val || 0).toLocaleString("id-ID")}`;
}

function formatDueWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timePart = d.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${datePart} • ${timePart} WIB`;
}

export default function PersonalDuesPage() {
  const { currentUser, patchPayload } = useAppData();

  const [duesData, setDuesData] = useState<PersonalDuesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);

  // Per-term pending upload buffer before user submits
  const [draftProofs, setDraftProofs] = useState<
    Record<string, { objectKey: string; fileName: string }>
  >({});
  const [submittingTermId, setSubmittingTermId] = useState<string | null>(null);

  // Private proof preview modal
  const [proofLoadingId, setProofLoadingId] = useState<string | null>(null);
  const [proofModal, setProofModal] = useState<{ title: string; url: string } | null>(
    null,
  );

  const loadPersonalDues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<PersonalDuesResponse>("/api/v1/finance/dues?mode=personal");
      setDuesData(res);
      patchPayload((prev) => ({
        ...prev,
        duesSummary: res.summary ?? prev.duesSummary,
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat informasi uang kas pengurus.",
      );
    } finally {
      setLoading(false);
    }
  }, [patchPayload]);

  useEffect(() => {
    void loadPersonalDues();
  }, [loadPersonalDues]);

  useEffect(() => {
    if (!rateModalOpen && !qrisZoomOpen && !proofModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRateModalOpen(false);
        setQrisZoomOpen(false);
        setProofModal(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rateModalOpen, qrisZoomOpen, proofModal]);

  const paymentByTermId = useMemo(() => {
    const map = new Map<string, CabinetDuesPayment>();
    for (const p of duesData?.own_payments ?? []) {
      map.set(p.term_id, p);
    }
    return map;
  }, [duesData?.own_payments]);

  const handleSubmitProof = async (term: CabinetDuesTerm) => {
    const draft = draftProofs[term.id];
    if (!draft?.objectKey) {
      setErrorMsg(`Unggah file bukti transfer untuk ${term.title} terlebih dahulu.`);
      return;
    }
    setSubmittingTermId(term.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{
        payment: CabinetDuesPayment;
        summary: PersonalDuesSummary | null;
      }>("/api/v1/finance/dues/payments", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          term_id: term.id,
          proof_object_key: draft.objectKey,
          proof_file_name: draft.fileName,
        },
      });
      setDraftProofs((prev) => {
        const next = { ...prev };
        delete next[term.id];
        return next;
      });
      setDuesData((prev) => {
        if (!prev) return prev;
        const others = prev.own_payments.filter((p) => p.term_id !== term.id);
        return {
          ...prev,
          own_payments: [...others, res.payment],
          summary: res.summary ?? prev.summary,
        };
      });
      patchPayload((prev) => ({
        ...prev,
        duesSummary: res.summary ?? prev.duesSummary,
      }));
      setSuccessMsg(
        `Bukti pembayaran ${term.title} berhasil dikirim dan menunggu review Bendum.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengirim bukti pembayaran kas.",
      );
    } finally {
      setSubmittingTermId(null);
    }
  };

  const handlePreviewOwnProof = async (payment: CabinetDuesPayment, termTitle: string) => {
    if (!payment.proof_object_key) return;
    setProofLoadingId(payment.id);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(payment.proof_object_key)}`,
      );
      setProofModal({
        title: `Bukti Transfer ${termTitle}`,
        url: res.downloadUrl,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat preview bukti transfer.",
      );
    } finally {
      setProofLoadingId(null);
    }
  };

  if (loading && !duesData) {
    return (
      <div className="p-8 rounded-2xl bg-white border border-[#E9E1DC] text-xs text-[#5E524E]">
        Memuat rincian uang kas pengurus...
      </div>
    );
  }

  if (!duesData?.eligible || !duesData.role) {
    return (
      <div className="max-w-3xl space-y-4">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
          Uang Kas Pengurus
        </h1>
        <div className="p-6 rounded-2xl bg-white border border-[#E9E1DC] text-xs text-[#5E524E] space-y-2">
          <strong className="text-sm text-wine-950 block">
            Tidak Ada Tagihan Kas Struktural
          </strong>
          <p>
            Menu Uang Kas Pengurus hanya berlaku untuk pengurus kabinet aktif pada salah satu dari 8 jabatan struktural (Ketum, Waketum, Sekjen, Sekum/Wasekum, Bendum/Wabendum, Kabid, Kakom, atau Staff).
          </p>
        </div>
      </div>
    );
  }

  const role = duesData.role;
  const summary = duesData.summary;
  const paidTotal = summary?.paid_total ?? 0;
  const annualTarget = summary?.annual_target ?? 0;
  const remaining = Math.max(0, annualTarget - paidTotal);
  const progressPct =
    annualTarget > 0 ? Math.min(100, Math.round((paidTotal / annualTarget) * 100)) : 0;
  const config = duesData.config;
  const terms = duesData.terms || [];

  return (
    <div className="space-y-4 sm:space-y-6 pb-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#EDE4DF]">
        <div className="space-y-1">
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            Uang Kas Pengurus
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E524E]">
            <span className="px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 text-brand-burgundy font-semibold">
              {duesData.position_title || getDuesRoleLabel(role)}
            </span>
            <span>
              Pantau nominal per termin, tenggat waktu, QRIS resmi Bendum, dan kirim bukti pembayaran.
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRateModalOpen(true)}
          className="min-h-[38px] px-4 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Info className="w-3.5 h-3.5 text-brand-burgundy" />
          <span>Informasi Tarif Tahunan / Role</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Top Grid: Summary Progress + QRIS "Bayar Disini" */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4 items-stretch">
        {/* Progress Summary */}
        <section className="lg:col-span-2 p-4 sm:p-5 rounded-xl bg-[#26090E] text-white flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#E8B577] flex items-center gap-1.5">
                <Wallet className="w-4 h-4" />
                <span>Total Terbayar / Kewajiban Kas 1 Tahun</span>
              </span>
              <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
                <strong className="font-serif text-xl sm:text-2xl font-bold text-white tabular-nums">
                  {formatRp(paidTotal)}
                </strong>
                <span className="text-xs sm:text-sm font-mono text-[#E8B577] tabular-nums">
                  / {formatRp(annualTarget)}
                </span>
              </div>
              <p className="text-xs text-white/80">
                {remaining === 0 && annualTarget > 0
                  ? "Seluruh kewajiban uang kas tahunan Anda sudah lunas."
                  : `Sisa kewajiban tahunan: ${formatRp(remaining)} (${summary?.approved_terms_count ?? 0}/${summary?.total_terms_count ?? terms.length} termin di-ACC Bendum)`}
              </p>
            </div>

            <div className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-right shrink-0 self-start">
              <span className="text-[11px] text-[#E8B577] block">Capaian</span>
              <strong className="font-mono text-lg sm:text-xl font-bold tabular-nums">
                {progressPct}%
              </strong>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#E8B577] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/80">
              <span>Jabatan Tagihan: {getDuesRoleLabel(role)}</span>
              {summary?.next_due_at && (
                <span className="font-mono text-[#E8B577]">
                  Tenggat terdekat ({summary.next_due_title}):{" "}
                  {formatDueWib(summary.next_due_at)}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* QRIS "Bayar Disini" */}
        <section className="p-4 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-brand-burgundy" />
              <span>Bayar Disini</span>
            </h2>
            {config?.qris_image_url && (
              <button
                type="button"
                onClick={() => setQrisZoomOpen(true)}
                className="text-xs font-semibold text-brand-burgundy hover:underline cursor-pointer"
              >
                Perbesar QRIS
              </button>
            )}
          </div>

          {config?.qris_image_url ? (
            <button
              type="button"
              onClick={() => setQrisZoomOpen(true)}
              className="mx-auto p-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 transition-colors cursor-pointer"
              title="Klik untuk memperbesar QRIS Bendum"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={config.qris_image_url}
                alt="QRIS Kas Bendum"
                className="w-40 h-40 object-contain rounded-lg"
              />
            </button>
          ) : (
            <div className="py-6 px-4 rounded-xl bg-[#FCF8F6] border border-dashed border-[#D6C7BF] text-center space-y-1">
              <QrCode className="w-7 h-7 text-[#5E524E] mx-auto opacity-60" />
              <p className="text-xs text-[#5E524E]">
                QRIS belum diunggah oleh Bendum. Silakan gunakan catatan pembayaran di bawah atau hubungi Bendum.
              </p>
            </div>
          )}

          {config?.payment_note ? (
            <div className="p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 whitespace-pre-line">
              <strong className="block text-[11px] font-semibold text-brand-burgundy mb-0.5">
                Catatan / Rekening Tujuan:
              </strong>
              {config.payment_note}
            </div>
          ) : (
            <p className="text-[11px] text-[#5E524E] text-center">
              Scan QRIS di atas sesuai nominal termin Anda, lalu unggah bukti bayar pada kartu termin di bawah.
            </p>
          )}
        </section>
      </div>

      {/* Termin List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-bold text-wine-950">
            Jadwal &amp; Pembayaran per Termin
          </h2>
          <span className="text-xs font-mono text-[#5E524E]">
            {terms.length} Termin Aktif
          </span>
        </div>

        {terms.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-[#E9E1DC] text-center text-xs text-[#5E524E]">
            Bendahara Umum belum menambahkan jadwal termin kas pengurus untuk kabinet ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {terms.map((term) => {
              const expectedAmount = Number(term.role_amounts[role] || 0);
              const payment = paymentByTermId.get(term.id) ?? null;
              const isPastDeadline = Date.now() > new Date(term.due_at).getTime();
              const isLate =
                payment?.is_late || (payment?.status !== "approved" && isPastDeadline);
              const canUpload =
                expectedAmount > 0 &&
                payment?.status !== "approved" &&
                payment?.status !== "pending_review";
              const draft = draftProofs[term.id];

              return (
                <article
                  key={term.id}
                  className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    {/* Card Header */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-base sm:text-lg font-bold text-wine-950">
                          {term.title}
                        </h3>
                        <p className="text-xs text-[#5E524E] inline-flex items-center gap-1.5 mt-0.5">
                          <Clock className="w-3.5 h-3.5 text-brand-burgundy" />
                          <span>Batas: {formatDueWib(term.due_at)}</span>
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="text-[11px] text-[#5E524E] block">
                          Nominal Anda
                        </span>
                        <strong className="font-mono text-sm sm:text-base font-bold text-wine-950 tabular-nums">
                          {formatRp(expectedAmount)}
                        </strong>
                      </div>
                    </div>

                    {/* Status Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      {!payment && (
                        <span className="px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-800 text-[11px] font-semibold">
                          Belum Bayar
                        </span>
                      )}
                      {payment?.status === "pending_review" && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                          Menunggu Review Bendum
                        </span>
                      )}
                      {payment?.status === "approved" && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-semibold">
                          Lunas • Di-ACC Bendum
                        </span>
                      )}
                      {payment?.status === "rejected" && (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-900 text-[11px] font-semibold">
                          Ditolak • Upload Kembali
                        </span>
                      )}
                      {isLate && (
                        <span className="px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-orange-900 text-[11px] font-semibold">
                          Melewati Batas Waktu
                        </span>
                      )}
                    </div>

                    {/* Rejection Alert if Rejected */}
                    {payment?.status === "rejected" && payment.rejection_reason && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-0.5">
                        <strong className="block font-semibold">
                          Catatan Penolakan Bendum (Upload Kembali):
                        </strong>
                        <p>{payment.rejection_reason}</p>
                      </div>
                    )}

                    {/* Proof Link for Pending / Approved */}
                    {payment?.proof_object_key && (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs">
                        <span className="text-[#5E524E] truncate">
                          Bukti dikirim:{" "}
                          <strong className="text-wine-950">
                            {payment.proof_file_name || "Bukti transfer"}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => void handlePreviewOwnProof(payment, term.title)}
                          disabled={proofLoadingId === payment.id}
                          className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {proofLoadingId === payment.id ? "Memuat..." : "Lihat Bukti"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Upload Box when Eligible */}
                  {canUpload && currentUser && (
                    <div className="pt-3 border-t border-[#E9E1DC] space-y-3">
                      <FileUploadField
                        category="dues_payment_proof"
                        entityId={currentUser.id}
                        isPrivate={true}
                        preserveSharpness={true}
                        value={draft?.objectKey ?? ""}
                        onUploaded={(res) => {
                          setDraftProofs((prev) => ({
                            ...prev,
                            [term.id]: {
                              objectKey: res.objectKey,
                              fileName: res.fileName,
                            },
                          }));
                        }}
                        onClear={() => {
                          setDraftProofs((prev) => {
                            const next = { ...prev };
                            delete next[term.id];
                            return next;
                          });
                        }}
                        label={
                          payment?.status === "rejected"
                            ? "Unggah Kembali Bukti Transfer"
                            : "Unggah Bukti Transfer"
                        }
                        helperText="JPG/PNG/WEBP atau PDF maksimal 5 MB (gambar otomatis dikompresi ≤ 1 MB)."
                      />

                      <button
                        type="button"
                        onClick={() => void handleSubmitProof(term)}
                        disabled={!draft?.objectKey || submittingTermId === term.id}
                        className="w-full min-h-[42px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {submittingTermId === term.id
                            ? "Mengirim..."
                            : payment?.status === "rejected"
                              ? "Kirim Ulang Bukti Pembayaran"
                              : `Kirim Bukti ${term.title}`}
                        </span>
                      </button>
                    </div>
                  )}

                  {expectedAmount <= 0 && (
                    <p className="text-xs text-[#5E524E] pt-2 border-t border-[#E9E1DC]">
                      Nominal untuk jabatan Anda pada termin ini adalah Rp 0 (tidak ada tagihan).
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal: Annual Tariff Info per Role */}
      {rateModalOpen && (
        <ModalPortal isOpen={rateModalOpen} onClose={() => setRateModalOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dues-rate-modal-title"
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setRateModalOpen(false)}
          >
            <div
              className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-start justify-between gap-3">
              <div>
                <h2
                  id="dues-rate-modal-title"
                  className="font-serif text-lg font-bold text-wine-950"
                >
                  Tarif Kas Tahunan &amp; Rincian Termin per Jabatan
                </h2>
                <p className="text-xs text-[#5E524E]">
                  Standar nominal uang kas pengurus yang ditetapkan Bendahara Umum.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal tarif"
                onClick={() => setRateModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto max-h-[65vh]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[11px] font-mono uppercase tracking-wider text-[#5E524E]">
                  <tr>
                    <th className="py-3 px-4">Jabatan / Role</th>
                    <th className="py-3 px-4 text-right">Target 1 Tahun</th>
                    {terms.map((t) => (
                      <th key={t.id} className="py-3 px-3 text-right whitespace-nowrap">
                        {t.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E1DC]/70">
                  {DUES_ROLE_ORDER.map((r) => {
                    const isMine = r.key === role;
                    return (
                      <tr
                        key={r.key}
                        className={isMine ? "bg-brand-burgundy/5 font-semibold" : ""}
                      >
                        <td className="py-3 px-4 text-wine-950">
                          {r.label}
                          {isMine && (
                            <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-brand-burgundy text-white font-semibold">
                              Role Anda
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-brand-burgundy tabular-nums">
                          {formatRp(config?.annual_amounts[r.key] ?? 0)}
                        </td>
                        {terms.map((t) => (
                          <td
                            key={t.id}
                            className="py-3 px-3 text-right font-mono text-wine-950 tabular-nums"
                          >
                            {formatRp(t.role_amounts[r.key] ?? 0)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: QRIS Zoom */}
      {qrisZoomOpen && config?.qris_image_url && (
        <ModalPortal isOpen={qrisZoomOpen} onClose={() => setQrisZoomOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qris-zoom-title"
            className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setQrisZoomOpen(false)}
          >
            <div
              className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-center justify-between gap-2">
              <h3 id="qris-zoom-title" className="font-serif text-lg font-bold text-wine-950">
                Bayar Disini — QRIS Kas Bendum
              </h3>
              <button
                type="button"
                aria-label="Tutup QRIS"
                onClick={() => setQrisZoomOpen(false)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 bg-[#FCF8F6] flex flex-col items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={config.qris_image_url}
                alt="QRIS Kas Pengurus Bendum"
                className="max-h-[60vh] w-auto rounded-xl border border-[#E9E1DC] object-contain"
              />
              {config.payment_note && (
                <p className="text-xs text-center text-wine-950 whitespace-pre-line">
                  {config.payment_note}
                </p>
              )}
            </div>
          </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Own Proof Preview */}
      {proofModal && (
        <ModalPortal isOpen={Boolean(proofModal)} onClose={() => setProofModal(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="own-proof-title"
            className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setProofModal(null)}
          >
            <div
              className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-center justify-between gap-2">
              <h3 id="own-proof-title" className="font-serif text-base font-bold text-wine-950">
                {proofModal.title}
              </h3>
              <button
                type="button"
                aria-label="Tutup preview bukti"
                onClick={() => setProofModal(null)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#FCF8F6] flex items-center justify-center max-h-[68vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofModal.url}
                alt={proofModal.title}
                className="max-h-[58vh] w-auto rounded-xl border border-[#E9E1DC] object-contain"
              />
            </div>
            <div className="px-5 py-3 bg-white border-t border-[#E9E1DC] flex items-center justify-between text-xs">
              <a
                href={proofModal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka File / Tab Baru</span>
              </a>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="px-4 py-1.5 rounded-full bg-brand-burgundy text-white font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
