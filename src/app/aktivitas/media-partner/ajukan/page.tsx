"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeMedpartSubmissionFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Copy,
  FileCheck,
  QrCode,
  Send,
  UserCheck,
} from "lucide-react";

function SubmitMedpartContent() {
  const searchParams = useSearchParams();
  const initialPackageId = searchParams.get("packageId") || "";
  const initialPackageType = searchParams.get("package") || "";

  const { store, data, patchPayload } = useAppData();
  const activePackages = (store.medpart_packages ?? []).filter((p) => p.active !== false);
  const medpartConfig = (data.cmsSettings?.medpart_config ?? {}) as {
    qris_url?: string;
    bank_info?: string;
  };

  const [selectedPackageId, setSelectedPackageId] = useState(initialPackageId);
  const resolvedPkg =
    activePackages.find((p) => p.id === selectedPackageId) ||
    activePackages.find((p) =>
      initialPackageType ? p.type.toLowerCase() === initialPackageType.toLowerCase() : false,
    ) ||
    activePackages[0];

  const isPaidPkg = Boolean(
    resolvedPkg && (resolvedPkg.price > 0 || resolvedPkg.type === "Berbayar"),
  );
  const requirementItems = useMemo(() => {
    if (!resolvedPkg || isPaidPkg) return [];
    if (resolvedPkg.requirement_items && resolvedPkg.requirement_items.length > 0) {
      return resolvedPkg.requirement_items;
    }
    if (resolvedPkg.requirements) {
      return resolvedPkg.requirements
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [];
  }, [isPaidPkg, resolvedPkg]);

  const [step, setStep] = useState<1 | 2 | 3>(initialPackageId ? 2 : 1);
  const [uploadScopeId] = useState(() => `mp-${Date.now()}`);

  // Section 1: Data Penanggung Jawab
  const [applicantName, setApplicantName] = useState("");
  const [organization, setOrganization] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [eventInstagram, setEventInstagram] = useState("");

  // Section 2: Data Kegiatan
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [proposalLink, setProposalLink] = useState("");
  const [posterLink, setPosterLink] = useState("");
  const [eventDescription, setEventDescription] = useState("");

  // Step 3: Pembayaran / Persyaratan
  const [paymentProofKey, setPaymentProofKey] = useState("");
  const [proofUrlsByLabel, setProofUrlsByLabel] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    trackingCode: string;
    eventName: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const packageQrisUrl = resolvedPkg?.qris_image_url || medpartConfig.qris_url || "";

  const handleContinueFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!resolvedPkg?.id) {
      setErrorMsg("Silakan pilih paket media partner terlebih dahulu.");
      return;
    }
    if (
      !applicantName.trim() ||
      !organization.trim() ||
      !phone.trim() ||
      !email.trim() ||
      !eventInstagram.trim()
    ) {
      setErrorMsg("Mohon lengkapi seluruh data Penanggung Jawab.");
      return;
    }
    if (
      !eventName.trim() ||
      !eventDate.trim() ||
      !proposalLink.trim() ||
      !posterLink.trim() ||
      !eventDescription.trim()
    ) {
      setErrorMsg("Mohon lengkapi seluruh data Detail Kegiatan.");
      return;
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!resolvedPkg?.id) {
      setErrorMsg("Paket media partner belum dipilih.");
      return;
    }

    if (isPaidPkg && !paymentProofKey) {
      setErrorMsg("Mohon unggah bukti pembayaran QRIS terlebih dahulu.");
      return;
    }

    const reqProofs = !isPaidPkg
      ? requirementItems.map((label) => ({
          requirement_label: label,
          proof_url: (proofUrlsByLabel[label] || "").trim(),
        }))
      : [];

    if (!isPaidPkg && reqProofs.some((item) => !item.proof_url)) {
      setErrorMsg("Mohon isi link bukti untuk seluruh poin persyaratan paket gratis.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        submission: Record<string, unknown> & { tracking_code: string; event_name?: string };
      }>("/api/v1/medpart/submissions", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          package_id: resolvedPkg.id,
          applicant_name: applicantName.trim(),
          organization: organization.trim(),
          contact_phone: phone.trim(),
          contact_email: email.trim(),
          event_instagram: eventInstagram.trim(),
          event_name: eventName.trim(),
          requested_publish_date: eventDate,
          proposal_link: proposalLink.trim(),
          poster_link: posterLink.trim(),
          event_description: eventDescription.trim(),
          payment_proof_key: isPaidPkg ? paymentProofKey : null,
          requirement_proofs: isPaidPkg ? [] : reqProofs,
        },
      });

      patchPayload((prev) => ({
        ...prev,
        medpartSubmissions: upsertEntityInSlice(
          prev.medpartSubmissions,
          normalizeMedpartSubmissionFromApi(res.submission),
          "prepend",
        ),
      }));

      setSubmittedResult({
        trackingCode: res.submission.tracking_code,
        eventName: eventName.trim(),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal mengirim pengajuan media partner.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyId = () => {
    if (!submittedResult) return;
    navigator.clipboard.writeText(submittedResult.trackingCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pb-16">
        {/* Back Link */}
        <div className="pt-2">
          <Link
            href="/aktivitas/media-partner"
            className="min-h-[44px] text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Layanan Media Partner
          </Link>
        </div>

        {/* Header & Stepper */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-50 border border-gold-300 text-[11px] font-ui font-bold uppercase text-brand-burgundy">
              <span>Formulir Pengajuan Media Partner</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
              Ajukan Publikasi Kegiatan
            </h1>
            <p className="text-xs sm:text-sm text-neutral-dark font-ui">
              Lengkapi formulir di bawah dalam 3 langkah ringkas. Setelah dikirim, Anda langsung memperoleh ID Pengajuan untuk pelacakan status dan revisi.
            </p>
          </div>

          {!submittedResult && (
            <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
              {[
                { num: 1, title: "Pilih Paket" },
                { num: 2, title: "Data & Kegiatan" },
                { num: 3, title: isPaidPkg ? "Pembayaran QRIS" : "Bukti Persyaratan" },
              ].map((s) => {
                const isCurrent = step === s.num;
                const isDone = step > s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    disabled={s.num > step}
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => {
                      if (s.num < step) setStep(s.num as 1 | 2 | 3);
                    }}
                    className={`min-h-[44px] p-2.5 sm:p-3 rounded-xl text-left transition-all ${
                      isCurrent
                        ? "bg-brand-burgundy text-white border border-brand-burgundy shadow-sm"
                        : isDone
                          ? "bg-status-success-surface text-emerald-900 border border-emerald-200 cursor-pointer hover:bg-emerald-100/70"
                          : "bg-surface-card text-neutral-dark border border-neutral-border opacity-75"
                    }`}
                  >
                    <span className="text-[11px] font-ui tabular-nums uppercase tracking-wide font-bold block opacity-90">
                      Langkah {s.num}
                    </span>
                    <span className="text-[11px] sm:text-xs font-semibold block leading-tight mt-0.5 break-words">
                      {s.title}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Success Receipt Card */}
        {submittedResult ? (
          <div role="status" className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-emerald-300 shadow-card-hover text-center space-y-6">
            <div className="w-16 h-16 rounded-xl bg-status-success-surface border border-emerald-200 flex items-center justify-center mx-auto text-status-success">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2 max-w-lg mx-auto">
              <span className="text-xs font-ui font-bold uppercase text-emerald-800 tracking-wider">
                Status: Pending Review • Terkirim
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
                Pengajuan Media Partner Berhasil Dikirim
              </h2>
              <p className="text-xs sm:text-sm text-neutral-dark font-ui leading-relaxed">
                Simpan <strong>ID Pengajuan</strong> dan <strong>Nama Event</strong> berikut untuk memantau proses verifikasi {isPaidPkg ? "pembayaran" : "persyaratan"} dan dokumen oleh tim Medkom.
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-surface-ivory border border-gold-300 max-w-md mx-auto space-y-3">
              <div>
                <span className="text-[11px] font-ui uppercase text-neutral-dark block">
                  ID Pengajuan Anda
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                  <span className="font-ui tabular-nums text-xl sm:text-3xl font-bold text-brand-burgundy tracking-wider break-all">
                    {submittedResult.trackingCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    aria-label="Salin ID Pengajuan"
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-surface-white border border-neutral-border hover:bg-gold-50 text-wine-950 transition-all"
                    title="Salin ID Pengajuan"
                  >
                    {copied ? (
                      <CheckCircle2 className="w-4 h-4 text-status-success" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
              <div className="pt-2 border-t border-neutral-border text-xs text-wine-950">
                <span className="text-neutral-dark">Nama Event: </span>
                <strong>{submittedResult.eventName}</strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
              <Link
                href={`/aktivitas/media-partner/cek-status?code=${encodeURIComponent(
                  submittedResult.trackingCode,
                )}&event_name=${encodeURIComponent(submittedResult.eventName)}`}
                className="min-h-[44px] inline-flex items-center justify-center w-full sm:w-auto px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shadow-sm transition-all"
              >
                Pantau Status Pengajuan →
              </Link>
              <Link
                href="/aktivitas/media-partner"
                className="min-h-[44px] inline-flex items-center justify-center w-full sm:w-auto px-6 py-3 rounded-full bg-surface-ivory border border-neutral-border hover:bg-gold-50 text-wine-950 text-xs font-semibold transition-all"
              >
                Kembali ke Katalog Paket
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {errorMsg && (
              <div role="alert" className="p-4 rounded-xl bg-status-error-surface border border-status-error/25 text-status-error text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-status-error shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* STEP 1: PILIH PAKET */}
            {step === 1 && (
              <div className="space-y-5">
                {activePackages.length === 0 ? (
                  <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border text-center text-xs text-neutral-dark">
                    Belum ada paket media partner yang aktif saat ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activePackages.map((pkg) => {
                      const selected = resolvedPkg?.id === pkg.id;
                      const pkgPaid = pkg.price > 0 || pkg.type === "Berbayar";
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedPackageId(pkg.id)}
                          className={`p-5 rounded-xl sm:rounded-2xl border text-left transition-all flex flex-col justify-between gap-4 ${
                            selected
                              ? "bg-surface-white border-brand-burgundy shadow-card ring-2 ring-brand-burgundy/15"
                              : "bg-surface-card border-neutral-border hover:border-brand-burgundy/40"
                          }`}
                        >
                          <div className="space-y-2.5 w-full">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-ui font-bold uppercase border ${
                                  pkgPaid
                                    ? "bg-gold-100 text-gold-900 border-gold-300"
                                    : "bg-status-success-surface text-emerald-800 border-emerald-200"
                                }`}
                              >
                                {pkg.type}
                              </span>
                              <span className="font-display font-bold text-lg text-brand-burgundy tabular-nums">
                                {pkg.price === 0 ? "Gratis" : `Rp ${pkg.price.toLocaleString("id-ID")}`}
                              </span>
                            </div>
                            <h2 className="font-display text-lg font-bold text-wine-950">
                              {pkg.name}
                            </h2>
                            {pkg.description && (
                              <p className="text-xs text-neutral-dark leading-relaxed">
                                {pkg.description}
                              </p>
                            )}
                            {pkg.benefits && pkg.benefits.length > 0 && (
                              <ul className="space-y-1.5 pt-2 border-t border-neutral-border text-xs text-wine-900">
                                {pkg.benefits.map((b, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-status-success shrink-0 mt-0.5" />
                                    <span>{b}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <span className="text-xs font-semibold text-brand-burgundy">
                            {selected ? "✓ Paket Terpilih" : "Pilih Paket Ini →"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!resolvedPkg?.id}
                    onClick={() => {
                      setStep(2);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="min-h-[44px] w-full sm:w-auto px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <span>Lanjut Isi Formulir</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: ISI FORM (2 SECTIONS) */}
            {step === 2 && resolvedPkg && (
              <form onSubmit={handleContinueFromStep2} className="space-y-6">
                {/* Selected Package Banner */}
                <div className="p-4 rounded-xl bg-gold-50/70 border border-gold-300 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-ui uppercase text-brand-burgundy font-bold block">
                      Paket Dipilih • {resolvedPkg.type}
                    </span>
                    <strong className="font-display text-base text-wine-950 tabular-nums">
                      {resolvedPkg.name}{" "}
                      {resolvedPkg.price > 0
                        ? `• Rp ${resolvedPkg.price.toLocaleString("id-ID")}`
                        : "• Gratis"}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-surface-white border border-gold-300 text-xs font-semibold text-brand-burgundy hover:bg-gold-50"
                  >
                    Ganti Paket
                  </button>
                </div>

                {/* Section 1: Data Penanggung Jawab */}
                <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-neutral-border pb-3">
                    <UserCheck className="w-4 h-4 text-brand-burgundy" />
                    <h2 className="font-display text-lg font-bold text-wine-950">
                      1. Data Penanggung Jawab (PIC)
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <label htmlFor="mp-applicant-name" className="font-semibold text-wine-950 block">
                        Nama Lengkap Penanggung Jawab <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-applicant-name"
                        type="text"
                        required
                        placeholder="Nama lengkap penanggung jawab"
                        value={applicantName}
                        onChange={(e) => setApplicantName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="mp-org" className="font-semibold text-wine-950 block">
                        Asal Instansi / Organisasi <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-org"
                        type="text"
                        required
                        placeholder="Contoh: HIMA Sistem Informasi / BEM Tel-U"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="mp-phone" className="font-semibold text-wine-950 block">
                        Nomor HP / WhatsApp Aktif <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-phone"
                        type="tel"
                        required
                        placeholder="Contoh: 081234567890"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm font-ui tabular-nums text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="mp-email" className="font-semibold text-wine-950 block">
                        Email Penanggung Jawab <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-email"
                        type="email"
                        required
                        placeholder="notifikasi@domain.ac.id"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1.5">
                      <label htmlFor="mp-ig" className="font-semibold text-wine-950 block">
                        Instagram Kegiatan <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-ig"
                        type="text"
                        required
                        placeholder="Contoh: @namakegiatan.telkom atau https://instagram.com/..."
                        value={eventInstagram}
                        onChange={(e) => setEventInstagram(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Detail Kegiatan */}
                <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-neutral-border pb-3">
                    <Calendar className="w-4 h-4 text-brand-burgundy" />
                    <h2 className="font-display text-lg font-bold text-wine-950">
                      2. Detail Kegiatan &amp; Materi Publikasi
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <label htmlFor="mp-event-name" className="font-semibold text-wine-950 block">
                        Nama Kegiatan (Event) <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-event-name"
                        type="text"
                        required
                        placeholder="Contoh: Telkom Tech Summit 2026"
                        value={eventName}
                        onChange={(e) => setEventName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="mp-event-date" className="font-semibold text-wine-950 block">
                        Tanggal Pelaksanaan Event <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-event-date"
                        type="date"
                        required
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm font-ui tabular-nums text-wine-950"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="mp-proposal-link" className="font-semibold text-wine-950 block">
                        Link Proposal / TOR <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-proposal-link"
                        type="url"
                        required
                        placeholder="https://drive.google.com/..."
                        value={proposalLink}
                        onChange={(e) => setProposalLink(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="mp-poster-link" className="font-semibold text-wine-950 block">
                        Link Poster Kegiatan <span className="text-status-error">*</span>
                      </label>
                      <input
                        id="mp-poster-link"
                        type="url"
                        required
                        placeholder="https://drive.google.com/... (Pastikan akses publik/viewer)"
                        value={posterLink}
                        onChange={(e) => setPosterLink(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1.5">
                      <label htmlFor="mp-event-desc" className="font-semibold text-wine-950 block">
                        Deskripsi Kegiatan <span className="text-status-error">*</span>
                      </label>
                      <textarea
                        id="mp-event-desc"
                        rows={3}
                        required
                        placeholder="Jelaskan singkat latar belakang, sasaran peserta, dan agenda utama kegiatan..."
                        value={eventDescription}
                        onChange={(e) => setEventDescription(e.target.value)}
                        className="w-full min-h-[88px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90 resize-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-white border border-neutral-border hover:bg-gold-50 text-xs font-semibold text-wine-950 inline-flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2"
                  >
                    <span>
                      {isPaidPkg ? "Lanjut ke Pembayaran" : "Lanjut Lampirkan Persyaratan"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {/* STEP 3: PEMBAYARAN (BERBAYAR) ATAU PERSYARATAN (GRATIS) */}
            {step === 3 && resolvedPkg && (
              <form onSubmit={handleFinalSubmit} className="space-y-6">
                <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-sm space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-border pb-3">
                    <div className="flex items-center gap-2">
                      {isPaidPkg ? (
                        <QrCode className="w-4 h-4 text-brand-burgundy" />
                      ) : (
                        <FileCheck className="w-4 h-4 text-status-success" />
                      )}
                      <h2 className="font-display text-lg font-bold text-wine-950">
                        {isPaidPkg
                          ? "3. Pembayaran QRIS & Upload Bukti"
                          : "3. Lampirkan Link Bukti Persyaratan"}
                      </h2>
                    </div>
                    <span className="text-xs font-semibold text-brand-burgundy">
                      {resolvedPkg.name} • {eventName}
                    </span>
                  </div>

                  {isPaidPkg ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                      <div className="p-5 rounded-xl bg-surface-warm-white border border-neutral-border space-y-3 text-center">
                        <span className="text-[11px] font-ui uppercase text-neutral-dark block">
                          Total Pembayaran Paket
                        </span>
                        <p className="font-display text-2xl sm:text-3xl font-bold text-brand-burgundy tabular-nums">
                          Rp {resolvedPkg.price.toLocaleString("id-ID")}
                        </p>
                        {packageQrisUrl ? (
                          <div className="p-3 bg-surface-white rounded-xl border border-gold-300 inline-block shadow-sm">
                            <img
                              src={packageQrisUrl}
                              alt={`QRIS ${resolvedPkg.name}`}
                              className="w-52 h-52 object-contain mx-auto"
                            />
                          </div>
                        ) : (
                          <div className="p-4 rounded-lg bg-status-warning-surface border border-status-warning/25 text-xs text-amber-900">
                            QRIS belum diunggah oleh admin pada paket ini. Silakan lihat catatan pembayaran di bawah.
                          </div>
                        )}
                        {(resolvedPkg.qris_note || medpartConfig.bank_info) && (
                          <p className="text-xs text-wine-900 font-medium">
                            {resolvedPkg.qris_note || medpartConfig.bank_info}
                          </p>
                        )}
                      </div>

                      <div className="space-y-4">
                        <FileUploadField
                          category="medpart_submission"
                          entityId={uploadScopeId}
                          label="Upload Bukti Transfer / Screenshot QRIS (Maks 5 MB → dikompres ≤ 1 MB) *"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          required
                          onUploaded={(res) => setPaymentProofKey(res.objectKey)}
                        />
                        <p className="text-[11px] text-neutral-dark leading-relaxed">
                          Pastikan nominal, tanggal transaksi, dan nama penerima terlihat jelas pada bukti transfer agar tim kami dapat langsung menyetujui pembayaran Anda.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {requirementItems.length === 0 ? (
                        <div className="p-5 rounded-xl bg-status-success-surface border border-emerald-200 text-xs text-emerald-900">
                          Paket gratis ini tidak memerlukan lampiran syarat tambahan. Anda dapat langsung mengirim pengajuan untuk ditinjau.
                        </div>
                      ) : (
                        <>
                          <p className="text-xs text-neutral-dark">
                            Lampirkan tautan (link Google Drive / Instagram / bukti screenshot) sesuai masing-masing nama persyaratan di bawah ini:
                          </p>
                          <div className="space-y-3">
                            {requirementItems.map((reqLabel, idx) => (
                              <div
                                key={`${reqLabel}-${idx}`}
                                className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-1.5"
                              >
                                <label htmlFor={`mp-req-${idx}`} className="text-xs font-bold text-wine-950 block">
                                  {idx + 1}. Link Bukti: {reqLabel}{" "}
                                  <span className="text-status-error">*</span>
                                </label>
                                <input
                                  id={`mp-req-${idx}`}
                                  type="text"
                                  required
                                  placeholder={`Masukkan link bukti untuk "${reqLabel}" (Google Drive / URL / Screenshot)`}
                                  value={proofUrlsByLabel[reqLabel] || ""}
                                  onChange={(e) =>
                                    setProofUrlsByLabel((prev) => ({
                                      ...prev,
                                      [reqLabel]: e.target.value,
                                    }))
                                  }
                                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-neutral-border bg-surface-white text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                                />
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-white border border-neutral-border hover:bg-gold-50 text-xs font-semibold text-wine-950 inline-flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Ubah Data
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-card inline-flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    <span>{submitting ? "Mengirim..." : "Kirim Pengajuan Media Partner"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </PublicShell>
  );
}

export default function SubmitMediaPartnerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface-warm-white">
          <BrandLoader message="Memuat Formulir Media Partner..." />
        </div>
      }
    >
      <SubmitMedpartContent />
    </Suspense>
  );
}
