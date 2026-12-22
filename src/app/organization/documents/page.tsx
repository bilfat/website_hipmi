"use client";

import { useMemo, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeCorrespondenceTemplateFromApi,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import type { CorrespondenceTemplate } from "@/types/domain";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

export default function CorrespondenceTemplatesPage() {
  const { store, permissions, patchPayload } = useAppData();

  const canManage = Boolean(
    permissions?.canReviewLetter || permissions?.isTopManagement || permissions?.isSystemAdmin,
  );
  const activeCab =
    store.cabinets.find((c) => c.status === "active") ?? store.cabinets[0];

  const [searchTerm, setSearchTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CorrespondenceTemplate | null>(null);

  // 3 fields: Nama Template Surat, Link Template, Deskripsi
  const [name, setName] = useState("");
  const [templateUrl, setTemplateUrl] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const templates = useMemo(() => {
    const all = (store.correspondence_templates || []).filter(
      (t) => !activeCab || t.cabinet_id === activeCab.id,
    );
    if (!searchTerm.trim()) return all;
    const q = searchTerm.trim().toLowerCase();
    return all.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q),
    );
  }, [store.correspondence_templates, activeCab, searchTerm]);

  const openCreateModal = () => {
    setEditing(null);
    setName("");
    setTemplateUrl("");
    setDescription("");
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (tpl: CorrespondenceTemplate) => {
    setEditing(tpl);
    setName(tpl.name);
    setTemplateUrl(tpl.template_url);
    setDescription(tpl.description);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = templateUrl.trim();
    if (!name.trim()) {
      setErrorMsg("Nama template surat wajib diisi.");
      return;
    }
    if (!trimmedUrl.startsWith("https://") && !trimmedUrl.startsWith("http://")) {
      setErrorMsg("Link template wajib berupa URL valid (diawali https:// atau http://).");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      if (editing) {
        const res = await apiFetch<{ template: Record<string, unknown> }>(
          `/api/v1/correspondence/templates/${encodeURIComponent(editing.id)}`,
          {
            method: "PATCH",
            body: {
              name: name.trim(),
              template_url: trimmedUrl,
              description: description.trim(),
            },
          },
        );
        const normalized = normalizeCorrespondenceTemplateFromApi(res.template, editing);
        patchPayload((prev) => ({
          ...prev,
          correspondenceTemplates: upsertEntityInSlice(
            prev.correspondenceTemplates,
            normalized,
          ),
        }));
        setFeedback(`Template "${normalized.name}" berhasil diperbarui.`);
      } else {
        const res = await apiFetch<{ template: Record<string, unknown> }>(
          "/api/v1/correspondence/templates",
          {
            method: "POST",
            body: {
              cabinet_id: activeCab?.id,
              name: name.trim(),
              template_url: trimmedUrl,
              description: description.trim(),
            },
          },
        );
        const normalized = normalizeCorrespondenceTemplateFromApi(res.template);
        patchPayload((prev) => ({
          ...prev,
          correspondenceTemplates: upsertEntityInSlice(
            prev.correspondenceTemplates,
            normalized,
            "prepend",
          ),
        }));
        setFeedback(`Template "${normalized.name}" berhasil ditambahkan.`);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan template surat.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tpl: CorrespondenceTemplate) => {
    try {
      await apiFetch<{ deletedId: string }>(
        `/api/v1/correspondence/templates/${encodeURIComponent(tpl.id)}`,
        { method: "DELETE" },
      );
      patchPayload((prev) => ({
        ...prev,
        correspondenceTemplates: removeEntityFromSlice(prev.correspondenceTemplates, tpl.id),
      }));
      setFeedback(`Template "${tpl.name}" telah dihapus.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal menghapus template surat.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-0.5">
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8C563E] font-bold">
            Standar Format Persuratan · Kesekretariatan
          </span>
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            Template Surat
          </h1>
          <p className="text-xs text-[#5E524E] max-w-2xl">
            Kelola tautan template resmi (Justifikasi, Proposal, LPJ, TAK, dan format lainnya). Seluruh template ini tampil otomatis di pop-up <strong>Lihat Template Surat</strong> pada menu Persuratan Proker, Kakom, dan Kabid.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[38px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Template Surat</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="p-3.5 rounded-2xl bg-white border border-[#E9E1DC] flex items-center gap-2">
        <Search className="w-4 h-4 text-wine-400 shrink-0 ml-1" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Cari nama template surat atau deskripsi..."
          className="w-full text-xs sm:text-sm bg-transparent focus:outline-none text-wine-950"
        />
      </div>

      {/* Templates Table (Responsive table on both desktop & mobile) */}
      {templates.length === 0 ? (
        <div className="p-8 rounded-xl bg-white border border-dashed border-[#E6DCD6] text-center space-y-2.5">
          <FileText className="w-10 h-10 text-wine-300 mx-auto" />
          <div className="space-y-1">
            <p className="font-serif text-base font-bold text-wine-950">
              Belum ada template surat terdaftar
            </p>
            <p className="text-xs sm:text-sm text-neutral-dark max-w-md mx-auto">
              Tambahkan tautan Google Docs/Drive template surat agar pengelola proker, Kakom, dan Kabid mudah menyalin format standar organisasi.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 border-b border-[#EDE4DF] bg-[#FAF6F3] flex items-center justify-between gap-2 text-[11px] text-[#5E524E]">
            <span className="font-semibold text-wine-950">
              Daftar Template Surat ({templates.length} template)
            </span>
            <span>Klik Buka Template untuk mengakses tautan Google Docs / Drive</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[680px]">
              <thead>
                <tr className="bg-[#FCF8F6] border-b border-[#EDE4DF] text-[11px] font-mono uppercase tracking-wider text-wine-700">
                  <th className="py-2.5 px-3.5 w-10">No</th>
                  <th className="py-2.5 px-3.5">Nama Template Surat</th>
                  <th className="py-2.5 px-3.5">Deskripsi Penggunaan</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Tautan</th>
                  {canManage && (
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap w-28">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE4DF]">
                {templates.map((tpl, idx) => (
                  <tr
                    key={tpl.id}
                    className="hover:bg-[#FCF8F6]/70 transition-colors align-middle"
                  >
                    <td className="py-3 px-3.5 font-mono text-xs font-bold text-wine-700 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3.5 max-w-[280px]">
                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-brand-burgundy/10 text-brand-burgundy flex items-center justify-center shrink-0 mt-0.5">
                          <FileText className="w-3.5 h-3.5" />
                        </div>
                        <strong className="font-serif text-sm font-bold text-wine-950 leading-snug">
                          {tpl.name}
                        </strong>
                      </div>
                    </td>
                    <td className="py-3 px-3.5 text-xs text-neutral-dark max-w-[320px]">
                      {tpl.description || "Belum ada deskripsi penggunaan."}
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <a
                        href={tpl.template_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#FCF8F6] hover:bg-brand-burgundy hover:text-white border border-[#E9E1DC] hover:border-brand-burgundy text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span>Buka Template</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                    {canManage && (
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(tpl)}
                            title="Edit template"
                            aria-label={`Edit ${tpl.name}`}
                            className="min-h-[34px] px-2.5 py-1 rounded-full bg-[#FCF8F6] hover:bg-white border border-[#E9E1DC] text-wine-700 cursor-pointer inline-flex items-center justify-center"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(tpl)}
                            title="Hapus template"
                            aria-label={`Hapus ${tpl.name}`}
                            className="min-h-[34px] px-2.5 py-1 rounded-full bg-[#FCF8F6] hover:bg-rose-50 border border-[#E9E1DC] hover:border-rose-200 text-rose-700 cursor-pointer inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Template Surat */}
      <EditorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Template Surat" : "Tambah Template Surat"}
        subtitle="Template yang ditambahkan di sini akan tersedia pada pop-up Lihat Template Surat di menu Persuratan."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 block">
              Nama Template Surat <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Template Proposal Kegiatan Ditmawa 2027"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Link Template (Google Docs / Drive / Canva) <span className="text-rose-600">*</span></span>
            </label>
            <input
              type="url"
              required
              value={templateUrl}
              onChange={(e) => setTemplateUrl(e.target.value)}
              placeholder="https://docs.google.com/document/d/..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 block">
              Deskripsi
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan kegunaan template surat dan bagian yang harus diisi pengaju..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-full border border-[#E9E1DC] text-xs font-semibold text-wine-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Template"}
            </button>
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
