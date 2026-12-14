"use client";

import { useState, useEffect } from "react";
import { CadreBusiness, User } from "@/types/domain";
import { apiFetch } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import {
  normalizeBusinessFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { AlertCircle, Save } from "lucide-react";

const BUSINESS_CATEGORIES = [
  "Teknologi & Digital",
  "Kuliner & F&B",
  "Fashion & Lifestyle",
  "Jasa Kreatif & Media",
  "Konsultan & Edukasi",
  "Agribisnis & Manufaktur",
  "Retail & E-commerce",
];

interface BusinessFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  editingBusiness?: CadreBusiness | null;
  onSuccess?: (message: string) => void;
}

export function BusinessFormModal({
  isOpen,
  onClose,
  currentUser,
  editingBusiness,
  onSuccess,
}: BusinessFormModalProps) {
  const { patchPayload } = useAppData();
  const [name, setName] = useState("");
  const [category, setCategory] = useState(BUSINESS_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [imageKey, setImageKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setName(editingBusiness?.name || "");
    setCategory(editingBusiness?.category || BUSINESS_CATEGORIES[0]);
    setDescription(editingBusiness?.description || "");
    setWhatsapp(editingBusiness?.contact_public || currentUser.phone || "");
    setInstagram(editingBusiness?.social_links?.[0]?.url || "");
    setImageKey("");
  }, [isOpen, editingBusiness, currentUser.phone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!name.trim() || !description.trim()) {
      setErrorMsg("Mohon lengkapi nama usaha dan deskripsi singkat.");
      return;
    }

    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        category,
        description: description.trim(),
        contact_public: whatsapp.trim() || "",
        social_links: instagram.trim()
          ? [{ platform: "Instagram", url: instagram.trim() }]
          : [],
      };
      if (imageKey) {
        payload.image_key = imageKey;
      }

      if (editingBusiness?.id) {
        const res = await apiFetch<{ business: Record<string, unknown> }>(
          `/api/v1/businesses/${encodeURIComponent(editingBusiness.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: payload,
          },
        );
        patchPayload(
          (prev) => ({
            ...prev,
            businesses: upsertEntityInSlice(
              prev.businesses,
              normalizeBusinessFromApi(
                res.business,
                prev.businesses.find((item) => item.id === editingBusiness.id),
              ),
            ),
          }),
          { touchesPublicSlice: true },
        );
      } else {
        const res = await apiFetch<{ business: Record<string, unknown> }>("/api/v1/businesses", {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: payload,
        });
        patchPayload(
          (prev) => ({
            ...prev,
            businesses: upsertEntityInSlice(
              prev.businesses,
              normalizeBusinessFromApi({
                ...res.business,
                owner_name: currentUser.name,
              }),
              "prepend",
            ),
          }),
          { touchesPublicSlice: true },
        );
      }
      onSuccess?.(
        editingBusiness
          ? `Profil usaha "${name.trim()}" berhasil diperbarui!`
          : `Profil usaha "${name.trim()}" berhasil disimpan sebagai draf!`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan profil usaha.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <EditorialModal
      isOpen={isOpen}
      onClose={onClose}
      badge="Direktori Bisnis Kader"
      title={editingBusiness ? "Perbarui Profil Usaha" : "Daftarkan Usaha Kader Baru"}
      subtitle="Unggah logo atau foto produk Anda (maks. 5 MB → dikompres otomatis ≤ 1 MB)."
      maxWidth="md"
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
            form="cadre-business-form"
            disabled={isSaving}
            className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? "Menyimpan..." : "Simpan Usaha"}</span>
          </button>
        </>
      }
    >
      <form id="cadre-business-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Nama Usaha *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
          />
        </div>
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Kategori</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
          >
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="font-semibold text-wine-950">Deskripsi Usaha *</label>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">No. WhatsApp</label>
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Instagram URL</label>
            <input
              type="text"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC]"
            />
          </div>
        </div>
        <FileUploadField
          category="business_image"
          entityId={editingBusiness?.id || currentUser.id}
          label="Logo / Foto Produk (maks. 5 MB → ≤ 1 MB)"
          value={imageKey || undefined}
          disabled={isSaving}
          onUploaded={(res) => setImageKey(res.objectKey)}
        />
      </form>
    </EditorialModal>
  );
}
