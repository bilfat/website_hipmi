"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { FileUploadField } from "@/components/shared/file-upload-field";
import {
  ChevronLeft,
  Save,
  QrCode,
  CheckCircle2,
  Share2,
} from "lucide-react";

export default function MedpartPackagesConfigPage() {
  const { data, refresh } = useAppData();

  const [qrisKey, setQrisKey] = useState("");
  const [qrisUrl, setQrisUrl] = useState("");
  const [bankInfo, setBankInfo] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const saved = data.cmsSettings?.medpart_config as Record<string, string> | undefined;
    if (saved) {
      setQrisKey(saved.qris_key || "");
      setQrisUrl(saved.qris_url || "");
      setBankInfo(saved.bank_info || "");
    }
  }, [data.cmsSettings]);

  const packages = data.medpartPackages;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/v1/cms/settings/medpart_config", {
        method: "PUT",
        body: {
          payload: {
            qris_key: qrisKey,
            qris_url: qrisUrl,
            bank_info: bankInfo,
          },
        },
      });
      await refresh();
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
                href="/organization/cms/medpart"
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

        <form onSubmit={handleSave} className="space-y-6">
          {/* Packages List from DB */}
          <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4">
            <h3 className="font-display font-bold text-base text-wine-950 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-brand-burgundy" />
              Daftar Paket Kerja Sama Media Partner
            </h3>

            {packages.length === 0 ? (
              <div className="p-6 rounded-xl bg-surface-base border border-wine-100 text-center text-xs text-wine-600">
                Belum ada paket media partner aktif di database.
              </div>
            ) : (
              <div className="space-y-3">
                {packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="p-4 rounded-xl border border-wine-100 bg-surface-base space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="font-bold text-sm text-wine-900">{pkg.name}</span>
                        <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-semibold bg-wine-100 text-brand-burgundy">
                          {pkg.type}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-brand-burgundy font-mono">
                          {pkg.price === 0 ? "GRATIS" : `Rp ${pkg.price.toLocaleString("id-ID")}`}
                        </span>
                      </div>
                    </div>

                    {pkg.benefits && pkg.benefits.length > 0 && (
                      <p className="text-xs text-wine-600">{pkg.benefits.join(" • ")}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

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
      </div>
    </OrganizationShell>
  );
}
