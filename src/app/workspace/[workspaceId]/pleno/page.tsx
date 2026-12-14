"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { removeEntityFromSlice, upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import {
  ArrowLeft,
  Plus,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Trash2,
  AlertCircle,
} from "lucide-react";

interface PlenoApiNote {
  id: string;
  cabinet_id: string;
  compartment_id: string;
  calendar_event_id: string | null;
  title: string;
  meeting_date: string;
  leader_name: string;
  summary: string;
  decisions: string[];
  follow_ups: string[];
  deadline: string | null;
  created_at: string;
}

export default function WorkspacePlenoNotesPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = use(params);
  const { store, currentUser, permissions, patchPayload } = useAppData();

  const field = store.fields.find((f) => f.id === workspaceId);
  const compartment = store.compartments.find((c) => c.id === workspaceId);
  const unit = field || compartment || store.compartments[0];

  const canManagePleno =
    Boolean(compartment) &&
    Boolean(permissions?.isKakom || permissions?.isStaff) &&
    Boolean(permissions?.managedCompartmentIds.includes(compartment!.id));

  const calendarPlenoSchedules = (store.calendar_events || []).filter(
    (ev) =>
      ev.category === "Pleno" ||
      ev.title.toLowerCase().includes("pleno") ||
      ev.title.toLowerCase().includes("rapat"),
  );

  const [notes, setNotes] = useState<PlenoApiNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [linkedCalId, setLinkedCalId] = useState("");
  const [summary, setSummary] = useState("");
  const [decisionsText, setDecisionsText] = useState("");
  const [followUpsText, setFollowUpsText] = useState("");
  const [deadline, setDeadline] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const qs = compartment
        ? `?compartment_id=${encodeURIComponent(compartment.id)}`
        : "";
      const res = await apiFetch<{ notes: PlenoApiNote[] }>(`/api/v1/pleno-notes${qs}`);
      setNotes(res.notes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat notulen pleno.");
    } finally {
      setLoading(false);
    }
  }, [compartment]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setTitle("");
    setDate(new Date().toISOString().split("T")[0]);
    setLinkedCalId("");
    setSummary("");
    setDecisionsText("");
    setFollowUpsText("");
    setDeadline("");
    setModalOpen(true);
  };

  const handleSelectCalendarLink = (calId: string) => {
    setLinkedCalId(calId);
    const matched = calendarPlenoSchedules.find((c) => c.id === calId);
    if (matched) {
      if (!title.trim()) setTitle(`Notulensi: ${matched.title}`);
      if (matched.start_time) setDate(matched.start_time.slice(0, 10));
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !compartment) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch<{ note: PlenoApiNote }>("/api/v1/pleno-notes", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          compartment_id: compartment.id,
          calendar_event_id: linkedCalId || null,
          title: title.trim(),
          meeting_date: date || new Date().toISOString().split("T")[0],
          leader_name: currentUser?.name || "Pimpinan Rapat",
          summary: summary.trim() || "Rapat koordinasi dan evaluasi unit.",
          decisions: decisionsText
            .split("\n")
            .map((d) => d.trim())
            .filter(Boolean),
          follow_ups: followUpsText
            .split("\n")
            .map((f) => f.trim())
            .filter(Boolean),
          deadline: deadline || null,
        },
      });
      setNotes((curr) => upsertEntityInSlice(curr, res.note, "prepend"));
      patchPayload((prev) => ({
        ...prev,
        plenoNotes: upsertEntityInSlice(
          prev.plenoNotes,
          {
            id: res.note.id,
            workspace_id: res.note.compartment_id,
            title: res.note.title,
            date: res.note.meeting_date,
            leader: res.note.leader_name,
            summary: res.note.summary,
            decisions: res.note.decisions ?? [],
            follow_ups: res.note.follow_ups ?? [],
            deadline: res.note.deadline ?? undefined,
            calendar_event_id: res.note.calendar_event_id ?? undefined,
            created_at: res.note.created_at,
          },
          "prepend",
        ),
      }));
      setModalOpen(false);
      setFeedback(`Notulensi "${title.trim()}" berhasil disimpan ke riwayat pleno unit.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan notulensi pleno.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!window.confirm("Hapus notulensi rapat pleno ini?")) return;
    setErrorMsg(null);
    const prevNotes = notes;
    setNotes((curr) => removeEntityFromSlice(curr, id));
    try {
      await apiFetch(`/api/v1/pleno-notes/${encodeURIComponent(id)}`, {
        method: "DELETE",
        skipGlobalMutationEvent: true,
      });
      patchPayload((prev) => ({
        ...prev,
        plenoNotes: removeEntityFromSlice(prev.plenoNotes, id),
      }));
      setFeedback("Notulensi pleno berhasil dihapus.");
    } catch (err) {
      setNotes(prevNotes);
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus notulensi pleno.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/workspace/${workspaceId}`}
              className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Workspace {unit?.name || "Unit"}</span>
            </Link>
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
              • Pleno &amp; Aktivitas Unit
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Pleno &amp; Notulensi: {unit?.name || "Unit"}
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Dokumentasi rapat pleno, keputusan strategis, tindak lanjut, serta tautan jadwal pleno dari Kalender Organisasi tanpa duplikasi jadwal.
          </p>
        </div>

        {canManagePleno && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[42px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center justify-center gap-1.5 w-full sm:w-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Notulensi Pleno</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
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

      <section className="p-5 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-bold text-wine-950 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-burgundy" />
              <span>Jadwal Pleno Terdaftar di Kalender ({calendarPlenoSchedules.length})</span>
            </h2>
            <p className="text-[11px] text-neutral-dark">
              Jadwal rapat yang sudah tercatat di Kalender Organisasi otomatis muncul di sini agar tidak terjadi duplikasi jadwal.
            </p>
          </div>
          <Link
            href="/organization/calendar"
            className="text-xs font-semibold text-brand-burgundy hover:underline"
          >
            Buka Kalender Organisasi →
          </Link>
        </div>

        {calendarPlenoSchedules.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {calendarPlenoSchedules.slice(0, 6).map((cal) => (
              <div
                key={cal.id}
                className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] text-xs space-y-1"
              >
                <span className="text-[10px] font-mono font-bold text-brand-burgundy">
                  {cal.start_time
                    ? new Date(cal.start_time).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "-"}{" "}
                  {cal.start_time
                    ? `• ${new Date(cal.start_time).toLocaleTimeString("id-ID", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })} WIB`
                    : ""}
                </span>
                <strong className="text-wine-950 block truncate">{cal.title}</strong>
                <span className="text-[11px] text-neutral-dark block truncate">
                  {cal.location || "Lokasi menyesuaikan"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-neutral-dark p-4 rounded-2xl bg-[#FCF8F6]">
            Belum ada jadwal pleno mendatang pada Kalender Organisasi.
          </p>
        )}
      </section>

      <div className="space-y-4">
        {loading ? (
          <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center text-xs text-neutral-dark">
            Memuat notulensi rapat pleno...
          </div>
        ) : notes.length === 0 ? (
          <div className="p-8 rounded-3xl bg-white border border-dashed border-[#E9E1DC] text-center text-xs text-neutral-dark">
            Belum ada notulensi rapat pleno yang tercatat untuk unit ini.
          </div>
        ) : (
          notes.map((note) => (
            <article
              key={note.id}
              className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] border-l-4 border-l-[#5A1722] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#E7DDD5]">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                      {note.meeting_date}
                    </span>
                    <span className="text-[10px] font-medium px-2.5 py-0.5 rounded-full bg-[#FAF6F3] border border-[#E7DDD5] text-neutral-dark">
                      Pimpinan / Notulis: {note.leader_name}
                    </span>
                    {note.deadline && (
                      <span className="text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Deadline: {note.deadline}
                      </span>
                    )}
                  </div>
                  <h3 className="font-serif text-lg font-bold text-wine-950">{note.title}</h3>
                </div>

                {Boolean(permissions?.isKakom) &&
                  Boolean(permissions?.managedCompartmentIds.includes(note.compartment_id)) && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteNote(note.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#6B6260] hover:text-rose-700 bg-[#FAF6F3] hover:bg-rose-50 border border-[#E7DDD5] hover:border-rose-200 transition-colors self-start"
                      aria-label="Hapus notulensi"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
              </div>

              <p className="text-neutral-dark leading-relaxed">{note.summary}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {note.decisions?.length > 0 && (
                  <div className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-2">
                    <strong className="text-wine-950 flex items-center gap-1.5">
                      <ClipboardList className="w-3.5 h-3.5 text-brand-burgundy" />
                      <span>Keputusan Rapat</span>
                    </strong>
                    <ul className="space-y-1.5">
                      {note.decisions.map((d, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-wine-950">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {note.follow_ups?.length > 0 && (
                  <div className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-2">
                    <strong className="text-wine-950 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#8C563E]" />
                      <span>Tindak Lanjut</span>
                    </strong>
                    <ul className="space-y-1.5">
                      {note.follow_ups.map((f, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-neutral-dark">
                          <span className="font-mono text-brand-burgundy font-bold">•</span>
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      <EditorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        badge="Pleno & Notulensi Unit"
        title="Tambah Notulensi Rapat Pleno"
        subtitle="Catat hasil rapat, keputusan, tindak lanjut, dan tautkan dengan jadwal kalender bila sudah ada."
        maxWidth="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              form="add-pleno-form"
              disabled={isSubmitting}
              className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              {isSubmitting ? "Menyimpan..." : "Simpan Notulensi"}
            </button>
          </>
        }
      >
        <form id="add-pleno-form" onSubmit={handleAddNote} className="space-y-3.5 text-xs">
          {calendarPlenoSchedules.length > 0 && (
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">
                Tautkan Jadwal Pleno dari Kalender (Opsional)
              </label>
              <select
                value={linkedCalId}
                onChange={(e) => handleSelectCalendarLink(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              >
                <option value="">-- Tidak menautkan jadwal kalender --</option>
                {calendarPlenoSchedules.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.start_time ? c.start_time.slice(0, 10) : "-"} — {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">
                Judul Rapat Pleno <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pleno Persiapan H-14 Business Expo"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Tanggal Pelaksanaan</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Deadline Tindak Lanjut</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Ringkasan Pembahasan</label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Ringkasan poin evaluasi dan koordinasi rapat..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950 resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Butir Keputusan (1 baris per poin)
            </label>
            <textarea
              rows={3}
              value={decisionsText}
              onChange={(e) => setDecisionsText(e.target.value)}
              placeholder={"Target peserta ditetapkan 300 orang\nPembukaan pendaftaran dimulai Senin depan"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Tindak Lanjut (1 baris per poin)
            </label>
            <textarea
              rows={2}
              value={followUpsText}
              onChange={(e) => setFollowUpsText(e.target.value)}
              placeholder={"Kirim surat peminjaman aula ke Sekum\nAjukan RAB konsumsi ke Bendum"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
            />
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
