"use client";

import { Suspense, useState } from "react";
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
import { Send, ArrowLeft, ArrowRight, CheckCircle2, Copy, AlertCircle, FileCheck } from "lucide-react";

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
  const isPaidPkg = Boolean(resolvedPkg && (resolvedPkg.price > 0 || resolvedPkg.type === "Berbayar"));

  const [applicantName, setApplicantName] = useState("");
  const [organization, setOrganization] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [eventName, setEventName] = useState("");
  const [publishDate, setPublishDate] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [paymentProofKey, setPaymentProofKey] = useState("");

  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!applicantName.trim() || !organization.trim() || !email.trim() || !eventName.trim()) {
      setErrorMsg("Mohon lengkapi seluruh formulir bertanda wajib.");
      return;
    }

    if (!resolvedPkg?.id) {
      setErrorMsg("Paket media partner belum tersedia di sistem.");
      return;
    }

    if (isPaidPkg && !paymentProofKey) {
      setErrorMsg("Mohon unggah bukti pembayaran untuk paket media partner berbayar.");
      return;
    }

    try {
      const res = await apiFetch<{ submission: Record<string, unknown> & { tracking_code: string } }>(
        "/api/v1/medpart/submissions",
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            package_id: resolvedPkg.id,
            organization_name: organization.trim(),
            event_name: eventName.trim(),
            contact_name: applicantName.trim(),
            contact_email: email.trim(),
            contact_phone: phone.trim(),
            event_date: publishDate || null,
            material_link: posterUrl || null,
            payment_proof_key: isPaidPkg ? paymentProofKey || null : null,
          },
        }
      );
      if (data.authenticated) {
        patchPayload((prev) => ({
          ...prev,
          medpartSubmissions: upsertEntityInSlice(
            prev.medpartSubmissions,
            normalizeMedpartSubmissionFromApi({
              ...res.submission,
              package_type: resolvedPkg.type,
              package_name: resolvedPkg.name,
              amount: resolvedPkg.price,
            }),
            "prepend",
          ),
        }));
      }
      setSubmittedCode(res.submission.tracking_code);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim pengajuan media partner.");
    }
  };

  const handleCopy = () => {
    if (submittedCode) {
      navigator.clipboard.writeText(submittedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-6 space-y-8">
      {/* Breadcrumb */}
      <Link
        href="/aktivitas/media-partner"
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Informasi Media Partner</span>
      </Link>

      {!submittedCode ? (
        <div className="p-8 rounded-3xl bg-surface-card border border-wine-950/10 shadow-xl space-y-6">
          <div className="space-y-2">
            <span className="text-xs uppercase font-mono font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
              Formulir Pengajuan
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">
              Pengajuan Kerjasama Media Partner
            </h1>
            <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
              Isi data lengkap kegiatan Anda. Setelah formulir dikirim, sistem akan menerbitkan tanda terima berisikan <strong>Kode Tracking Unik</strong> untuk memeriksa progres review.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-black mb-1.5">
                  Nama Lengkap Pemohon / PIC <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="Contoh: Dimas Pratama"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-black mb-1.5">
                  Nama Organisasi / Komunitas <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="Contoh: BEM Fakultas Teknik"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-black mb-1.5">
                  Email Kontak PIC <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="pic@organisasi.test"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-black mb-1.5">
                  Nomor WhatsApp PIC <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="081234567890"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-black mb-1.5">
                Nama Acara / Event <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="Contoh: National Youth Summit 2026"
                className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-black mb-1.5">
                  Pilihan Paket Media Partner <span className="text-red-500">*</span>
                </label>
                <select
                  value={resolvedPkg?.id ?? ""}
                  onChange={(e) => setSelectedPackageId(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
                >
                  {activePackages.length === 0 ? (
                    <option value="">Belum ada paket aktif</option>
                  ) : (
                    activePackages.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.name} ({pkg.price === 0 ? "Gratis" : `Rp ${pkg.price.toLocaleString("id-ID")}`})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-black mb-1.5">
                  Tanggal Publikasi yang Diminta <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={publishDate}
                  onChange={(e) => setPublishDate(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-black mb-1.5">
                Tautan File Poster / Drive Desain Promosi <span className="text-red-500">*</span>
              </label>
              <input
                type="url"
                required
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full px-4 py-2.5 rounded-xl bg-surface-ivory/80 border border-neutral-light/40 text-xs text-neutral-black focus:outline-none focus:border-brand-burgundy"
              />
              <span className="text-[10px] text-neutral-light mt-1 block">
                Pastikan akses tautan Google Drive terbuka (anyone with the link can view).
              </span>
            </div>

            {isPaidPkg && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-surface-ivory border border-gold-300/60 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-wine-950">Tagihan Paket {resolvedPkg?.name}</span>
                    <span className="font-mono font-bold text-brand-burgundy text-sm">
                      Rp {(resolvedPkg?.price ?? 0).toLocaleString("id-ID")}
                    </span>
                  </div>
                  {(resolvedPkg?.qris_image_url || medpartConfig.qris_url) ? (
                    <div className="flex flex-col items-center gap-2 p-3 rounded-xl bg-white border border-wine-950/10">
                      <img
                        src={resolvedPkg?.qris_image_url || medpartConfig.qris_url}
                        alt="QRIS Pembayaran Media Partner"
                        className="w-44 h-44 object-contain"
                      />
                      <span className="text-[11px] text-neutral-dark text-center">
                        {resolvedPkg?.qris_note || medpartConfig.bank_info || "Scan QRIS resmi HIPMI PT Universitas Telkom"}
                      </span>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                      QRIS pembayaran belum diunggah oleh pengelola Media Partner.{" "}
                      {resolvedPkg?.qris_note || medpartConfig.bank_info
                        ? `Info pembayaran: ${resolvedPkg?.qris_note || medpartConfig.bank_info}`
                        : "Silakan konfirmasi kepada tim Medkom sebelum mengunggah bukti bayar."}
                    </div>
                  )}
                </div>

                <FileUploadField
                  category="medpart_submission"
                  entityId="medpart-new"
                  label="Unggah Bukti Pembayaran Paket Berbayar (Maks 5 MB → dikompres ≤ 1 MB, R2 Private)"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  isPrivate
                  onUploaded={(res) => setPaymentProofKey(res.objectKey)}
                />
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold text-xs sm:text-sm shadow-md transition-colors flex items-center justify-center gap-2 mt-4"
            >
              <span>Kirim Permohonan Media Partner</span>
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        /* Success Receipt View */
        <div className="p-8 rounded-3xl bg-surface-card border border-gold-500/50 shadow-2xl space-y-6 text-center animate-in fade-in zoom-in-95 duration-200">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="font-serif text-2xl font-bold text-wine-950">
              Pengajuan Berhasil Dikirim!
            </h2>
            <p className="text-xs text-neutral-dark max-w-md mx-auto">
              Simpan kode tracking unik di bawah ini untuk memeriksa status persetujuan redaksi dan jadwal publikasi acara Anda.
            </p>
          </div>

          {/* Tracking Code Highlight Box */}
          <div className="p-6 rounded-2xl bg-surface-ivory border border-gold-400/50 max-w-md mx-auto space-y-3">
            <span className="text-[11px] font-mono text-neutral-light uppercase font-bold tracking-widest block">
              Kode Tracking Pengajuan Anda:
            </span>
            <div className="flex items-center justify-center gap-3">
              <span className="font-mono text-2xl sm:text-3xl font-extrabold text-brand-burgundy tracking-wider">
                {submittedCode}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="p-2 rounded-xl bg-gold-50 hover:bg-gold-100 text-brand-burgundy border border-gold-300 transition-colors"
                title="Salin Kode"
              >
                {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            {copied && <span className="text-[10px] text-emerald-700 font-semibold block">Kode disalin ke clipboard!</span>}
          </div>

          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-4">
            <Link
              href={`/aktivitas/media-partner/cek-status?code=${encodeURIComponent(submittedCode)}&email=${encodeURIComponent(email.trim())}`}
              className="px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow transition-colors flex items-center justify-center gap-1.5"
            >
              <span>Periksa Status Pengajuan Ini</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <Link
              href="/aktivitas/media-partner"
              className="px-6 py-2.5 rounded-full bg-surface-ivory hover:bg-neutral-light/20 text-neutral-black border border-wine-950/10 text-xs font-medium transition-colors"
            >
              Selesai
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SubmitMedpartPage() {
  return (
    <PublicShell>
      <Suspense fallback={<div className="flex justify-center p-12"><BrandLoader size="md" /></div>}>
        <SubmitMedpartContent />
      </Suspense>
    </PublicShell>
  );
}
