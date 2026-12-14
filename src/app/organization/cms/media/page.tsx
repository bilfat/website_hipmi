"use client";

import { useState } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { removeEntityFromSlice, upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import type { BootstrapMediaAsset } from "@/types/bootstrap";
import {
  ChevronLeft,
  Plus,
  Trash2,
  ExternalLink,
  Copy,
  Image as ImageIcon,
} from "lucide-react";

export default function MediaLibraryPage() {
  const { data, patchPayload } = useAppData();

  const [newTitle, setNewTitle] = useState("");
  const [newTag, setNewTag] = useState("Kegiatan");
  const [uploadedKey, setUploadedKey] = useState("");
  const [uploadedUrl, setUploadedUrl] = useState("");
  const [uploadedMime, setUploadedMime] = useState("image/jpeg");
  const [uploadedSize, setUploadedSize] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const mediaList = data.mediaAssets;

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !uploadedKey) {
      alert("Mohon isi judul media dan unggah file gambar terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ asset: BootstrapMediaAsset }>("/api/v1/cms/media", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          title: newTitle.trim(),
          object_key: uploadedKey,
          tag: newTag,
          mime_type: uploadedMime,
          size_bytes: uploadedSize,
        },
      });
      patchPayload((prev) => ({
        ...prev,
        mediaAssets: upsertEntityInSlice(prev.mediaAssets, res.asset, "prepend"),
      }));
      setNewTitle("");
      setUploadedKey("");
      setUploadedUrl("");
      setUploadedSize(0);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan aset media.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Hapus aset media ini dari pustaka?")) return;
    try {
      await apiFetch(`/api/v1/cms/media?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        skipGlobalMutationEvent: true,
      });
      patchPayload((prev) => ({
        ...prev,
        mediaAssets: removeEntityFromSlice(prev.mediaAssets, id),
      }));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menghapus aset media.");
    }
  };

  const copyToClipboard = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <OrganizationShell>
      <div className="space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href="/organization/cms"
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> CMS Dashboard
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950">
              Media &amp; Assets Library
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Repositori aset foto kegiatan, logo partner, poster acara, dan banner editorial HIPMI PT Telkom (tersimpan di Cloudflare R2 Public, otomatis terkompresi ≤ 1 MB).
            </p>
          </div>
        </div>

        {/* Add Media Form */}
        <form onSubmit={handleAddMedia} className="p-5 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1 text-xs">
              <label className="font-bold text-wine-900">Judul / Keterangan Media *</label>
              <input
                type="text"
                required
                placeholder="Contoh: Foto Sambutan Ketum di Musang"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-wine-200"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-wine-900">Label Kategori</label>
              <select
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-wine-200 bg-white"
              >
                <option value="Kegiatan">Kegiatan</option>
                <option value="Banner">Banner</option>
                <option value="Event Poster">Event Poster</option>
                <option value="Brand Identity">Brand Identity</option>
              </select>
            </div>
          </div>

          <FileUploadField
            category="cms_media"
            entityId="cms-media-library"
            label="Unggah Gambar (Maks 5 MB → otomatis dikompres ≤ 1 MB)"
            accept="image/jpeg,image/png,image/webp"
            previewUrl={uploadedUrl || null}
            onUploaded={(res) => {
              setUploadedKey(res.objectKey);
              setUploadedUrl(res.publicUrl || "");
              setUploadedMime(res.mimeType || "image/jpeg");
              setUploadedSize(res.sizeBytes || 0);
            }}
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !uploadedKey}
              className="px-5 py-2.5 rounded-xl bg-brand-burgundy hover:bg-wine-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? "Menyimpan..." : "Simpan ke Pustaka Media"}</span>
            </button>
          </div>
        </form>

        {/* Media Grid */}
        {mediaList.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-wine-100 text-center space-y-2 text-xs text-wine-600">
            <ImageIcon className="w-8 h-8 mx-auto text-wine-300" />
            <p className="font-semibold text-wine-900">Belum ada aset media yang diunggah.</p>
            <p>Unggah gambar menggunakan formulir di atas untuk mulai mengisi pustaka media.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {mediaList.map((m) => {
              const displayUrl = m.url || "";
              return (
                <div
                  key={m.id}
                  className="rounded-2xl bg-white border border-wine-100 overflow-hidden shadow-xs hover:border-wine-300 transition-all flex flex-col"
                >
                  <div className="h-44 w-full bg-slate-900 relative group overflow-hidden">
                    {displayUrl ? (
                      <img
                        src={displayUrl}
                        alt={m.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/60 text-xs">
                        No Preview
                      </div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold bg-black/60 text-white backdrop-blur-xs">
                      {m.tag}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
                    <div>
                      <h4 className="font-bold text-xs text-wine-950 font-display line-clamp-1">
                        {m.title}
                      </h4>
                      <p className="text-[10px] text-wine-400 font-mono mt-0.5">
                        {m.created_at?.slice(0, 10) || "-"}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-wine-50 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(displayUrl, m.id)}
                        className="text-[11px] font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
                      >
                        {copiedId === m.id ? (
                          <span className="text-emerald-700">✓ Disalin</span>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Salin URL
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-2">
                        {displayUrl && (
                          <a
                            href={displayUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-wine-400 hover:text-wine-800"
                            title="Buka di tab baru"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id)}
                          className="text-rose-400 hover:text-rose-700"
                          title="Hapus media"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </OrganizationShell>
  );
}
