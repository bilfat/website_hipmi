"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFundRequestFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import {
  DollarSign,
  ChevronLeft,
  Plus,
  Trash2,
  Save,
  Send,
  Link2,
  CheckCircle2,
  Info
} from "lucide-react";

function FundRequestFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") || "create";
  const recordId = searchParams.get("recordId");

  const { store, patchPayload } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  const existing = recordId ? store.fund_requests.find((r) => r.id === recordId) : null;

  const [formData, setFormData] = useState({
    purpose: existing?.purpose || "",
    unit_name: existing?.unit_name || (store.projects[0]?.name || "Unit Organisasi"),
    project_id: existing?.project_id || (store.projects[0]?.id || ""),
    proposal_url: existing?.proposal_url || "",
  });

  const [items, setItems] = useState<{ description: string; amount: number }[]>(
    existing?.items && existing.items.length > 0
      ? existing.items
      : [{ description: "", amount: 0 }]
  );

  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const totalAmount = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const addItemRow = () => {
    setItems([...items, { description: "", amount: 100000 }]);
  };

  const removeItemRow = (idx: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const updateItem = (idx: number, field: "description" | "amount", value: any) => {
    const updated = [...items];
    updated[idx] = { ...updated[idx], [field]: value };
    setItems(updated);
  };

  const handleSubmit = async (actionStatus: "draft" | "submitted") => {
    if (!formData.purpose.trim()) {
      alert("Mohon isi tujuan pengajuan dana.");
      return;
    }

    const validItems = items
      .map((item) => ({
        description: item.description.trim(),
        amount: Math.round(Number(item.amount) || 0),
      }))
      .filter((item) => item.description.length > 0 && item.amount > 0);

    if (validItems.length === 0) {
      alert("Minimal harus ada 1 rincian pos RAB dengan uraian dan nominal lebih dari 0.");
      return;
    }

    try {
      if (mode === "edit" && recordId) {
        const res = await apiFetch<{ request: Record<string, unknown> }>(
          `/api/v1/finance/fund-requests/${encodeURIComponent(recordId)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              action: "resubmit",
              unit_name: formData.unit_name,
              purpose: formData.purpose.trim(),
              items: validItems,
              proposal_external_url: formData.proposal_url.trim() || null,
              status: actionStatus,
            },
          },
        );
        patchPayload((prev) => ({
          ...prev,
          fundRequests: upsertEntityInSlice(
            prev.fundRequests,
            normalizeFundRequestFromApi(
              res.request,
              prev.fundRequests.find((r) => r.id === recordId),
            ),
          ),
        }));
      } else {
        const res = await apiFetch<{ request: Record<string, unknown> }>(
          "/api/v1/finance/fund-requests",
          {
            method: "POST",
            skipGlobalMutationEvent: true,
            body: {
              cabinet_id: activeCab?.id,
              project_id: formData.project_id || null,
              unit_name: formData.unit_name,
              purpose: formData.purpose.trim(),
              items: validItems,
              proposal_external_url: formData.proposal_url.trim() || null,
              status: actionStatus,
            },
          },
        );
        patchPayload((prev) => ({
          ...prev,
          fundRequests: upsertEntityInSlice(
            prev.fundRequests,
            normalizeFundRequestFromApi(res.request),
            "prepend",
          ),
        }));
      }
      setStatusNotice(
        actionStatus === "submitted"
          ? "Pengajuan dana berhasil disubmit langsung ke Bendahara Umum! Mengalihkan..."
          : "Draft pengajuan dana berhasil disimpan!"
      );
      setTimeout(() => router.push("/organization/finance/requests"), 600);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan pengajuan dana.");
    }
  };

  return (
    <OrganizationShell>
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center justify-between border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href="/organization/finance/requests"
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> Pengajuan Dana
              </Link>
            </div>
            <h1 className="text-2xl font-display font-bold text-wine-950">
              {mode === "edit" ? "Edit Pengajuan Dana" : "Form Pengajuan Anggaran & RAB"}
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Pengajuan pencairan anggaran kegiatan dengan rincian pos RAB langsung ke Bendahara Umum.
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

        {/* Direct submit to Bendum notice */}
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-950">Kewenangan Direct Submit Bendum</p>
            <p className="text-amber-800 text-xs mt-0.5">
              Sesuai aturan PRD v1.1, staf berizin dapat mengajukan proposal anggaran langsung ke Bendahara Umum tanpa persetujuan bertingkat tambahan dari Ketua Kompartemen.
            </p>
          </div>
        </div>

        {statusNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{statusNotice}</span>
          </div>
        )}

        <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-6">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              Tujuan / Nama Kegiatan Pengajuan Dana *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Pengadaan Logistik & Panggung HIPMI Business Expo 2026"
              value={formData.purpose}
              onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
              className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Unit Pengaju *
              </label>
              <input
                type="text"
                required
                value={formData.unit_name}
                onChange={(e) => setFormData({ ...formData, unit_name: e.target.value })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
                Tautkan ke Program Kerja
              </label>
              <select
                value={formData.project_id}
                onChange={(e) => setFormData({ ...formData, project_id: e.target.value })}
                className="w-full text-sm px-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-wine-900 bg-white"
              >
                <option value="">(Pengajuan Operasional Umum - Tanpa Proker)</option>
                {store.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-wine-900 uppercase tracking-wider">
              URL Tautan Proposal / Dokumen RAB (Spreadsheet / Drive) *
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-wine-400 absolute left-3.5 top-3" />
              <input
                type="url"
                required
                placeholder="https://docs.google.com/spreadsheets/d/..."
                value={formData.proposal_url}
                onChange={(e) => setFormData({ ...formData, proposal_url: e.target.value })}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-sm text-wine-900"
              />
            </div>
          </div>

          {/* Itemized Budget Breakdown Table */}
          <div className="p-4 rounded-xl bg-surface-base border border-wine-100 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-wine-950">
                Rincian Item Anggaran Kebutuhan (RAB)
              </h3>
              <button
                type="button"
                onClick={addItemRow}
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Baris Item
              </button>
            </div>

            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Uraian kebutuhan / item biaya..."
                    value={item.description}
                    onChange={(e) => updateItem(idx, "description", e.target.value)}
                    className="flex-1 text-xs px-3 py-2 rounded-lg border border-wine-200 bg-white text-wine-900"
                  />
                  <div className="w-36 relative">
                    <span className="text-[10px] text-wine-400 absolute left-2.5 top-2.5">Rp</span>
                    <input
                      type="number"
                      required
                      min={0}
                      step={1000}
                      value={item.amount}
                      onChange={(e) => updateItem(idx, "amount", Number(e.target.value))}
                      className="w-full pl-7 pr-3 py-2 rounded-lg border border-wine-200 bg-white text-xs font-mono font-bold text-wine-900 text-right"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItemRow(idx)}
                    disabled={items.length <= 1}
                    className="p-2 rounded-lg text-wine-400 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Total calculation row */}
            <div className="pt-3 border-t border-wine-200 flex items-center justify-between text-xs sm:text-sm font-bold">
              <span className="text-wine-800">Total Anggaran Diajukan:</span>
              <span className="font-mono text-base text-brand-burgundy">
                Rp {totalAmount.toLocaleString("id-ID")}
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="pt-4 border-t border-wine-100 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => handleSubmit("draft")}
              className="px-4 py-2.5 rounded-xl border border-wine-200 hover:bg-wine-50 text-wine-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
            >
              <Save className="w-4 h-4" />
              Simpan Draft
            </button>
            <button
              type="button"
              onClick={() => handleSubmit("submitted")}
              className="px-5 py-2.5 rounded-xl bg-brand-burgundy hover:bg-wine-900 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition-all"
            >
              <Send className="w-4 h-4" />
              Submit Langsung ke Bendum
            </button>
          </div>
        </div>
      </div>
    </OrganizationShell>
  );
}

export default function FundRequestFormPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-wine-600">Memuat formulir pengajuan dana...</div>}>
      <FundRequestFormContent />
    </Suspense>
  );
}
