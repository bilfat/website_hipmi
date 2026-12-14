"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeCorrespondenceFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { CorrespondenceType } from "@/types/domain";
import {
  ChevronLeft,
  Save,
  Send,
  Link2,
  CheckCircle2,
  Plus,
  Trash2,
} from "lucide-react";

function CorrespondenceFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") || "create";
  const recordId = searchParams.get("recordId");

  const { store, patchPayload } = useAppData();

  const existing = recordId ? store.correspondence.find((c) => c.id === recordId) : null;
  const existingExt = existing as unknown as Record<string, string | undefined> | null;
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];

  const unitOptions = Array.from(
    new Set([
      ...store.fields.map((f) => f.name),
      ...store.compartments.map((c) => c.name),
      ...(existing?.unit_name ? [existing.unit_name] : []),
    ]),
  ).filter(Boolean);

  const [formData, setFormData] = useState({
    title: existing?.title || "",
    destination_scope: (existingExt?.destination_scope as "internal" | "external") || "internal",
    purpose: existingExt?.destination_target || existing?.purpose || "",
    event_name: existingExt?.event_name || "",
    unit_name: existing?.unit_name || unitOptions[0] || "Sekretariat Umum",
    routing: (existing?.routing as CorrespondenceType) || "Surat Umum",
    description: existing?.description || "",
    document_url: existingExt?.document_external_url || existing?.document_url || "",
    document_key: existingExt?.document_key || "",
  });

  const [checklists, setChecklists] = useState<string[]>(() =>
    existing?.checklist && existing.checklist.length > 0
      ? existing.checklist.map((c) => c.item)
      : [
          "Format proposal / isi surat sesuai template resmi HIPMI PT Telkom",
          "Kop surat resmi kabinet terpasang benar",
          "Tanda tangan Ketua Pelaksana / Kakom pengaju telah lengkap",
        ],
  );
  const [newChecklistItem, setNewChecklistItem] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddChecklist = () => {
    const clean = newChecklistItem.trim();
    if (!clean) return;
    setChecklists((prev) => [...prev, clean]);
    setNewChecklistItem("");
  };

  const handleRemoveChecklist = (idx: number) => {
    setChecklists((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (actionType: "draft" | "submitted") => {
    if (!formData.title.trim() || !formData.purpose.trim()) {
      alert("Mohon lengkapi judul dan tujuan surat.");
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanChecklists = checklists.map((c) => c.trim()).filter(Boolean);
      const basePayload = {
        unit_name: formData.unit_name,
        title: formData.title.trim(),
        destination_scope: formData.destination_scope,
        destination_target: formData.purpose.trim(),
        event_name: formData.event_name.trim() || formData.unit_name,
        routing: formData.routing,
        description: formData.description.trim(),
        document_external_url: formData.document_url.trim() || null,
        document_key: formData.document_key || null,
        status: actionType,
        checklists: cleanChecklists,
      };

      if (existing?.id) {
        const res = await apiFetch<{ request: Record<string, unknown> }>(
          `/api/v1/correspondence/${encodeURIComponent(existing.id)}`,
          { method: "PATCH", skipGlobalMutationEvent: true, body: basePayload },
        );
        patchPayload((prev) => ({
          ...prev,
          correspondenceRequests: upsertEntityInSlice(
            prev.correspondenceRequests,
            normalizeCorrespondenceFromApi(
              res.request,
              prev.correspondenceRequests.find((c) => c.id === existing.id),
            ),
          ),
        }));
      } else {
        const res = await apiFetch<{ request: Record<string, unknown> }>("/api/v1/correspondence", {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            cabinet_id: activeCab?.id,
            ...basePayload,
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
      }

      setStatusMessage(
        actionType === "submitted"
          ? "Surat berhasil diajukan ke Sekum! Mengalihkan..."
          : "Draf surat berhasil disimpan!",
      );
      setTimeout(() => {
        router.push("/organization/correspondence/requests");
      }, 600);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan pengajuan surat.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <OrganizationShell>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href="/organization/correspondence"
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> Persuratan
              </Link>
            </div>
            <h1 className="text-2xl font-display font-bold text-wine-950">
              {mode === "edit" || existing ? "Edit Pengajuan Surat" : "Form Pengajuan Surat Resmi"}
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Pengajuan surat dinas, permohonan dispensasi, izin kegiatan, atau pengantar Ditmawa.
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="text-xs font-semibold text-wine-600 hover:text-wine-900 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Kembali
          </button>
        </div>

        {statusMessage && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-wine-100 shadow-sm space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              Judul Bebas Surat / Perihal *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Permohonan Peminjaman Gedung Damar untuk Seminar Kewirausahaan"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy font-medium text-wine-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Unit Pengaju / Kompartemen *
              </label>
              <select
                value={formData.unit_name}
                onChange={(e) => setFormData({ ...formData, unit_name: e.target.value })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 bg-white"
              >
                {unitOptions.length > 0 ? (
                  unitOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))
                ) : (
                  <option value="Sekretariat Umum">Sekretariat Umum</option>
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Jalur Routing Pengajuan *
              </label>
              <select
                value={formData.routing}
                onChange={(e) => setFormData({ ...formData, routing: e.target.value as CorrespondenceType })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 bg-white"
              >
                <option value="Surat Umum">Surat Umum (Internal / Eksternal Mitra)</option>
                <option value="Untuk Ditmawa">Untuk Ditmawa (Pengantar &amp; Izin Kampus)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Cakupan Tujuan *
              </label>
              <select
                value={formData.destination_scope}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    destination_scope: e.target.value as "internal" | "external",
                  })
                }
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 bg-white"
              >
                <option value="internal">Internal Kampus / HIPMI</option>
                <option value="external">Eksternal / Mitra</option>
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Tujuan Surat / Instansi Penerima *
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Direktur Kemahasiswaan (Ditmawa) Telkom University"
                value={formData.purpose}
                onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              Nama Event / Kegiatan Terkait
            </label>
            <input
              type="text"
              placeholder="Contoh: HIPMI Business Expo 2026"
              value={formData.event_name}
              onChange={(e) => setFormData({ ...formData, event_name: e.target.value })}
              className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              URL Tautan Dokumen (Google Docs / Cloud Drive)
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-wine-400 absolute left-3.5 top-3" />
              <input
                type="url"
                placeholder="https://docs.google.com/document/d/..."
                value={formData.document_url}
                onChange={(e) => setFormData({ ...formData, document_url: e.target.value })}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-sm text-wine-900"
              />
            </div>
          </div>

          <FileUploadField
            category="correspondence_file"
            entityId={existing?.id || "new"}
            label="Lampiran Berkas Surat Privat (Opsional, Maks 5 MB, R2 Private)"
            accept="application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp"
            value={formData.document_key || undefined}
            isPrivate
            onUploaded={(res) => setFormData({ ...formData, document_key: res.objectKey })}
          />

          <div className="space-y-2.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider block">
              Daftar Kebutuhan Isi Surat (Tambah / Hapus)
            </label>
            <div className="space-y-2">
              {checklists.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-ivory border border-wine-200 text-xs text-wine-950"
                >
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveChecklist(idx)}
                    className="p-1 rounded-lg text-rose-600 hover:bg-rose-50"
                    title="Hapus kebutuhan"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Tambahkan poin kebutuhan isi surat..."
                value={newChecklistItem}
                onChange={(e) => setNewChecklistItem(e.target.value)}
                className="flex-1 text-xs px-3.5 py-2 rounded-xl border border-wine-200 focus:outline-none focus:border-brand-burgundy"
              />
              <button
                type="button"
                onClick={handleAddChecklist}
                className="px-3.5 py-2 rounded-xl bg-surface-ivory border border-wine-200 hover:border-brand-burgundy text-xs font-semibold text-wine-950 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              Deskripsi Singkat / Kebutuhan Administrasi
            </label>
            <textarea
              rows={3}
              placeholder="Tuliskan latar belakang surat, batas waktu respons yang diharapkan, atau keterangan lain..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900"
            />
          </div>

          <div className="pt-4 border-t border-wine-100 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit("draft")}
              className="px-4 py-2.5 rounded-xl border border-wine-200 hover:bg-wine-50 disabled:opacity-50 text-wine-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
            >
              <Save className="w-4 h-4" />
              Simpan Draft
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit("submitted")}
              className="px-5 py-2.5 rounded-xl bg-brand-burgundy hover:bg-wine-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition-all"
            >
              <Send className="w-4 h-4" />
              {existing ? "Simpan & Ajukan ke Sekum" : "Submit Langsung ke Sekum"}
            </button>
          </div>
        </div>
      </div>
    </OrganizationShell>
  );
}

export default function CorrespondenceFormPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-wine-600">Memuat formulir persuratan...</div>}>
      <CorrespondenceFormContent />
    </Suspense>
  );
}
