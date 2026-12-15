"use client";

import { useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFeedbackFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { FeedbackItem } from "@/types/domain";
import {
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  MessageSquareHeart,
  Search,
} from "lucide-react";

export default function FeedbackInboxPage() {
  const { store, permissions, patchPayload } = useAppData();
  const canManage = permissions?.canManageFeedback;

  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "review" | "closed">("all");
  const [selectedItem, setSelectedItem] = useState<FeedbackItem | null>(null);
  const [followupNotes, setFollowupNotes] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const feedbacks = (store.feedback || []).filter((f) => {
    const isClosed = f.status === "closed";
    if (statusFilter === "review" && isClosed) return false;
    if (statusFilter === "closed" && !isClosed) return false;
    if (categoryFilter !== "all" && f.category !== categoryFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (
        !f.title.toLowerCase().includes(q) &&
        !f.receipt_code.toLowerCase().includes(q) &&
        !f.message.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const reviewCount = (store.feedback || []).filter((f) => f.status !== "closed").length;
  const closedCount = (store.feedback || []).filter((f) => f.status === "closed").length;

  const liveSelected = selectedItem
    ? store.feedback.find((f) => f.id === selectedItem.id) || selectedItem
    : null;

  const openDetailModal = (item: FeedbackItem) => {
    setSelectedItem(item);
    setFollowupNotes(item.followup_notes || "");
  };

  const handleMarkFollowupDone = async (
    targetItem: FeedbackItem,
    notesOverride?: string,
  ) => {
    if (!canManage) return;
    setSavingId(targetItem.id);
    try {
      const res = await apiFetch<{ feedback: Record<string, unknown> }>(
        `/api/v1/feedback/${encodeURIComponent(targetItem.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            status: "closed",
            internal_notes:
              (notesOverride !== undefined ? notesOverride : targetItem.followup_notes)?.trim() ||
              null,
          },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        feedbackSubmissions: upsertEntityInSlice(
          prev.feedbackSubmissions,
          normalizeFeedbackFromApi(
            res.feedback,
            prev.feedbackSubmissions.find((f) => f.id === targetItem.id),
          ),
        ),
      }));
      setSelectedItem(null);
      setFeedback(`Masukan ${targetItem.receipt_code} ditandai Sudah Tindak Lanjut (Selesai).`);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Gagal memperbarui status kotak suara.",
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Layanan Khusus • Kanal Aspirasi Internal
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Kotak Suara Organisasi
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Aspirasi, kritik, dan saran yang masuk bersifat privat untuk ditelaah secara internal (Status: <strong>Review</strong> → <strong>Selesai</strong> setelah ditindaklanjuti).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
            <Clock className="w-3.5 h-3.5" />
            <span>{reviewCount} Review</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{closedCount} Selesai</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950">
            <Lock className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Privat</span>
          </span>
        </div>
      </div>

      {!canManage && (
        <div className="p-3.5 rounded-2xl bg-amber-50/85 border border-amber-200/90 text-xs text-amber-950 flex items-center gap-2">
          <Eye className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Mode Pemantauan — Penutupan &amp; tindak lanjut Kotak Suara dilakukan oleh unit pengampu berwenang.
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
            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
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
            placeholder="Cari perihal, kode masuk, atau isi pesan..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Kategori</option>
          <option value="Aspirasi">Aspirasi</option>
          <option value="Kritik">Kritik</option>
          <option value="Saran">Saran</option>
          <option value="Pertanyaan">Pertanyaan</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "review" | "closed")}
          className="px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Status</option>
          <option value="review">Review (Perlu Tindak Lanjut)</option>
          <option value="closed">Selesai</option>
        </select>
      </div>

      {/* Feedback Table */}
      <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-hidden">
        {feedbacks.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC]">
                <tr className="text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                  <th className="py-3.5 px-4 sm:px-5 font-semibold">Kode</th>
                  <th className="py-3.5 px-4 font-semibold">Judul &amp; Isi Masukan</th>
                  <th className="py-3.5 px-4 font-semibold">Kategori</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 sm:px-5 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                {feedbacks.map((f) => {
                  const isDone = f.status === "closed";
                  return (
                    <tr
                      key={f.id}
                      onClick={() => openDetailModal(f)}
                      className="hover:bg-[#FCF8F6]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
                        <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded bg-brand-burgundy/10 text-brand-burgundy">
                          {f.receipt_code}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-[300px]">
                        <p className="font-serif font-bold text-sm text-wine-950 truncate">
                          {f.title}
                        </p>
                        <p className="text-[11px] text-neutral-dark truncate">
                          {f.message}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-neutral-dark">
                          {f.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full border inline-flex items-center gap-1 ${
                            isDone
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {isDone ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Selesai</span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" />
                              <span>Review</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetailModal(f);
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 cursor-pointer"
                          >
                            Baca Detail
                          </button>
                          {canManage && !isDone && (
                            <button
                              type="button"
                              disabled={savingId === f.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMarkFollowupDone(f);
                              }}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {savingId === f.id ? "Menyimpan..." : "Sudah Tindak Lanjut"}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-10 text-center text-xs text-neutral-dark">
            Belum ada pesan Kotak Suara yang sesuai filter.
          </div>
        )}
      </div>

      {/* Modal Detail & Sudah Tindak Lanjut */}
      <EditorialModal
        isOpen={!!liveSelected}
        onClose={() => setSelectedItem(null)}
        badge={`Kotak Suara • ${liveSelected?.receipt_code || ""}`}
        title={liveSelected?.title || "Detail Masukan"}
        subtitle={`Kategori: ${liveSelected?.category || "-"} • Pengirim: ${liveSelected?.sender_name_optional || "Anonim (Privat)"}`}
        maxWidth="md"
        footer={
          liveSelected && canManage && liveSelected.status !== "closed" ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={savingId === liveSelected.id}
                onClick={() =>
                  void handleMarkFollowupDone(liveSelected, followupNotes)
                }
                className="px-5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {savingId === liveSelected.id
                    ? "Menyimpan..."
                    : "Sudah Tindak Lanjut"}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
            >
              Tutup
            </button>
          )
        }
      >
        {liveSelected && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <span
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                  liveSelected.status === "closed"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                Status: {liveSelected.status === "closed" ? "Selesai" : "Review"}
              </span>
              {liveSelected.sender_contact_optional && (
                <span className="text-[11px] font-mono text-neutral-dark">
                  Kontak: {liveSelected.sender_contact_optional}
                </span>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1.5">
              <strong className="text-wine-950 flex items-center gap-1.5">
                <MessageSquareHeart className="w-3.5 h-3.5 text-brand-burgundy" />
                <span>Isi Aspirasi / Masukan</span>
              </strong>
              <p className="text-wine-950 leading-relaxed whitespace-pre-line">
                {liveSelected.message}
              </p>
            </div>

            {canManage && liveSelected.status !== "closed" ? (
              <div className="space-y-1 pt-1">
                <label className="font-semibold text-wine-950">
                  Catatan Internal (Opsional — hanya untuk arsip pengurus)
                </label>
                <textarea
                  rows={2}
                  value={followupNotes}
                  onChange={(e) => setFollowupNotes(e.target.value)}
                  placeholder="Catatan singkat tindakan yang sudah dilakukan..."
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
                />
              </div>
            ) : (
              liveSelected.followup_notes && (
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 space-y-1">
                  <strong className="block">Catatan Tindak Lanjut Internal:</strong>
                  <p>{liveSelected.followup_notes}</p>
                </div>
              )
            )}
          </div>
        )}
      </EditorialModal>
    </div>
  );
}
