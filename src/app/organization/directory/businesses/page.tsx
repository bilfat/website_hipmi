"use client";

import { useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeBusinessFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { BUSINESS_REVIEW_LABELS } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CadreBusiness } from "@/types/domain";
import {
  Store,
  Search,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Globe,
  Phone,
  ShieldCheck,
  EyeOff,
} from "lucide-react";

export default function CadreBusinessesManagementPage() {
  const { store, currentUser, permissions, patchPayload } = useAppData();
  const canCurate = Boolean(permissions?.canManageBusinesses);

  const [searchTerm, setSearchTerm] = useState("");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [selectedBiz, setSelectedBiz] = useState<CadreBusiness | null>(null);
  const [reviewerNote, setReviewerNote] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const businesses = (store.businesses || []).filter((b) => {
    if (reviewFilter !== "all" && b.review_status !== reviewFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (
        !b.name.toLowerCase().includes(q) &&
        !b.owner_name.toLowerCase().includes(q) &&
        !b.category.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  // Separate Approval vs Publication actions per front_end.md DIR-05!
  const handleReviewAction = async (status: "approved" | "revision_needed" | "rejected") => {
    if (!selectedBiz) return;
    try {
      const nextPub: "published" | "unpublished" =
        status === "approved" ? "published" : "unpublished";
      const res = await apiFetch<{ business: Record<string, unknown> }>(
        `/api/v1/businesses/${encodeURIComponent(selectedBiz.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            review_status: status,
            publication_status: nextPub,
            reviewer_notes: reviewerNote.trim() || null,
          },
        },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          businesses: upsertEntityInSlice(
            prev.businesses,
            normalizeBusinessFromApi(
              res.business,
              prev.businesses.find((item) => item.id === selectedBiz.id),
            ),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setSelectedBiz((prev) =>
        prev
          ? {
              ...prev,
              review_status: status,
              reviewer_notes: reviewerNote.trim() || undefined,
              publication_status: nextPub,
            }
          : null
      );
      setFeedback(
        status === "approved"
          ? "Usaha kader dinyatakan LOLOS KURASI."
          : status === "revision_needed"
          ? "Permintaan revisi dikirimkan kepada kader pemilik usaha."
          : "Pengajuan usaha kader ditolak."
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal memperbarui kurasi bisnis.");
    }
  };

  const handleTogglePublish = async () => {
    if (!selectedBiz) return;
    const nextPub: "published" | "unpublished" =
      selectedBiz.publication_status === "published" ? "unpublished" : "published";
    try {
      const res = await apiFetch<{ business: Record<string, unknown> }>(
        `/api/v1/businesses/${encodeURIComponent(selectedBiz.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { publication_status: nextPub },
        },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          businesses: upsertEntityInSlice(
            prev.businesses,
            normalizeBusinessFromApi(
              res.business,
              prev.businesses.find((item) => item.id === selectedBiz.id),
            ),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setSelectedBiz((prev) =>
        prev ? { ...prev, publication_status: nextPub } : null
      );
      setFeedback(
        nextPub === "published"
          ? `Usaha "${selectedBiz.name}" kini TAYANG di Direktori Bisnis Publik.`
          : `Usaha "${selectedBiz.name}" ditarik dari tampilan publik.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal mengubah status publikasi.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Layanan Khusus • Database &amp; Kurasi
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Pengelolaan Bisnis Kader
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Pusat data usaha mahasiswa kader beserta kurasi kelayakan dan publikasi ke Direktori Bisnis Publik. Persetujuan kurasi dan publikasi dijalankan sebagai dua langkah terpisah.
          </p>
        </div>

        <Link
          href="/karya-kader/bisnis"
          target="_blank"
          className="px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 hover:text-brand-burgundy inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span>Lihat Katalog Publik</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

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
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama usaha, pemilik kader, atau kategori..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
          />
        </div>
        <select
          value={reviewFilter}
          onChange={(e) => setReviewFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Status Kurasi</option>
          <option value="in_review">Sedang Dikurasi</option>
          <option value="approved">Lolos Kurasi</option>
          <option value="revision_needed">Perlu Revisi</option>
          <option value="draft">Draf</option>
        </select>
      </div>

      {/* Businesses Table */}
      <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-hidden">
        {businesses.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-dark">
            Belum ada data usaha kader yang cocok dengan filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC]">
                <tr className="text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                  <th className="py-3.5 px-4 sm:px-5 font-semibold">Usaha &amp; Pemilik</th>
                  <th className="py-3.5 px-4 font-semibold">Kategori</th>
                  <th className="py-3.5 px-4 font-semibold">Status Kurasi</th>
                  <th className="py-3.5 px-4 font-semibold">Publikasi</th>
                  <th className="py-3.5 px-4 sm:px-5 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                {businesses.map((biz) => {
                  const rev = BUSINESS_REVIEW_LABELS[biz.review_status] || BUSINESS_REVIEW_LABELS.draft;
                  const isPub = biz.publication_status === "published";
                  return (
                    <tr
                      key={biz.id}
                      onClick={() => {
                        setSelectedBiz(biz);
                        setReviewerNote(biz.reviewer_notes || "");
                      }}
                      className="hover:bg-[#FCF8F6]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4 sm:px-5 max-w-[260px]">
                        <p className="font-serif font-bold text-sm text-wine-950 truncate">{biz.name}</p>
                        <p className="text-[11px] text-neutral-dark truncate">Pemilik: {biz.owner_name}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-brand-burgundy/10 text-brand-burgundy">
                          {biz.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border ${rev.tone}`}>
                          {rev.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-semibold px-2.5 py-1 rounded-full ${
                            isPub ? "bg-emerald-600 text-white" : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          {isPub ? "Tayang Publik" : "Belum Tayang"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBiz(biz);
                            setReviewerNote(biz.reviewer_notes || "");
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-brand-burgundy inline-flex items-center gap-1.5 transition-colors"
                        >
                          <span>{canCurate ? "Kurasi & Publikasi" : "Detail"}</span>
                          <Store className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: Kurasi & Publikasi Terpisah */}
      <EditorialModal
        isOpen={!!selectedBiz}
        onClose={() => setSelectedBiz(null)}
        badge={selectedBiz?.category || "Kurasi Bisnis"}
        title={selectedBiz?.name || "Detail Usaha Kader"}
        subtitle={`Pemilik Kader: ${selectedBiz?.owner_name || "-"}`}
        maxWidth="lg"
        footer={
          canCurate && selectedBiz ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleReviewAction("revision_needed")}
                  className="px-3.5 py-2 rounded-full border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Minta Revisi</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction("approved")}
                  className="px-4 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Setujui Kurasi</span>
                </button>
              </div>

              <button
                type="button"
                disabled={selectedBiz.review_status !== "approved"}
                onClick={handleTogglePublish}
                className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
              >
                {selectedBiz.publication_status === "published" ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Tarik dari Publik</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Publish ke Web Publik</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSelectedBiz(null)}
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
            >
              Tutup
            </button>
          )
        }
      >
        {selectedBiz && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <span className="text-[10px] font-mono uppercase text-neutral-light block">
                  Langkah 1 — Status Kurasi
                </span>
                <strong className="text-wine-950">
                  {BUSINESS_REVIEW_LABELS[selectedBiz.review_status]?.label || selectedBiz.review_status}
                </strong>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <span className="text-[10px] font-mono uppercase text-neutral-light block">
                  Langkah 2 — Status Publikasi
                </span>
                <strong className="text-wine-950">
                  {selectedBiz.publication_status === "published" ? "Tayang di Portal Publik" : "Belum Tayang"}
                </strong>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2">
              <p className="text-wine-950 leading-relaxed">{selectedBiz.description}</p>
              <span className="inline-flex items-center gap-1.5 text-neutral-dark font-mono">
                <Phone className="w-3.5 h-3.5 text-brand-burgundy" />
                {selectedBiz.contact_public}
              </span>
            </div>

            {canCurate && (
              <div className="space-y-1">
                <label className="font-semibold text-wine-950 block">
                  Catatan Internal Reviewer (Tidak Ditampilkan ke Publik)
                </label>
                <textarea
                  rows={2}
                  value={reviewerNote}
                  onChange={(e) => setReviewerNote(e.target.value)}
                  placeholder="Catatan kurasi legalitas atau arahan perbaikan deskripsi..."
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
                />
              </div>
            )}
          </div>
        )}
      </EditorialModal>
    </div>
  );
}
