"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { BrandLoader } from "@/components/ui/brand-loader";
import type {
  MedpartDocumentStatus,
  MedpartGateStatus,
  MedpartRequirementProof,
} from "@/types/domain";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileWarning,
  QrCode,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";

interface TrackedMedpartResult {
  tracking_code: string;
  applicant_name: string;
  organization: string;
  event_instagram?: string;
  event_name: string;
  package_type: "Gratis" | "Berbayar";
  package_name_snapshot: string;
  amount: number;
  requested_publish_date: string;
  proposal_link?: string;
  poster_link?: string;
  event_description?: string;
  requirement_proofs?: MedpartRequirementProof[];
  package_qris_image_url?: string | null;
  package_qris_note?: string | null;
  package_requirement_items?: string[];
  payment_status: MedpartGateStatus;
  payment_reject_reason: string | null;
  requirement_status: MedpartGateStatus;
  requirement_reject_reason: string | null;
  document_status: MedpartDocumentStatus;
  document_revision_reason: string | null;
  status: string;
  reviewer_notes: string | null;
  resubmitted_at: string | null;
  published_at: string | null;
  created_at: string;
}

const GATE_BADGE: Record<string, { label: string; cls: string }> = {
  approved: { label: "ACC / Disetujui", cls: "bg-emerald-50 border-emerald-200 text-emerald-800" },
  rejected: { label: "Ditolak", cls: "bg-rose-50 border-rose-200 text-rose-800" },
  revision_needed: { label: "Perlu Revisi", cls: "bg-amber-50 border-amber-200 text-amber-900" },
  pending: { label: "Menunggu Review", cls: "bg-stone-100 border-stone-200 text-stone-700" },
  not_required: { label: "Tidak Perlu", cls: "bg-stone-50 border-stone-200 text-stone-500" },
};

function CheckMedpartContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";
  const initialEventName = searchParams.get("event_name") || "";
  const initialEmail = searchParams.get("email") || "";

  const [trackingCode, setTrackingCode] = useState(initialCode);
  const [eventNameQuery, setEventNameQuery] = useState(initialEventName);
  const [result, setResult] = useState<TrackedMedpartResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Resubmit states
  const [resubmitBusy, setResubmitBusy] = useState(false);
  const [newPaymentKey, setNewPaymentKey] = useState("");
  const [editedReqProofs, setEditedReqProofs] = useState<Record<string, string>>({});

  // Document revision form state
  const [revApplicantName, setRevApplicantName] = useState("");
  const [revOrganization, setRevOrganization] = useState("");
  const [revInstagram, setRevInstagram] = useState("");
  const [revEventName, setRevEventName] = useState("");
  const [revEventDate, setRevEventDate] = useState("");
  const [revProposalLink, setRevProposalLink] = useState("");
  const [revPosterLink, setRevPosterLink] = useState("");
  const [revDescription, setRevDescription] = useState("");
  const [revPhoneOptional, setRevPhoneOptional] = useState("");
  const [revEmailOptional, setRevEmailOptional] = useState("");

  const syncResubmitState = useCallback((sub: TrackedMedpartResult) => {
    setNewPaymentKey("");
    const reqMap: Record<string, string> = {};
    const reqLabels =
      sub.requirement_proofs && sub.requirement_proofs.length > 0
        ? sub.requirement_proofs.map((r) => r.requirement_label)
        : sub.package_requirement_items ?? [];
    for (const label of reqLabels) {
      const existing = sub.requirement_proofs?.find((r) => r.requirement_label === label);
      reqMap[label] = existing?.proof_url ?? "";
    }
    setEditedReqProofs(reqMap);

    setRevApplicantName(sub.applicant_name || "");
    setRevOrganization(sub.organization || "");
    setRevInstagram(sub.event_instagram || "");
    setRevEventName(sub.event_name || "");
    setRevEventDate(sub.requested_publish_date || "");
    setRevProposalLink(sub.proposal_link || "");
    setRevPosterLink(sub.poster_link || "");
    setRevDescription(sub.event_description || "");
    setRevPhoneOptional("");
    setRevEmailOptional("");
  }, []);

  const performTrack = useCallback(
    async (code: string, evtName: string, fallbackEmail?: string) => {
      const cleanCode = code.trim();
      const cleanEvent = evtName.trim();
      if (!cleanCode || (!cleanEvent && !fallbackEmail)) return;

      setIsLoading(true);
      setErrorMsg(null);
      setHasSearched(true);

      try {
        const qs = new URLSearchParams({ code: cleanCode });
        if (cleanEvent) qs.set("event_name", cleanEvent);
        else if (fallbackEmail) qs.set("email", fallbackEmail);

        const res = await apiFetch<{ submission: TrackedMedpartResult }>(
          `/api/v1/medpart/track?${qs.toString()}`,
        );
        setResult(res.submission);
        setTrackingCode(res.submission.tracking_code);
        setEventNameQuery(res.submission.event_name);
        syncResubmitState(res.submission);
      } catch (err) {
        setResult(null);
        setErrorMsg(
          err instanceof ClientApiError
            ? err.message
            : "Gagal memeriksa status pengajuan media partner.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [syncResubmitState],
  );

  useEffect(() => {
    if (initialCode && (initialEventName || initialEmail)) {
      void performTrack(initialCode, initialEventName, initialEmail);
    }
  }, [initialCode, initialEmail, initialEventName, performTrack]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionNotice(null);
    void performTrack(trackingCode, eventNameQuery);
  };

  const reqLabelsList = useMemo(() => {
    if (!result) return [];
    const fromSaved = (result.requirement_proofs ?? []).map((r) => r.requirement_label);
    const fromPkg = result.package_requirement_items ?? [];
    return Array.from(new Set([...fromSaved, ...fromPkg])).filter(Boolean);
  }, [result]);

  const handleResubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result || !newPaymentKey) {
      setErrorMsg("Unggah bukti pembayaran terbaru terlebih dahulu.");
      return;
    }
    setResubmitBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/v1/medpart/resubmit", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          tracking_code: result.tracking_code,
          current_event_name: result.event_name,
          resubmit_type: "payment",
          payment_proof_key: newPaymentKey,
        },
      });
      setActionNotice("Bukti pembayaran baru berhasil dikirim ulang! Status kembali menunggu verifikasi Medkom.");
      await performTrack(result.tracking_code, result.event_name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim ulang bukti pembayaran.");
    } finally {
      setResubmitBusy(false);
    }
  };

  const handleResubmitRequirements = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    const proofs = reqLabelsList.map((label) => ({
      requirement_label: label,
      proof_url: (editedReqProofs[label] || "").trim(),
    }));
    if (proofs.some((p) => !p.proof_url)) {
      setErrorMsg("Mohon lengkapi link bukti untuk semua persyaratan.");
      return;
    }
    setResubmitBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/v1/medpart/resubmit", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          tracking_code: result.tracking_code,
          current_event_name: result.event_name,
          resubmit_type: "requirement",
          requirement_proofs: proofs,
        },
      });
      setActionNotice("Perbaikan link bukti persyaratan berhasil dikirim ulang! Menunggu review Medkom.");
      await performTrack(result.tracking_code, result.event_name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim ulang bukti persyaratan.");
    } finally {
      setResubmitBusy(false);
    }
  };

  const handleResubmitDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    if (!revApplicantName.trim() || !revOrganization.trim() || !revEventName.trim() || !revEventDate) {
      setErrorMsg("Nama PJ, instansi, nama event, dan tanggal event wajib diisi.");
      return;
    }
    setResubmitBusy(true);
    setErrorMsg(null);
    try {
      const nextEventName = revEventName.trim();
      await apiFetch("/api/v1/medpart/resubmit", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          tracking_code: result.tracking_code,
          current_event_name: result.event_name,
          resubmit_type: "document",
          applicant_name: revApplicantName.trim(),
          organization: revOrganization.trim(),
          event_instagram: revInstagram.trim(),
          event_name: nextEventName,
          requested_publish_date: revEventDate,
          proposal_link: revProposalLink.trim(),
          poster_link: revPosterLink.trim(),
          event_description: revDescription.trim(),
          ...(revPhoneOptional.trim() ? { contact_phone: revPhoneOptional.trim() } : {}),
          ...(revEmailOptional.trim() ? { contact_email: revEmailOptional.trim() } : {}),
        },
      });
      setActionNotice(
        nextEventName !== result.event_name
          ? `Revisi diajukan kembali! Gunakan Nama Event terbaru "${nextEventName}" bersama ID ${result.tracking_code} untuk pelacakan berikutnya.`
          : "Revisi formulir & dokumen berhasil diajukan kembali untuk ditinjau tim Medkom.",
      );
      await performTrack(result.tracking_code, nextEventName);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengajukan kembali revisi dokumen.");
    } finally {
      setResubmitBusy(false);
    }
  };

  const isPaid = result?.package_type === "Berbayar";
  const gate1Status = result
    ? isPaid
      ? result.payment_status
      : result.requirement_status
    : "pending";
  const gate1Reason = result
    ? isPaid
      ? result.payment_reject_reason
      : result.requirement_reject_reason
    : null;
  const gate1Badge = GATE_BADGE[gate1Status] ?? GATE_BADGE.pending;
  const docBadge = GATE_BADGE[result?.document_status ?? "pending"] ?? GATE_BADGE.pending;
  const pubDone = result?.status === "published";
  const pubReady = result?.status === "approved";

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pb-16">
        <div className="pt-2">
          <Link
            href="/aktivitas/media-partner"
            className="min-h-[44px] text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Layanan Media Partner
          </Link>
        </div>

        <div className="space-y-2 text-center max-w-xl mx-auto">
          <span className="text-[11px] sm:text-xs uppercase font-ui font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
            Pelacakan &amp; Tindak Lanjut Pengajuan
          </span>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950">
            Cek Status Media Partner
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark font-ui">
            Masukkan <strong>ID Pengajuan</strong> dan <strong>Nama Event</strong> yang diajukan untuk memantau proses ACC, membaca catatan penolakan/revisi, serta mengirim perbaikan.
          </p>
        </div>

        {/* Search Card */}
        <form
          onSubmit={handleFormSubmit}
          className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-sm space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="cek-mp-code" className="font-semibold text-wine-950 block">
                ID Pengajuan (Kode Tracking) *
              </label>
              <input
                id="cek-mp-code"
                type="text"
                required
                placeholder="Contoh: MP-A1B2C3D4"
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white font-ui tabular-nums text-base sm:text-sm font-bold text-wine-950 uppercase placeholder:text-neutral-muted/90"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cek-mp-event" className="font-semibold text-wine-950 block">
                Nama Event yang Diajukan *
              </label>
              <input
                id="cek-mp-event"
                type="text"
                required
                placeholder="Contoh: Telkom Tech Summit 2026"
                value={eventNameQuery}
                onChange={(e) => setEventNameQuery(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[44px] py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            <Search className="w-4 h-4" />
            <span>{isLoading ? "Memeriksa Status..." : "Cek Status Pengajuan"}</span>
          </button>
        </form>

        {actionNotice && (
          <div role="status" className="p-4 rounded-xl bg-status-success-surface border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="p-4 rounded-xl bg-status-error-surface border border-status-error/25 text-status-error text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-status-error shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Result */}
        {hasSearched && result && (
          <div className="space-y-6">
            {/* Summary + 3-Gate Cards */}
            <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-sm space-y-5 sm:space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-border pb-4">
                <div>
                  <span className="text-[11px] font-ui tabular-nums font-bold text-brand-burgundy block">
                    {result.tracking_code} • {result.package_type} ({result.package_name_snapshot})
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950 mt-0.5">
                    {result.event_name}
                  </h2>
                  <p className="text-xs text-neutral-dark mt-0.5">
                    PJ: <strong className="text-wine-950">{result.applicant_name}</strong> ({result.organization}) • Tanggal Event:{" "}
                    <strong className="font-ui tabular-nums text-wine-950">{result.requested_publish_date}</strong>
                  </p>
                </div>

                <span
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
                    pubDone
                      ? "bg-status-success-surface border-emerald-200 text-emerald-800"
                      : pubReady
                        ? "bg-status-info-surface border-sky-200 text-sky-800"
                        : gate1Status === "rejected" || result.document_status === "rejected"
                          ? "bg-status-error-surface border-status-error/25 text-status-error"
                          : result.document_status === "revision_needed"
                            ? "bg-status-warning-surface border-amber-200 text-amber-900"
                            : "bg-stone-100 border-stone-200 text-stone-700"
                  }`}
                >
                  {pubDone
                    ? "Selesai Tayang (Done)"
                    : pubReady
                      ? "ACC • Masuk Antrian Publikasi"
                      : gate1Status === "rejected"
                        ? isPaid
                          ? "Pembayaran Ditolak"
                          : "Persyaratan Ditolak"
                        : result.document_status === "revision_needed"
                          ? "Dokumen Perlu Revisi"
                          : "Sedang Diproses / Review"}
                </span>
              </div>

              {/* 3-Gate Stepper */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-2">
                  <span className="text-[11px] font-ui uppercase text-neutral-dark font-bold block">
                    Tahap 1 • {isPaid ? "Pembayaran QRIS" : "Persyaratan Paket"}
                  </span>
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${gate1Badge.cls}`}>
                    {gate1Badge.label}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-2">
                  <span className="text-[11px] font-ui uppercase text-neutral-dark font-bold block">
                    Tahap 2 • Dokumen &amp; Materi
                  </span>
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${docBadge.cls}`}>
                    {docBadge.label}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-2">
                  <span className="text-[11px] font-ui uppercase text-neutral-dark font-bold block">
                    Tahap 3 • Antrian Publikasi
                  </span>
                  {pubDone ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-status-success-surface border border-emerald-200 text-emerald-800">
                      <CheckCircle2 className="w-3 h-3" /> Sudah Dikerjakan
                    </span>
                  ) : pubReady ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-status-info-surface border border-sky-200 text-sky-800">
                      <Clock className="w-3 h-3" /> Terjadwal Antrian
                    </span>
                  ) : (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 border border-stone-200 text-stone-700">
                      Menunggu ACC Tahap 1 &amp; 2
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* GATE 1A REJECTED: RE-UPLOAD PAYMENT PROOF */}
            {isPaid && result.payment_status === "rejected" && (
              <form
                onSubmit={handleResubmitPayment}
                className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-white border border-rose-300 shadow-sm space-y-5"
              >
                <div className="p-4 rounded-xl bg-status-error-surface border border-status-error/25 space-y-1">
                  <div className="flex items-center gap-2 text-status-error font-bold text-xs uppercase tracking-wider">
                    <FileWarning className="w-4 h-4" /> Pembayaran Ditolak oleh Pengelola
                  </div>
                  <p className="text-xs sm:text-sm text-rose-950 font-medium">
                    Alasan: {gate1Reason || "Bukti pembayaran belum sesuai."}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border text-center space-y-2">
                    <span className="text-[11px] font-ui tabular-nums uppercase text-neutral-dark flex items-center justify-center gap-1">
                      <QrCode className="w-3.5 h-3.5 text-brand-burgundy" />
                      Nominal: Rp {Number(result.amount).toLocaleString("id-ID")}
                    </span>
                    {result.package_qris_image_url && (
                      <img
                        src={result.package_qris_image_url}
                        alt="QRIS Paket"
                        className="w-44 h-44 object-contain mx-auto rounded-lg border border-gold-300 bg-surface-white p-2"
                      />
                    )}
                    {result.package_qris_note && (
                      <p className="text-[11px] text-wine-900">{result.package_qris_note}</p>
                    )}
                  </div>

                  <div className="space-y-4">
                    <FileUploadField
                      category="medpart_submission"
                      entityId={`repay-${result.tracking_code}`}
                      label="Upload Ulang Bukti Pembayaran (Maks 5 MB → dikompres ≤ 1 MB) *"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      required
                      onUploaded={(res) => setNewPaymentKey(res.objectKey)}
                    />
                    <button
                      type="submit"
                      disabled={resubmitBusy || !newPaymentKey}
                      className="w-full min-h-[44px] py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{resubmitBusy ? "Mengirim..." : "Submit Ulang Pembayaran"}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* GATE 1B REJECTED: EDIT & RESUBMIT REQUIREMENT PROOFS */}
            {!isPaid && result.requirement_status === "rejected" && (
              <form
                onSubmit={handleResubmitRequirements}
                className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-white border border-rose-300 shadow-sm space-y-5"
              >
                <div className="p-4 rounded-xl bg-status-error-surface border border-status-error/25 space-y-1">
                  <div className="flex items-center gap-2 text-status-error font-bold text-xs uppercase tracking-wider">
                    <FileWarning className="w-4 h-4" /> Persyaratan Paket Gratis Ditolak
                  </div>
                  <p className="text-xs sm:text-sm text-rose-950 font-medium">
                    Alasan: {gate1Reason || "Link bukti persyaratan belum lengkap/sesuai."}
                  </p>
                </div>

                <div className="space-y-3">
                  {reqLabelsList.map((label, idx) => (
                    <div
                      key={`${label}-${idx}`}
                      className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-1.5"
                    >
                      <label htmlFor={`cek-mp-req-${idx}`} className="text-xs font-bold text-wine-950 block">
                        {idx + 1}. Link Bukti: {label} *
                      </label>
                      <input
                        id={`cek-mp-req-${idx}`}
                        type="text"
                        required
                        value={editedReqProofs[label] || ""}
                        onChange={(e) =>
                          setEditedReqProofs((prev) => ({ ...prev, [label]: e.target.value }))
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={resubmitBusy}
                    className="min-h-[44px] px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{resubmitBusy ? "Mengirim..." : "Submit Ulang Persyaratan"}</span>
                  </button>
                </div>
              </form>
            )}

            {/* GATE 2 REVISION_NEEDED: EDIT FULL FORM & RESUBMIT */}
            {result.document_status === "revision_needed" && (
              <form
                onSubmit={handleResubmitDocument}
                className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-white border border-amber-300 shadow-sm space-y-5"
              >
                <div className="p-4 rounded-xl bg-status-warning-surface border border-amber-200 space-y-1">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                    <FileWarning className="w-4 h-4" /> Dokumen / Formulir Perlu Revisi
                  </div>
                  <p className="text-xs sm:text-sm text-amber-950 font-medium">
                    Catatan Revisi Pengelola: {result.document_revision_reason || result.reviewer_notes || "Periksa kembali materi atau informasi event Anda."}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <label htmlFor="rev-applicant" className="font-semibold text-wine-950 block">Nama Lengkap PJ *</label>
                    <input
                      id="rev-applicant"
                      type="text"
                      required
                      value={revApplicantName}
                      onChange={(e) => setRevApplicantName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rev-org" className="font-semibold text-wine-950 block">Asal Instansi / Organisasi *</label>
                    <input
                      id="rev-org"
                      type="text"
                      required
                      value={revOrganization}
                      onChange={(e) => setRevOrganization(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rev-ig" className="font-semibold text-wine-950 block">Instagram Kegiatan</label>
                    <input
                      id="rev-ig"
                      type="text"
                      value={revInstagram}
                      onChange={(e) => setRevInstagram(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rev-event-name" className="font-semibold text-wine-950 block">Nama Kegiatan (Event) *</label>
                    <input
                      id="rev-event-name"
                      type="text"
                      required
                      value={revEventName}
                      onChange={(e) => setRevEventName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rev-date" className="font-semibold text-wine-950 block">Tanggal Pelaksanaan Event *</label>
                    <input
                      id="rev-date"
                      type="date"
                      required
                      value={revEventDate}
                      onChange={(e) => setRevEventDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white font-ui tabular-nums text-base sm:text-sm text-wine-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rev-proposal" className="font-semibold text-wine-950 block">Link Proposal / TOR</label>
                    <input
                      id="rev-proposal"
                      type="url"
                      value={revProposalLink}
                      onChange={(e) => setRevProposalLink(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <label htmlFor="rev-poster" className="font-semibold text-wine-950 block">Link Poster Kegiatan</label>
                    <input
                      id="rev-poster"
                      type="url"
                      value={revPosterLink}
                      onChange={(e) => setRevPosterLink(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <label htmlFor="rev-desc" className="font-semibold text-wine-950 block">Deskripsi Kegiatan</label>
                    <textarea
                      id="rev-desc"
                      rows={3}
                      value={revDescription}
                      onChange={(e) => setRevDescription(e.target.value)}
                      className="w-full min-h-[88px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 resize-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rev-email" className="font-semibold text-wine-950 block">
                      Ubah Email PJ (Opsional — kosongkan jika tetap)
                    </label>
                    <input
                      id="rev-email"
                      type="email"
                      placeholder="Kosongkan jika email tidak berubah"
                      value={revEmailOptional}
                      onChange={(e) => setRevEmailOptional(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rev-phone" className="font-semibold text-wine-950 block">
                      Ubah No. HP/WA (Opsional — kosongkan jika tetap)
                    </label>
                    <input
                      id="rev-phone"
                      type="tel"
                      placeholder="Kosongkan jika nomor WA tidak berubah"
                      value={revPhoneOptional}
                      onChange={(e) => setRevPhoneOptional(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white font-ui tabular-nums text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={resubmitBusy}
                    className="min-h-[44px] px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{resubmitBusy ? "Mengirim Revisi..." : "Ajukan Kembali"}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Read-only details snapshot if not currently in revision form */}
            {result.document_status !== "revision_needed" && (
              <div className="p-5 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-3 text-xs">
                <span className="text-[11px] font-ui uppercase tracking-wider font-bold text-wine-900 block">
                  Ringkasan Materi Terdaftar
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-surface-warm-white border border-neutral-border">
                    <span className="text-neutral-dark block">Instagram Kegiatan</span>
                    <strong className="text-wine-950">{result.event_instagram || "-"}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-warm-white border border-neutral-border">
                    <span className="text-neutral-dark block">Jadwal Pelaksanaan</span>
                    <strong className="text-wine-950 font-ui tabular-nums inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
                      {result.requested_publish_date}
                    </strong>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {result.proposal_link && (
                    <a
                      href={result.proposal_link}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-surface-white border border-neutral-border text-brand-burgundy font-semibold inline-flex items-center gap-1.5 hover:bg-gold-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Link Proposal / TOR
                    </a>
                  )}
                  {result.poster_link && (
                    <a
                      href={result.poster_link}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-surface-white border border-neutral-border text-brand-burgundy font-semibold inline-flex items-center gap-1.5 hover:bg-gold-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Link Poster Kegiatan
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </PublicShell>
  );
}

export default function CheckMediaPartnerStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface-warm-white">
          <BrandLoader message="Memuat Pelacak Status Media Partner..." />
        </div>
      }
    >
      <CheckMedpartContent />
    </Suspense>
  );
}
