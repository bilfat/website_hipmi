"use client";

import { use, useState, useEffect } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { ArrowLeft, Edit3, Save, CheckCircle2, AlertCircle } from "lucide-react";

export default function WorkspaceInformationPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = use(params);
  const { store, refresh } = useAppData();

  const field = store.fields.find((f) => f.id === workspaceId);
  const compartment = store.compartments.find((c) => c.id === workspaceId);
  const project = store.projects.find((p) => p.id === workspaceId);

  const contextType = field ? "Bidang" : compartment ? "Kompartemen" : "Program Kerja";
  const unit = field || compartment || project || store.compartments[0];

  const [description, setDescription] = useState(unit?.description || "");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (unit?.description !== undefined) {
      setDescription(unit.description);
    }
  }, [unit?.description]);

  if (!unit) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center text-xs text-neutral-dark">
        Ruang kerja tidak ditemukan.
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    setErrorMsg(null);

    try {
      if (field) {
        await apiFetch(
          `/api/v1/cabinets/${encodeURIComponent(field.cabinet_id)}/fields/${encodeURIComponent(field.id)}`,
          { method: "PATCH", body: { description: description.trim() } },
        );
      } else if (compartment) {
        await apiFetch(
          `/api/v1/cabinets/${encodeURIComponent(compartment.cabinet_id)}/compartments/${encodeURIComponent(compartment.id)}`,
          { method: "PATCH", body: { description: description.trim() } },
        );
      } else if (project) {
        await apiFetch(`/api/v1/projects/${encodeURIComponent(project.id)}`, {
          method: "PATCH",
          body: { description: description.trim() },
        });
      }
      await refresh();
      setFeedback("Profil ruang kerja berhasil disimpan!");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan profil ruang kerja.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      <Link
        href={`/workspace/${workspaceId}`}
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Overview Workspace</span>
      </Link>

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-brand-burgundy/10 text-brand-burgundy">
            Screen ID: WRK-02
          </span>
          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-wine-950/5 text-neutral-light">
            Informasi Workspace
          </span>
        </div>
        <h1 className="font-serif text-3xl font-bold text-wine-950">
          Profil Ruang Kerja: {unit.name}
        </h1>
        <p className="text-xs text-neutral-dark">
          Tipe Ruang Kerja: <strong className="text-wine-950">{contextType}</strong> • Tata kelola operasional
        </p>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedback && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="p-6 sm:p-8 rounded-3xl bg-surface-card border border-wine-950/10 shadow-lg space-y-6">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Deskripsi &amp; Tujuan Operasional Ruang Kerja</span>
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? "Menyimpan..." : "Simpan Perubahan"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
