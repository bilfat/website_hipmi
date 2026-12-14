"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeDocumentFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { DocumentItem } from "@/types/domain";
import {
  FileText,
  Search,
  Plus,
  ExternalLink,
  BookOpen,
  CheckCircle2,
  History,
  ArrowRight,
} from "lucide-react";

type DocTab = "docs" | "lpj";

export default function OrganizationDocumentsAndLpjPage() {
  const router = useRouter();
  const { store, patchPayload } = useAppData();

  const [activeTab, setActiveTab] = useState<DocTab>("docs");
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Upload Document form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentItem["category"]>("Proposal");
  const [fileObjectKey, setFileObjectKey] = useState("");
  const [fileName, setFileName] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [sizeBytes, setSizeBytes] = useState(0);
  const [fileUrl, setFileUrl] = useState("");
  const [projectId, setProjectId] = useState("");

  const documents = (store.documents || []).filter((doc) => {
    if (categoryFilter !== "all" && doc.category !== categoryFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (!doc.title.toLowerCase().includes(q) && !doc.category.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  const lpjs = store.lpjs || [];

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || (!fileObjectKey && !fileUrl.trim())) {
      alert("Judul dan berkas R2 atau tautan eksternal wajib diisi.");
      return;
    }
    const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];

    try {
      const res = await apiFetch<{ document: Record<string, unknown> }>("/api/v1/documents", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          cabinet_id: activeCab?.id,
          project_id: projectId || null,
          title: title.trim(),
          category,
          ...(fileObjectKey ? { file_object_key: fileObjectKey } : {}),
          ...(fileUrl.trim() ? { external_url: fileUrl.trim() } : {}),
          ...(fileName ? { file_name: fileName } : {}),
          ...(mimeType ? { mime_type: mimeType } : {}),
          ...(sizeBytes > 0 ? { size_bytes: sizeBytes } : {}),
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
      setTitle("");
      setFileObjectKey("");
      setFileName("");
      setMimeType("");
      setSizeBytes(0);
      setFileUrl("");
      setProjectId("");
      setUploadOpen(false);
      setFeedback("Dokumen berhasil disimpan ke Arsip Digital (Versi 1).");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal mengunggah dokumen.");
    }
  };

  const handleBumpVersion = (docId: string) => {
    setSelectedDoc(null);
    router.push(`/organization/documents/form?mode=edit&recordId=${encodeURIComponent(docId)}`);
  };

  const handleOpenResource = async (target: string) => {
    if (!target) return;
    if (/^https?:\/\//i.test(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(target)}`,
      );
      if (res.downloadUrl) window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal membuka berkas dokumen.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Repositori Versioning &amp; Pertanggungjawaban
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Dokumen &amp; LPJ Organisasi
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Arsip dokumen dengan riwayat versi persetujuan serta manajemen LPJ 7-bagian yang menarik data kehadiran &amp; keuangan secara otomatis.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Unggah Dokumen</span>
        </button>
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

      {/* Sliding Tab Switcher */}
      <div className="p-1.5 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm inline-flex gap-1">
        {[
          { id: "docs", label: `Arsip Dokumen (${store.documents.length})`, icon: FileText },
          { id: "lpj", label: `LPJ 7-Bagian (${lpjs.length})`, icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as DocTab)}
              className={`relative px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                active ? "text-white" : "text-neutral-dark hover:text-wine-950"
              }`}
            >
              {active && (
                <motion.div
                  layoutId="doc-lpj-active-tab"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-brand-burgundy shadow-sm"
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DOKUMEN & VERSI */}
      {activeTab === "docs" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari judul atau kategori dokumen..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
            >
              <option value="all">Semua Kategori</option>
              <option value="Proposal">Proposal</option>
              <option value="Surat">Surat</option>
              <option value="LPJ">LPJ</option>
              <option value="Dokumentasi">Dokumentasi</option>
              <option value="Lainnya">Lainnya</option>
            </select>
          </div>

          <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-hidden">
            {documents.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-dark">
                Belum ada dokumen yang terdaftar.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC]">
                    <tr className="text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                      <th className="py-3.5 px-4 sm:px-5 font-semibold">Judul Dokumen</th>
                      <th className="py-3.5 px-4 font-semibold">Kategori</th>
                      <th className="py-3.5 px-4 font-semibold">Proker Terkait</th>
                      <th className="py-3.5 px-4 font-semibold">Versi &amp; Update</th>
                      <th className="py-3.5 px-4 sm:px-5 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                    {documents.map((doc) => {
                      const proj = doc.related_project_id
                        ? store.projects.find((p) => p.id === doc.related_project_id)
                        : null;
                      return (
                        <tr
                          key={doc.id}
                          onClick={() => setSelectedDoc(doc)}
                          className="hover:bg-[#FCF8F6]/70 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4 sm:px-5 max-w-[260px]">
                            <p className="font-serif font-bold text-sm text-wine-950 truncate">{doc.title}</p>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-brand-burgundy/10 text-brand-burgundy">
                              {doc.category}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-neutral-dark max-w-[200px] truncate">
                            {proj ? proj.name : "-"}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 mr-2">
                              v{doc.version}.0
                            </span>
                            <span className="text-[11px] font-mono text-neutral-light">
                              {new Date(doc.updated_at).toLocaleDateString("id-ID")}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDoc(doc);
                              }}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 font-semibold text-brand-burgundy inline-flex items-center gap-1.5 transition-colors"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>Riwayat Versi</span>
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
        </div>
      )}

      {/* TAB 2: LPJ 7-BAGIAN */}
      {activeTab === "lpj" && (
        <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-hidden">
          {lpjs.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-dark">
              Belum ada data LPJ yang tersedia.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC]">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                    <th className="py-3.5 px-4 sm:px-5 font-semibold">Judul LPJ 7-Bagian</th>
                    <th className="py-3.5 px-4 font-semibold">Proker</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 sm:px-5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                  {lpjs.map((lpj) => {
                    const proj = store.projects.find((p) => p.id === lpj.project_id);
                    return (
                      <tr key={lpj.id} className="hover:bg-[#FCF8F6]/70 transition-colors">
                        <td className="py-3.5 px-4 sm:px-5 max-w-[280px]">
                          <p className="font-serif font-bold text-sm text-wine-950 truncate">{lpj.title}</p>
                          <p className="text-[11px] text-neutral-dark truncate">{lpj.section_2_summary}</p>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-wine-950 max-w-[200px] truncate">
                          {proj ? proj.name : "-"}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                            {lpj.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                          <Link
                            href={`/organization/lpj/${lpj.id}`}
                            className="min-h-[38px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                          >
                            <span>Periksa 7 Bagian</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: Unggah Dokumen */}
      <EditorialModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        badge="Repositori Dokumen"
        title="Unggah / Daftarkan Dokumen Baru"
        subtitle="Simpan tautan dokumen resmi organisasi agar riwayat versinya tercatat rapi."
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              form="upload-doc-form"
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
            >
              Simpan Dokumen
            </button>
          </>
        }
      >
        <form id="upload-doc-form" onSubmit={handleUploadDoc} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Judul Dokumen *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Proposal Sponsorship Business Expo 2026"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentItem["category"])}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              >
                <option value="Proposal">Proposal</option>
                <option value="Surat">Surat</option>
                <option value="LPJ">LPJ</option>
                <option value="Dokumentasi">Dokumentasi</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Proker Terkait</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              >
                <option value="">Dokumen Umum Organisasi</option>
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
            entityId="new-doc"
            label="Unggah Berkas ke Cloudflare R2 (maks. 5 MB)"
            value={fileObjectKey || undefined}
            isPrivate
            onUploaded={(res) => {
              setFileObjectKey(res.objectKey);
              setFileName(res.fileName);
              setMimeType(res.mimeType);
              setSizeBytes(res.sizeBytes);
            }}
          />
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Atau Tautan URL Eksternal (Opsional)</label>
            <input
              type="url"
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="https://drive.google.com/file/d/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>
        </form>
      </EditorialModal>

      {/* MODAL 2: Detail & Riwayat Versi Dokumen */}
      <EditorialModal
        isOpen={!!selectedDoc}
        onClose={() => setSelectedDoc(null)}
        badge={selectedDoc?.category || "Dokumen"}
        title={selectedDoc?.title || "Detail Dokumen"}
        subtitle="Setiap perubahan dokumen final tetap mempertahankan versi sebelumnya yang digunakan untuk persetujuan."
        maxWidth="md"
        footer={
          selectedDoc && (
            <>
              <button
                type="button"
                onClick={() => handleBumpVersion(selectedDoc.id)}
                className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white hover:bg-[#FCF8F6] text-xs font-semibold text-wine-950"
              >
                Catat Versi Baru (v{selectedDoc.version + 1}.0)
              </button>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
              >
                Tutup
              </button>
            </>
          )
        }
      >
        {selectedDoc && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2">
              <span className="text-[10px] font-mono uppercase text-neutral-light block">
                Tautan Dokumen Aktif (Versi {selectedDoc.version}.0)
              </span>
              <button
                type="button"
                onClick={() => void handleOpenResource(selectedDoc.file_or_url)}
                className="text-brand-burgundy font-mono text-[11px] hover:underline inline-flex items-center gap-1.5 break-all text-left"
              >
                <span>{selectedDoc.file_or_url}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </button>
            </div>

            <div className="space-y-2">
              <strong className="text-wine-950 block">Riwayat Versi Tersimpan</strong>
              {Array.from({ length: selectedDoc.version }, (_, idx) => selectedDoc.version - idx).map(
                (v) => (
                  <div
                    key={v}
                    className="p-3 rounded-xl bg-white border border-[#E9E1DC] flex items-center justify-between"
                  >
                    <span className="font-mono font-bold text-wine-950">Versi {v}.0</span>
                    <span className="text-[10px] text-neutral-dark">
                      {v === selectedDoc.version ? "Versi Aktif Terbaru" : "Arsip Versi Sebelumnya"}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </EditorialModal>
    </div>
  );
}
