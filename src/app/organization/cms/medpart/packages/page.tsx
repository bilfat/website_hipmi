"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { useServiceHref } from "@/lib/client/use-service-href";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeMedpartPackageFromApi,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { EditorialModal } from "@/components/ui/editorial-modal";
import {
  ChevronLeft,
  Save,
  QrCode,
  CheckCircle2,
  Share2,
  Plus,
  Trash2,
  Edit2,
} from "lucide-react";

export default function MedpartPackagesConfigPage() {
  const { data, patchPayload } = useAppData();
  const serviceHref = useServiceHref();

  const [qrisKey, setQrisKey] = useState("");
  const [qrisUrl, setQrisUrl] = useState("");
  const [bankInfo, setBankInfo] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Package CRUD state
  const [pkgEditingId, setPkgEditingId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState("");
  const [pkgType, setPkgType] = useState<"Gratis" | "Berbayar">("Gratis");
  const [pkgPrice, setPkgPrice] = useState(0);
  const [pkgBenefitsText, setPkgBenefitsText] = useState("");
  const [pkgRequirements, setPkgRequirements] = useState("");
  const [pkgQrisKey, setPkgQrisKey] = useState("");
  const [pkgQrisUrl, setPkgQrisUrl] = useState("");
  const [pkgQrisNote, setPkgQrisNote] = useState("");
  const [pkgActive, setPkgActive] = useState(true);
  const [pkgBusy, setPkgBusy] = useState(false);

  useEffect(() => {
    const saved = data.cmsSettings?.medpart_config as Record<string, string> | undefined;
    if (saved) {
      setQrisKey(saved.qris_key || "");
      setQrisUrl(saved.qris_url || "");
      setBankInfo(saved.bank_info || "");
    }
  }, [data.cmsSettings]);

  const packages = data.medpartPackages;

  const openNewPkg = () => {
    setPkgEditingId("new");
    setPkgName("");
    setPkgType("Gratis");
    setPkgPrice(0);
    setPkgBenefitsText("");
    setPkgRequirements("");
    setPkgQrisKey("");
    setPkgQrisUrl("");
    setPkgQrisNote("");
    setPkgActive(true);
  };

  const openEditPkg = (pkg: (typeof packages)[number]) => {
    setPkgEditingId(pkg.id);
    setPkgName(pkg.name);
    setPkgType(pkg.type === "Berbayar" ? "Berbayar" : "Gratis");
    setPkgPrice(pkg.price);
    setPkgBenefitsText((pkg.benefits || []).join(", "));
    setPkgRequirements(pkg.requirements || "");
    setPkgQrisKey(pkg.qris_image_key || "");
    setPkgQrisUrl(pkg.qris_image_url || "");
    setPkgQrisNote(pkg.qris_note || "");
    setPkgActive(pkg.active);
  };

  const handleSavePkg = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pkgName.trim()) return;
    setPkgBusy(true);
    try {
      const benefits = pkgBenefitsText
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean);
      const body = {
        ...(pkgEditingId && pkgEditingId !== "new" ? { id: pkgEditingId } : {}),
        name: pkgName.trim(),
        type: pkgType,
        price: pkgType === "Gratis" ? 0 : Math.max(0, Number(pkgPrice) || 0),
        benefits,
        requirements: pkgRequirements.trim(),
        qris_image_key: pkgType === "Gratis" ? null : (pkgQrisKey || null),
        qris_note: pkgType === "Gratis" ? null : (pkgQrisNote.trim() || null),
        is_active: pkgActive,
      };
      const res = await apiFetch<{ package: Record<string, unknown> }>("/api/v1/medpart/packages", {
        method: pkgEditingId === "new" ? "POST" : "PATCH",
        skipGlobalMutationEvent: true,
        body,
      });
      patchPayload(
        (prev) => ({
          ...prev,
          medpartPackages: upsertEntityInSlice(
            prev.medpartPackages,
            normalizeMedpartPackageFromApi(
              res.package,
              pkgEditingId && pkgEditingId !== "new"
                ? prev.medpartPackages.find((p) => p.id === pkgEditingId)
                : undefined,
            ),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setPkgEditingId(null);
      setNotice("Master paket media partner berhasil disimpan di database!");
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan paket media partner.");
    } finally {
      setPkgBusy(false);
    }
  };

  const handleDeletePkg = async (pkgId: string, name: string) => {
    if (!confirm(`Hapus paket "${name}"?`)) return;
    setPkgBusy(true);
    try {
      await apiFetch(`/api/v1/medpart/packages?id=${encodeURIComponent(pkgId)}`, {
        method: "DELETE",
        skipGlobalMutationEvent: true,
      });
      patchPayload(
        (prev) => ({
          ...prev,
          medpartPackages: removeEntityFromSlice(prev.medpartPackages, pkgId),
        }),
        { touchesPublicSlice: true },
      );
      setNotice(`Paket "${name}" berhasil dihapus.`);
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menghapus paket.");
    } finally {
      setPkgBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const configPayload = {
        qris_key: qrisKey,
        qris_url: qrisUrl,
        bank_info: bankInfo,
      };
      await apiFetch("/api/v1/cms/settings/medpart_config", {
        method: "PUT",
        skipGlobalMutationEvent: true,
        body: { payload: configPayload },
      });
      patchPayload(
        (prev) => ({
          ...prev,
          cmsSettings: {
            ...prev.cmsSettings,
            medpart_config: configPayload,
          },
        }),
        { touchesPublicSlice: true },
      );
      setNotice("Konfigurasi rekening & QRIS media partner berhasil disimpan ke database!");
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan konfigurasi media partner.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <OrganizationShell>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex items-center justify-between border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href={serviceHref("/organization/cms/medpart")}
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Media Partner
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950">
              Konfigurasi Paket Medpart &amp; Rekening QRIS
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Pengaturan paket kerja sama promosi Instagram Medkom dan gambar QRIS resmi penerimaan pembayaran.
            </p>
          </div>
        </div>

        {notice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {/* Packages List from DB */}
        <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-wine-950 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-brand-burgundy" />
              Daftar Paket Kerja Sama Media Partner
            </h3>
            <button
              type="button"
              onClick={openNewPkg}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Paket
            </button>
          </div>

          {packages.length === 0 ? (
            <div className="p-6 rounded-xl bg-surface-base border border-wine-100 text-center text-xs text-wine-600">
              Belum ada paket media partner aktif di database.
            </div>
          ) : (
            <div className="space-y-3">
              {packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="p-4 rounded-2xl border border-wine-100 bg-[#FCF8F6] space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif font-bold text-sm text-wine-950">{pkg.name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-wine-100 text-brand-burgundy">
                        {pkg.type}
                      </span>
                      {!pkg.active && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700">
                          Nonaktif
                        </span>
                      )}
                      {pkg.type === "Berbayar" && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            pkg.qris_image_url || qrisUrl
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {pkg.qris_image_url
                            ? "QRIS Khusus Paket"
                            : qrisUrl
                              ? "Pakai QRIS Default"
                              : "QRIS Belum Diunggah"}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-brand-burgundy font-mono mr-1">
                        {pkg.price === 0 ? "GRATIS" : `Rp ${pkg.price.toLocaleString("id-ID")}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditPkg(pkg)}
                        className="min-h-[34px] px-3 py-1 rounded-full border border-wine-200 bg-white text-wine-950 hover:border-brand-burgundy/40 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit Paket</span>
                      </button>
                      <button
                        type="button"
                        disabled={pkgBusy}
                        onClick={() => void handleDeletePkg(pkg.id, pkg.name)}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 transition-colors"
                        title="Hapus Paket"
                        aria-label={`Hapus paket ${pkg.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {pkg.benefits && pkg.benefits.length > 0 && (
                    <p className="text-xs text-wine-600">{pkg.benefits.join(" • ")}</p>
                  )}
                  {pkg.requirements && (
                    <p className="text-[11px] text-neutral-dark">Syarat: {pkg.requirements}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {/* QRIS Config Box */}
          <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4">
            <h3 className="font-display font-bold text-base text-wine-950 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-brand-burgundy" /> Rekening &amp; QRIS Resmi Medpart
            </h3>

            <FileUploadField
              category="medpart_qris"
              entityId="medpart-qris"
              label="Gambar Barcode QRIS Pembayaran Medpart (Maks 5 MB → dikompres ≤ 1 MB, R2 Public)"
              accept="image/jpeg,image/png,image/webp"
              previewUrl={qrisUrl || null}
              onUploaded={(res) => {
                setQrisKey(res.objectKey);
                setQrisUrl(res.publicUrl || "");
              }}
            />

            <div className="space-y-1.5 text-xs">
              <label className="font-bold text-wine-900">Informasi Rekening / Catatan Pembayaran</label>
              <input
                type="text"
                placeholder="Contoh: Bank Mandiri a.n. Bendahara HIPMI PT Telkom"
                value={bankInfo}
                onChange={(e) => setBankInfo(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-wine-200 text-wine-900"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-brand-burgundy hover:bg-wine-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs transition-all"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "Menyimpan..." : "Simpan Konfigurasi QRIS"}</span>
            </button>
          </div>
        </form>

        {/* Modal Tambah / Edit Paket Media Partner */}
        <EditorialModal
          isOpen={Boolean(pkgEditingId)}
          onClose={() => setPkgEditingId(null)}
          badge="Master Paket Media Partner"
          title={pkgEditingId === "new" ? "Tambah Paket Media Partner Baru" : "Edit Paket Media Partner"}
          subtitle="Kelola tarif, manfaat publikasi, syarat pengajuan, dan QRIS pembayaran untuk paket ini."
          maxWidth="md"
          footer={
            <>
              <button
                type="button"
                onClick={() => setPkgEditingId(null)}
                className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={pkgBusy || !pkgName.trim()}
                form="medpart-package-crud-form"
                className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
              >
                {pkgBusy ? "Menyimpan..." : "Simpan Paket"}
              </button>
            </>
          }
        >
          <form
            id="medpart-package-crud-form"
            onSubmit={(e) => void handleSavePkg(e)}
            className="space-y-3.5 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="font-semibold text-wine-950">Nama Paket *</label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Paket Gold / Paket Komunitas"
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Tipe Paket</label>
                <select
                  value={pkgType}
                  onChange={(e) => setPkgType(e.target.value as "Gratis" | "Berbayar")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
                >
                  <option value="Gratis">Gratis</option>
                  <option value="Berbayar">Berbayar</option>
                </select>
              </div>
            </div>

            {pkgType === "Berbayar" && (
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Harga Paket (Rp) *</label>
                <input
                  type="number"
                  min={0}
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(Number(e.target.value))}
                  placeholder="Harga (Rp)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white font-mono text-wine-950"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Manfaat Publikasi (pisahkan dengan koma)</label>
              <input
                type="text"
                placeholder="Misal: IG Story 2x, IG Feed 1x, Logo di Poster"
                value={pkgBenefitsText}
                onChange={(e) => setPkgBenefitsText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Syarat &amp; Ketentuan (opsional)</label>
              <textarea
                rows={2}
                placeholder="Contoh: Follow @hipmitelkom dan kirim materi H-3..."
                value={pkgRequirements}
                onChange={(e) => setPkgRequirements(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950 resize-none"
              />
            </div>

            {pkgType === "Berbayar" && (
              <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-3">
                <FileUploadField
                  category="medpart_qris"
                  entityId={pkgEditingId && pkgEditingId !== "new" ? pkgEditingId : "medpart-pkg-new"}
                  label="QRIS Khusus Paket (Opsional — kosongkan untuk memakai QRIS Resmi Medpart Global)"
                  accept="image/jpeg,image/png,image/webp"
                  previewUrl={pkgQrisUrl || null}
                  onUploaded={(res) => {
                    setPkgQrisKey(res.objectKey);
                    setPkgQrisUrl(res.publicUrl || "");
                  }}
                />
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Catatan Rekening / Pembayaran Paket (opsional)</label>
                  <input
                    type="text"
                    placeholder="Kosongkan untuk memakai informasi rekening global di bawah"
                    value={pkgQrisNote}
                    onChange={(e) => setPkgQrisNote(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
                  />
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 font-semibold text-wine-900 pt-1">
              <input
                type="checkbox"
                checked={pkgActive}
                onChange={(e) => setPkgActive(e.target.checked)}
              />
              <span>Paket Aktif di Portal Publik</span>
            </label>
          </form>
        </EditorialModal>
      </div>
    </OrganizationShell>
  );
}
