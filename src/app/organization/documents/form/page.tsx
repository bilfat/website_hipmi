"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeDocumentFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import {
  FileText,
  ChevronLeft,
  Save,
  Link2,
  FolderKanban,
  CheckCircle2
} from "lucide-react";

function DocumentFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") || "create";
  const recordId = searchParams.get("recordId");

  const { store, patchPayload } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  const existing = recordId ? store.documents.find((d) => d.id === recordId) : null;

  const [formData, setFormData] = useState({
    title: existing?.title || "",
    category: existing?.category || "Proposal",
    file_object_key: existing?.file_or_url && !/^https?:\/\//i.test(existing.file_or_url) ? existing.file_or_url : "",
    external_url: existing?.file_or_url && /^https?:\/\//i.test(existing.file_or_url) ? existing.file_or_url : "",
    change_notes: "",
    file_name: "",
    mime_type: "",
    size_bytes: 0,
    related_project_id: existing?.related_project_id || "",
    status: (existing?.status as "draft" | "active" | "archived") || "active",
  });

  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      alert("Mohon lengkapi judul dokumen.");
      return;
    }

    if (mode !== "edit" && !formData.file_object_key && !formData.external_url.trim()) {
      alert("Mohon unggah berkas ke Cloudflare R2 atau isi tautan eksternal.");
      return;
    }

    try {
      if (mode === "edit" && recordId) {
        const res = await apiFetch<{ document: Record<string, unknown> }>(
          `/api/v1/documents/${encodeURIComponent(recordId)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              title: formData.title.trim(),
              category: formData.category,
              project_id: formData.related_project_id || null,
              status: formData.status,
              ...(formData.file_object_key ? { file_object_key: formData.file_object_key } : {}),
              ...(formData.external_url.trim() ? { external_url: formData.external_url.trim() } : {}),
              ...(formData.change_notes.trim() ? { change_notes: formData.change_notes.trim() } : {}),
            },
          },
        );
        patchPayload((prev) => ({
          ...prev,
          documents: upsertEntityInSlice(
            prev.documents,
            normalizeDocumentFromApi(
              res.document,
              prev.documents.find((d) => d.id === recordId),
            ),
          ),
        }));
      } else {
        const res = await apiFetch<{ document: Record<string, unknown> }>("/api/v1/documents", {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            cabinet_id: activeCab?.id,
            project_id: formData.related_project_id || null,
            title: formData.title.trim(),
            category: formData.category,
            ...(formData.file_object_key ? { file_object_key: formData.file_object_key } : {}),
            ...(formData.external_url.trim() ? { external_url: formData.external_url.trim() } : {}),
            ...(formData.file_name ? { file_name: formData.file_name } : {}),
            ...(formData.mime_type ? { mime_type: formData.mime_type } : {}),
            ...(formData.size_bytes > 0 ? { size_bytes: formData.size_bytes } : {}),
            ...(formData.change_notes.trim() ? { change_notes: formData.change_notes.trim() } : {}),
          },
        });
        patchPayload((prev) => ({
          ...prev,
          documents: upsertEntityInSlice(
            prev.documents,
            normalizeDocumentFromApi(res.document),
            "prepend",
          ),
        }));
      }
      setSuccess(true);
      setTimeout(() => {
        router.push("/organization/documents");
      }, 600);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan dokumen.");
    }
  };

  return (
    <OrganizationShell>
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href="/organization/documents"
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> Repositori Dokumen
              </Link>
            </div>
            <h1 className="text-2xl font-display font-bold text-wine-950">
              {mode === "edit" ? "Edit Metadata Dokumen" : "Unggah / Daftarkan Dokumen"}
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Registrasi URL berkas proposal, surat pengantar, modul pelatihan, atau berkas legalitas.
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="text-xs font-semibold text-wine-600 hover:text-wine-900 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Batal
          </button>
        </div>

        {success && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Dokumen berhasil disimpan ke repositori! Mengalihkan...</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              Judul Dokumen Resmi *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Proposal Sponsorship HIPMI Business Expo 2026"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Kategori Berkas *
              </label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 bg-white"
              >
                <option value="Proposal">Proposal Kegiatan</option>
                <option value="Surat">Surat Resmi</option>
                <option value="LPJ">Laporan Pertanggungjawaban (LPJ)</option>
                <option value="Dokumentasi">Dokumentasi & Media</option>
                <option value="Lainnya">Lainnya / Berkas Umum</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Tautkan ke Program Kerja
              </label>
              <select
                value={formData.related_project_id}
                onChange={(e) => setFormData({ ...formData, related_project_id: e.target.value })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 bg-white"
              >
                <option value="">(Tidak Terkait Proker Khusus)</option>
                {store.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <FileUploadField
            category="document_file"
            entityId={recordId || "new-doc"}
            label={
              mode === "edit"
                ? "Unggah Berkas Versi Baru ke R2 (Opsional, maks. 5 MB)"
                : "Unggah Berkas Dokumen ke R2 * (maks. 5 MB)"
            }
            value={formData.file_object_key || undefined}
            isPrivate
            onUploaded={(res) =>
              setFormData((prev) => ({
                ...prev,
                file_object_key: res.objectKey,
                file_name: res.fileName,
                mime_type: res.mimeType,
                size_bytes: res.sizeBytes,
              }))
            }
          />

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              Tautan URL Eksternal (Opsional jika sudah unggah berkas R2)
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-wine-400 absolute left-3.5 top-3" />
              <input
                type="url"
                placeholder="https://drive.google.com/file/d/..."
                value={formData.external_url}
                onChange={(e) => setFormData({ ...formData, external_url: e.target.value })}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-sm text-wine-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Catatan Perubahan / Versi
              </label>
              <input
                type="text"
                placeholder="Misal: Revisi anggaran & tanda tangan"
                value={formData.change_notes}
                onChange={(e) => setFormData({ ...formData, change_notes: e.target.value })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Status Dokumen
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 bg-white"
              >
                <option value="active">Active (Tersedia)</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived (Diarsipkan)</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-wine-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="px-4 py-2.5 rounded-xl border border-wine-200 hover:bg-wine-50 text-wine-800 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-brand-burgundy hover:bg-wine-900 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition-all"
            >
              <Save className="w-4 h-4" />
              Simpan Dokumen
            </button>
          </div>
        </form>
      </div>
    </OrganizationShell>
  );
}

export default function DocumentFormPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-wine-600">Memuat formulir dokumen...</div>}>
      <DocumentFormContent />
    </Suspense>
  );
}
