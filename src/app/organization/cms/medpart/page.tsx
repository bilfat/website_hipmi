"use client";

import { useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeMedpartPackageFromApi,
  normalizeMedpartSubmissionFromApi,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { MedpartSubmission, MedpartPackageConfig } from "@/types/domain";
import {
  Search,
  Settings,
  Globe,
  CheckCircle2,
  Eye,
  Plus,
  Trash2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";

const MEDPART_STATUS_MAP: Record<string, { label: string; tone: string }> = {
  submitted: { label: "Menunggu Review Medkom", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  in_review: { label: "Sedang Diperiksa", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  payment_verified: { label: "Pembayaran Terverifikasi", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  revision_needed: { label: "Perlu Revisi", tone: "bg-rose-50 text-rose-700 border-rose-200" },
  approved: { label: "Disetujui (Siap Tayang)", tone: "bg-sky-50 text-sky-800 border-sky-200" },
  published: { label: "Sudah Tayang (Manual)", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  rejected: { label: "Ditolak", tone: "bg-red-50 text-red-700 border-red-200" },
};

export default function MedpartManagementPage() {
  const { store, permissions, patchPayload } = useAppData();

  const canReview = Boolean(permissions?.canReviewMedpart || permissions?.canPublishMedpart);
  const canPublish = Boolean(permissions?.canPublishMedpart);

  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedSub, setSelectedSub] = useState<MedpartSubmission | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // New Package form states inside Packages Modal
  const [pkgName, setPkgName] = useState("");
  const [pkgType, setPkgType] = useState<"Gratis" | "Berbayar">("Berbayar");
  const [pkgPrice, setPkgPrice] = useState("75000");
  const [pkgBenefits, setPkgBenefits] = useState("");
  const [pkgReqs, setPkgReqs] = useState("");

  const packages: MedpartPackageConfig[] = store.medpart_packages || [];

  const submissions = (store.medpart_submissions || []).filter((m) => {
    if (typeFilter !== "all" && m.package_type !== typeFilter) return false;
    if (statusFilter !== "all" && m.status !== statusFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (
        !m.organization.toLowerCase().includes(q) &&
        !m.event_name.toLowerCase().includes(q) &&
        !m.tracking_code.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const liveSelected = selectedSub
    ? store.medpart_submissions.find((m) => m.id === selectedSub.id) || selectedSub
    : null;

  const openReviewModal = (sub: MedpartSubmission) => {
    setSelectedSub(sub);
    setReviewNotes(sub.reviewer_notes || "");
  };

  const handleMedpartDecision = async (
    nextStatus: "approved" | "published" | "revision_needed" | "rejected"
  ) => {
    if (!liveSelected) return;
    try {
      const res = await apiFetch<{ submission: Record<string, unknown> }>(
        `/api/v1/medpart/submissions/${encodeURIComponent(liveSelected.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            status: nextStatus,
            reviewer_notes: reviewNotes.trim() || null,
          },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        medpartSubmissions: upsertEntityInSlice(
          prev.medpartSubmissions,
          normalizeMedpartSubmissionFromApi(
            res.submission,
            prev.medpartSubmissions.find((m) => m.id === liveSelected.id),
          ),
        ),
      }));
      setSelectedSub(null);
      setFeedback(
        nextStatus === "published"
          ? `Media Partner "${liveSelected.event_name}" resmi ditayangkan secara manual.`
          : `Status Media Partner "${liveSelected.event_name}" diperbarui menjadi ${nextStatus}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal memperbarui status medpart.");
    }
  };

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgName.trim()) return;
    try {
      const res = await apiFetch<{ package: Record<string, unknown> }>("/api/v1/medpart/packages", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          name: pkgName.trim(),
          type: pkgType,
          price: pkgType === "Gratis" ? 0 : Math.max(0, Number(pkgPrice) || 0),
          benefits: pkgBenefits
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          requirements: pkgReqs.trim(),
          is_active: true,
        },
      });
      patchPayload(
        (prev) => ({
          ...prev,
          medpartPackages: upsertEntityInSlice(
            prev.medpartPackages,
            normalizeMedpartPackageFromApi(res.package),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setPkgName("");
      setPkgBenefits("");
      setPkgReqs("");
      setFeedback(`Paket media partner "${pkgName.trim()}" berhasil disimpan ke database.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal menambahkan paket media partner.");
    }
  };

  const handleDeletePackage = async (pkgId: string) => {
    try {
      await apiFetch(`/api/v1/medpart/packages?id=${encodeURIComponent(pkgId)}`, {
        method: "DELETE",
        skipGlobalMutationEvent: true,
      });
      patchPayload(
        (prev) => ({
          ...prev,
          medpartPackages: removeEntityFromSlice(prev.medpartPackages, pkgId),
        }),
        { touchesPublicSlice: true },
      );
      setFeedback("Paket media partner berhasil dihapus.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal menghapus paket media partner.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Layanan Khusus • Media Komunikasi
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Pengelolaan Media Partner
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Atur jenis paket gratis/berbayar beserta keuntungan &amp; QRIS, verifikasi bukti bayar pengajuan eksternal, dan lakukan publikasi manual.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPkgModalOpen(true)}
          className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>{canReview ? "Atur Paket & Benefit Medpart" : "Lihat Daftar Paket"}</span>
        </button>
      </div>

      {!canReview && (
        <div className="p-3.5 rounded-2xl bg-amber-50/85 border border-amber-200/90 text-xs text-amber-950 flex items-center gap-2">
          <Eye className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Mode Pemantauan ({(permissions?.orgRoleProfile || "Organisasi")}) — Verifikasi bukti pembayaran dan publikasi manual Medpart dilakukan oleh unit Media Komunikasi. Bendum memantau rekap pendapatan.
          </span>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari kode tracking (MP-...), nama event, atau instansi pemohon..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Paket</option>
          <option value="Gratis">Gratis</option>
          <option value="Berbayar">Berbayar</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Status</option>
          <option value="submitted">Menunggu Review</option>
          <option value="approved">Siap Tayang</option>
          <option value="published">Sudah Tayang</option>
          <option value="rejected">Ditolak</option>
        </select>
      </div>

      {/* Submissions Table */}
      <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-hidden">
        {submissions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC]">
                <tr className="text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                  <th className="py-3.5 px-4 sm:px-5 font-semibold">Tracking</th>
                  <th className="py-3.5 px-4 font-semibold">Event &amp; Organisasi</th>
                  <th className="py-3.5 px-4 font-semibold">Paket &amp; Nominal</th>
                  <th className="py-3.5 px-4 font-semibold">Request Tayang</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 sm:px-5 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                {submissions.map((m) => {
                  const st = MEDPART_STATUS_MAP[m.status] || MEDPART_STATUS_MAP.submitted;
                  return (
                    <tr
                      key={m.id}
                      onClick={() => openReviewModal(m)}
                      className="hover:bg-[#FCF8F6]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
                        <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded bg-brand-burgundy/10 text-brand-burgundy">
                          {m.tracking_code}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-[240px]">
                        <p className="font-serif font-bold text-sm text-wine-950 truncate">{m.event_name}</p>
                        <p className="text-[11px] text-neutral-dark truncate">
                          {m.organization} • {m.applicant_name}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-semibold text-wine-950">{m.package_type}</span>
                        {m.amount > 0 && (
                          <span className="block text-[11px] font-mono text-neutral-dark">
                            Rp {m.amount.toLocaleString("id-ID")}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-neutral-dark whitespace-nowrap">
                        {m.requested_publish_date}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border ${st.tone}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openReviewModal(m);
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 hover:text-brand-burgundy transition-colors"
                        >
                          {canReview ? "Review & Tayangkan" : "Rincian"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-10 text-center text-xs text-neutral-dark">
            Belum ada pengajuan media partner yang cocok dengan filter ini.
          </div>
        )}
      </div>

      {/* Modal 1: Review & Publish Manual Medpart */}
      <EditorialModal
        isOpen={!!liveSelected}
        onClose={() => setSelectedSub(null)}
        badge={`Tracking ${liveSelected?.tracking_code || ""}`}
        title={liveSelected?.event_name || "Detail Pengajuan Medpart"}
        subtitle={`${liveSelected?.organization || "-"} • Paket: ${liveSelected?.package_name || "-"}`}
        maxWidth="md"
        footer={
          liveSelected && canReview ? (
            <>
              <button
                type="button"
                onClick={() => handleMedpartDecision("rejected")}
                className="px-3.5 py-2 rounded-full border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold"
              >
                Tolak
              </button>
              <button
                type="button"
                onClick={() => handleMedpartDecision("revision_needed")}
                className="px-3.5 py-2 rounded-full border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold"
              >
                Revisi
              </button>
              {liveSelected.status !== "approved" && liveSelected.status !== "published" && (
                <button
                  type="button"
                  onClick={() => handleMedpartDecision("approved")}
                  className="px-4 py-2 rounded-full bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                >
                  Setujui
                </button>
              )}
              {canPublish && liveSelected.status !== "published" && (
                <button
                  type="button"
                  onClick={() => handleMedpartDecision("published")}
                  className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Publish Manual</span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSelectedSub(null)}
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
            >
              Tutup
            </button>
          )
        }
      >
        {liveSelected && (
          <div className="space-y-3.5 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <span className="text-[10px] font-mono uppercase text-neutral-light block">Paket</span>
                <strong className="text-wine-950">
                  {liveSelected.package_type} ({liveSelected.package_name})
                </strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <span className="text-[10px] font-mono uppercase text-neutral-light block">Nominal</span>
                <strong className="font-mono text-brand-burgundy">
                  {liveSelected.amount > 0
                    ? `Rp ${liveSelected.amount.toLocaleString("id-ID")}`
                    : "Gratis"}
                </strong>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1">
              <strong className="text-wine-950 block">Kontak &amp; Materi Poster</strong>
              <p className="text-neutral-dark">
                {liveSelected.applicant_name} • {liveSelected.contact_email} • {liveSelected.contact_phone}
              </p>
              {liveSelected.poster_url && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!liveSelected.poster_url) return;
                    if (/^https?:\/\//i.test(liveSelected.poster_url)) {
                      window.open(liveSelected.poster_url, "_blank", "noopener,noreferrer");
                      return;
                    }
                    const res = await apiFetch<{ downloadUrl?: string }>(
                      `/api/v1/storage/presign-download?key=${encodeURIComponent(liveSelected.poster_url)}`
                    );
                    if (res.downloadUrl) {
                      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
                    }
                  }}
                  className="text-brand-burgundy font-mono text-[11px] hover:underline inline-flex items-center gap-1 pt-1"
                >
                  <span>Lihat Poster / Materi</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            {liveSelected.package_type === "Berbayar" && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Bukti Pembayaran QRIS:{" "}
                    <strong>{liveSelected.payment_proof_url ? "Terlampir (R2 Private)" : "Belum diunggah"}</strong>
                  </span>
                </div>
                {liveSelected.payment_proof_url && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!liveSelected.payment_proof_url) return;
                      if (/^https?:\/\//i.test(liveSelected.payment_proof_url)) {
                        window.open(liveSelected.payment_proof_url, "_blank", "noopener,noreferrer");
                        return;
                      }
                      const res = await apiFetch<{ downloadUrl?: string }>(
                        `/api/v1/storage/presign-download?key=${encodeURIComponent(liveSelected.payment_proof_url)}`
                      );
                      if (res.downloadUrl) {
                        window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
                      }
                    }}
                    className="text-emerald-800 font-semibold text-[11px] hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Buka Bukti</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {canReview && (
              <div className="space-y-1 pt-2 border-t border-[#E9E1DC]">
                <label className="font-semibold text-wine-950 block">Catatan Review Medkom</label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Catatan verifikasi bukti bayar atau arahan revisi..."
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
                />
              </div>
            )}
          </div>
        )}
      </EditorialModal>

      {/* Modal 2: Konfigurasi Paket, Benefit & QRIS Medpart */}
      <EditorialModal
        isOpen={pkgModalOpen}
        onClose={() => setPkgModalOpen(false)}
        badge="Konfigurasi Paket Media Partner"
        title="Daftar Paket & Keuntungan Medpart"
        subtitle="Kelola jenis paket gratis maupun berbayar beserta daftar benefit dan instruksi QRIS yang tampil di halaman pengajuan publik."
        maxWidth="lg"
        footer={
          <button
            type="button"
            onClick={() => setPkgModalOpen(false)}
            className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
          >
            Selesai
          </button>
        }
      >
        <div className="space-y-5 text-xs">
          <div className="space-y-2.5">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-brand-burgundy/10 text-brand-burgundy">
                      {pkg.type} • {pkg.price > 0 ? `Rp ${pkg.price.toLocaleString("id-ID")}` : "Gratis"}
                    </span>
                    <strong className="font-serif text-sm text-wine-950 block mt-1">{pkg.name}</strong>
                  </div>
                  {canReview && (
                    <button
                      type="button"
                      onClick={() => handleDeletePackage(pkg.id)}
                      className="p-1.5 text-neutral-light hover:text-rose-600"
                      aria-label="Hapus paket"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-neutral-dark">
                  {pkg.benefits.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-neutral-light">Syarat: {pkg.requirements}</p>
              </div>
            ))}
          </div>

          {canReview && (
            <form onSubmit={handleAddPackage} className="p-4 rounded-2xl bg-white border border-[#E8B577]/50 space-y-3">
              <strong className="text-wine-950 block">Tambah Paket Medpart Baru</strong>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  placeholder="Nama Paket (misal: Paket Platinum)"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs"
                />
                <select
                  value={pkgType}
                  onChange={(e) => setPkgType(e.target.value as "Gratis" | "Berbayar")}
                  className="px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs"
                >
                  <option value="Berbayar">Berbayar</option>
                  <option value="Gratis">Gratis</option>
                </select>
              </div>
              {pkgType === "Berbayar" && (
                <input
                  type="number"
                  min={0}
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(e.target.value)}
                  placeholder="Harga Paket (Rp)"
                  className="w-full px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs font-mono"
                />
              )}
              <textarea
                rows={2}
                value={pkgBenefits}
                onChange={(e) => setPkgBenefits(e.target.value)}
                placeholder="Daftar keuntungan / benefit (1 baris per poin)..."
                className="w-full px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs resize-none"
              />
              <input
                type="text"
                value={pkgReqs}
                onChange={(e) => setPkgReqs(e.target.value)}
                placeholder="Syarat & ketentuan paket..."
                className="w-full px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Paket</span>
              </button>
            </form>
          )}
        </div>
      </EditorialModal>
    </div>
  );
}
