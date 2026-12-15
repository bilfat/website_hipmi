"use client";

import { useState, useEffect } from "react";
import {
  MockStoreData,
  User,
  CorrespondenceRequest,
  CorrespondenceType,
  DitmawaDispatchStatus,
} from "@/types/domain";
import { apiFetch } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import {
  normalizeCorrespondenceFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import {
  Plus,
  Trash2,
  Send,
  ExternalLink,
  CheckCircle2,
  Circle,
  AlertCircle,
  FileCheck,
} from "lucide-react";

const QUICK_REQUIREMENT_PRESETS = [
  "Tanda Tangan Ketua Umum",
  "Stempel Basah / Digital BPC",
  "Lampiran Proposal Kegiatan",
  "Lampiran RAB / Anggaran",
  "Pengantar ke Ditmawa",
];

const LETTER_STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  submitted: "Menunggu Review Sekum",
  in_review: "Sedang Diperiksa Sekum",
  revision: "Perlu Revisi",
  revision_needed: "Perlu Revisi",
  approved: "Disetujui Sekum",
  completed: "Selesai",
  rejected: "Ditolak",
};

interface CreateLetterModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: MockStoreData;
  currentUser?: User | null;
  defaultUnitName: string;
  lockedProjectId?: string;
  unitOnly?: boolean;
  onSuccess?: (msg: string) => void;
}

export function CreateLetterModal({
  isOpen,
  onClose,
  store,
  defaultUnitName,
  lockedProjectId,
  unitOnly = false,
  onSuccess,
}: CreateLetterModalProps) {
  const { patchPayload } = useAppData();
  const [title, setTitle] = useState("");
  const [destinationScope, setDestinationScope] = useState<"internal" | "external">("internal");
  const [destinationTarget, setDestinationTarget] = useState("");
  const [eventName, setEventName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [routing, setRouting] = useState<CorrespondenceType>("Surat Umum");
  const [docUrl, setDocUrl] = useState("");
  const [projectId, setProjectId] = useState(lockedProjectId || "");
  const [requirements, setRequirements] = useState<string[]>([
    "Pemeriksaan format kop & tata bahasa surat",
    "Tanda tangan Ketua Umum / Pejabat Berwenang",
  ]);
  const [newReqInput, setNewReqInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const lockedProj = lockedProjectId
      ? store.projects.find((p) => p.id === lockedProjectId)
      : undefined;
    setTitle("");
    setDestinationScope("internal");
    setDestinationTarget("");
    setEventName(lockedProj?.name || "");
    setPurpose("");
    setRouting("Surat Umum");
    setDocUrl("");
    setProjectId(lockedProjectId || "");
    setRequirements([
      "Pemeriksaan format kop & tata bahasa surat",
      "Tanda tangan Ketua Umum / Pejabat Berwenang",
    ]);
    setNewReqInput("");
    setErrorMsg("");
  }, [isOpen, lockedProjectId, store.projects]);

  const handleAddRequirement = (text?: string) => {
    const val = (text ?? newReqInput).trim();
    if (!val) return;
    if (!requirements.includes(val)) {
      setRequirements((prev) => [...prev, val]);
    }
    if (!text) setNewReqInput("");
  };

  const handleRemoveRequirement = (idx: number) => {
    setRequirements((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!title.trim() || !destinationTarget.trim() || !eventName.trim()) {
      setErrorMsg("Judul, tujuan surat, dan nama event/kegiatan wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    try {
      const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
      const resolvedProjectId = unitOnly ? null : lockedProjectId || projectId || null;
      const proj = resolvedProjectId
        ? store.projects.find((p) => p.id === resolvedProjectId)
        : undefined;

      const res = await apiFetch<{ request: Record<string, unknown> }>("/api/v1/correspondence", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          cabinet_id: activeCab?.id,
          project_id: resolvedProjectId,
          unit_name: proj ? proj.name : defaultUnitName,
          title: title.trim(),
          destination_scope: destinationScope,
          destination_target: destinationTarget.trim(),
          event_name: eventName.trim(),
          routing,
          description: purpose.trim() || title.trim(),
          document_external_url: docUrl.trim() || null,
          status: "submitted",
          checklists:
            requirements.length > 0
              ? requirements
              : ["Pemeriksaan kelengkapan dokumen surat"],
        },
      });
      patchPayload((prev) => ({
        ...prev,
        correspondenceRequests: upsertEntityInSlice(
          prev.correspondenceRequests,
          normalizeCorrespondenceFromApi(res.request),
          "prepend",
        ),
      }));
      onSuccess?.(
        `Pengajuan surat "${title.trim()}" berhasil dikirim ke Sekretaris Umum.`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengajukan surat.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <EditorialModal
      isOpen={isOpen}
      onClose={onClose}
      badge="Pengajuan Surat Masuk Sekum"
      title="Ajukan Surat Baru"
      subtitle="Lengkapi tujuan internal/eksternal, nama event, tautan dokumen, dan daftar kebutuhan isi surat."
      maxWidth="lg"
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
            form="shared-create-letter-form"
            disabled={isSubmitting}
            className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isSubmitting ? "Mengirim..." : "Kirim ke Sekum"}</span>
          </button>
        </>
      }
    >
      <form id="shared-create-letter-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label className="font-semibold text-wine-950">Judul / Perihal Surat *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Surat Peminjaman Auditorium Damar"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Lingkup Tujuan *</label>
            <select
              value={destinationScope}
              onChange={(e) => setDestinationScope(e.target.value as "internal" | "external")}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
            >
              <option value="internal">Internal Kampus / HIPMI</option>
              <option value="external">Eksternal / Mitra / Instansi</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Tujuan Surat *</label>
            <input
              type="text"
              required
              value={destinationTarget}
              onChange={(e) => setDestinationTarget(e.target.value)}
              placeholder={destinationScope === "internal" ? "Contoh: Direktorat Kemahasiswaan" : "Contoh: PT Bank Mandiri"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Nama Event / Proker *</label>
            <input
              type="text"
              required
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="Contoh: Telkom Business Expo 2026"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Jalur Penanganan</label>
            <select
              value={routing}
              onChange={(e) => setRouting(e.target.value as CorrespondenceType)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
            >
              <option value="Surat Umum">Surat Umum</option>
              <option value="Untuk Ditmawa">Untuk Ditmawa</option>
            </select>
          </div>

          {!lockedProjectId && !unitOnly && (
            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">Terkait Proker (Opsional)</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
              >
                <option value="">-- Tidak terkait proker tertentu --</option>
                {store.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="sm:col-span-2 space-y-1">
            <label className="font-semibold text-wine-950">Tautan Google Docs / Draft Surat</label>
            <input
              type="url"
              value={docUrl}
              onChange={(e) => setDocUrl(e.target.value)}
              placeholder="https://docs.google.com/document/d/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="font-semibold text-wine-950">Keterangan / Catatan Tambahan</label>
            <textarea
              rows={2}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] resize-none"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#E9E1DC]">
          <label className="font-semibold text-wine-950 block">Kebutuhan Isi Surat (Checklist)</label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REQUIREMENT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleAddRequirement(preset)}
                className="px-2.5 py-1 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-[10px] font-medium"
              >
                + {preset}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newReqInput}
              onChange={(e) => setNewReqInput(e.target.value)}
              placeholder="Tambah poin kebutuhan surat..."
              className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            />
            <button
              type="button"
              onClick={() => handleAddRequirement()}
              className="px-3.5 py-2 rounded-xl bg-wine-950 text-white font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
          <div className="space-y-1.5">
            {requirements.map((req, idx) => (
              <div
                key={`${req}-${idx}`}
                className="px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-2"
              >
                <span>{req}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveRequirement(idx)}
                  className="text-rose-600 hover:bg-rose-50 p-1 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </form>
    </EditorialModal>
  );
}

interface LetterDetailModalProps {
  letter: CorrespondenceRequest | null;
  onClose: () => void;
  store: MockStoreData;
  currentUser?: User | null;
  canReviewLetter: boolean;
  onUpdated?: (msg: string) => void;
}

export function LetterDetailModal({
  letter,
  onClose,
  canReviewLetter,
  onUpdated,
}: LetterDetailModalProps) {
  const { patchPayload } = useAppData();
  const [notes, setNotes] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    setNotes(letter?.reviewer_notes || "");
  }, [letter]);

  if (!letter) return null;

  const statusLabel = LETTER_STATUS_LABELS[letter.status] || letter.status;
  const extended = letter as CorrespondenceRequest & {
    destination_scope?: string;
    destination_target?: string;
    event_name?: string;
    document_external_url?: string;
  };
  const docUrl = extended.document_external_url || letter.document_url;

  const handleUpdateStatus = async (status: string, ditmawa_status?: DitmawaDispatchStatus) => {
    setIsBusy(true);
    try {
      const res = await apiFetch<{ request: Record<string, unknown> }>(
        `/api/v1/correspondence/${encodeURIComponent(letter.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            status,
            ...(ditmawa_status ? { ditmawa_status } : {}),
            ...(notes.trim() ? { reviewer_notes: notes.trim() } : {}),
          },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        correspondenceRequests: upsertEntityInSlice(
          prev.correspondenceRequests,
          normalizeCorrespondenceFromApi(
            res.request,
            prev.correspondenceRequests.find((c) => c.id === letter.id),
          ),
        ),
      }));
      onUpdated?.(`Status surat "${letter.title}" diperbarui menjadi ${LETTER_STATUS_LABELS[status] || status}.`);
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal memperbarui status surat.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <EditorialModal
      isOpen={Boolean(letter)}
      onClose={onClose}
      badge={letter.routing}
      title={letter.title}
      subtitle={`Diajukan oleh ${letter.submitter_name || "Pengurus"} • Status: ${statusLabel}`}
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
          <div>
            <span className="text-neutral-light block">Tujuan</span>
            <strong className="text-wine-950">
              {extended.destination_target || "-"} ({extended.destination_scope || "internal"})
            </strong>
          </div>
          <div>
            <span className="text-neutral-light block">Event / Proker</span>
            <strong className="text-wine-950">{extended.event_name || letter.unit_name}</strong>
          </div>
          {docUrl && (
            <div className="sm:col-span-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  if (/^https?:\/\//i.test(docUrl)) {
                    window.open(docUrl, "_blank", "noopener,noreferrer");
                    return;
                  }
                  const res = await apiFetch<{ downloadUrl?: string }>(
                    `/api/v1/storage/presign-download?key=${encodeURIComponent(docUrl)}`
                  );
                  if (res.downloadUrl) {
                    window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
                  }
                }}
                className="inline-flex items-center gap-1.5 text-brand-burgundy font-semibold hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Tautan Dokumen Surat</span>
              </button>
            </div>
          )}
        </div>

        {(letter.checklist || []).length > 0 && (
          <div className="space-y-2">
            <strong className="text-wine-950 block">Checklist Kebutuhan Isi Surat</strong>
            <div className="space-y-1.5">
              {(letter.checklist || []).map((c, idx) => (
                <div
                  key={`${c.item}-${idx}`}
                  className="p-2.5 rounded-xl bg-white border border-[#E9E1DC] flex items-center gap-2"
                >
                  {c.checked ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-neutral-300 shrink-0" />
                  )}
                  <span className={c.checked ? "line-through text-neutral-400" : "text-wine-950"}>
                    {c.item}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {canReviewLetter && (
          <div className="space-y-3 pt-3 border-t border-[#E9E1DC]">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Catatan Review Sekum</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] resize-none"
                placeholder="Catatan revisi atau konfirmasi..."
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleUpdateStatus("revision_needed")}
                className="px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-semibold"
              >
                Minta Revisi
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleUpdateStatus("rejected")}
                className="px-4 py-2 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold"
              >
                Tolak Surat
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleUpdateStatus("completed")}
                className="px-5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <FileCheck className="w-3.5 h-3.5" />
                <span>Tandai Selesai</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </EditorialModal>
  );
}
