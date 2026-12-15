"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { PROJECT_STATUS_LABELS } from "@/lib/personal/labels";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lock,
  CheckSquare,
  Square,
  Info,
  AlertCircle,
} from "lucide-react";

interface ClosureReadinessResponse {
  ready: boolean;
  blockers: string[];
  warnings: string[];
  summary: {
    lpj_status: string | null;
    lpj_approved: boolean;
    total_letters: number;
    blocking_letters_count: number;
    total_fund_requests: number;
    blocking_fund_requests_count: number;
    total_tasks: number;
    incomplete_tasks_count: number;
  };
}

export default function ProjectClosurePage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const { store, permissions, patchPayload } = useAppData();

  const project = store.projects.find((p) => p.id === projectId);
  const [readiness, setReadiness] = useState<ClosureReadinessResponse | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  const loadReadiness = useCallback(async () => {
    if (!project?.id) return;
    try {
      const data = await apiFetch<ClosureReadinessResponse>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/closure-readiness`,
      );
      setReadiness(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memeriksa kesiapan arsip.");
    }
  }, [project?.id]);

  useEffect(() => {
    void loadReadiness();
  }, [loadReadiness]);

  if (!project) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center text-xs text-neutral-dark">
        Program kerja tidak ditemukan.
      </div>
    );
  }

  const isOwnerKakom =
    Boolean(permissions?.isKakom) &&
    Boolean(permissions?.managedCompartmentIds.includes(project.compartment_id));

  const isArchived = project.operational_status === "archived";
  const isLpjApproved = readiness?.summary.lpj_approved ?? false;
  const allLettersDone = (readiness?.summary.blocking_letters_count ?? 1) === 0;
  const allFundsSettled = (readiness?.summary.blocking_fund_requests_count ?? 1) === 0;
  const remainingTasksCount = readiness?.summary.incomplete_tasks_count ?? 0;
  const allTasksDone = remainingTasksCount === 0;
  const canCloseProject = isOwnerKakom && Boolean(readiness?.ready) && !isArchived;

  const handleCloseProject = async () => {
    if (!canCloseProject) return;
    const confirmed = window.confirm(
      `Tutup & arsipkan program kerja "${project.name}"? Setelah diarsipkan, workspace akan dikunci menjadi Read-Only.`,
    );
    if (!confirmed) return;

    setIsClosing(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/v1/projects/${encodeURIComponent(project.id)}/archive`, {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: { confirmation: "ARSIPKAN" },
      });
      patchPayload(
        (prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === project.id ? { ...p, operational_status: "archived" } : p,
          ),
        }),
        { touchesPublicSlice: true },
      );
      setFeedback(`Program kerja ${project.name} resmi ditutup & diarsipkan (Mode Read-Only)!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menutup program kerja.");
    } finally {
      setIsClosing(false);
    }
  };

  const statusInfo =
    PROJECT_STATUS_LABELS[project.operational_status] || PROJECT_STATUS_LABELS.ongoing;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      <Link
        href={`/workspace/projects/${project.id}`}
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Overview {project.name}</span>
      </Link>

      <section className="space-y-1 pb-3 border-b border-[#EDE4DF]">
        <div className="flex items-center gap-2">
          <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-[#F8EFF1] border border-[#E8CFD4] text-brand-burgundy">
            Checklist Penutupan Kanonik
          </span>
        </div>
        <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950">
          Penutupan &amp; Arsip Proker: {project.name}
        </h1>
        <p className="text-xs text-[#5E524E] leading-relaxed">
          Validasi 3 syarat wajib (LPJ Approved, Surat Tuntas, Dana Settled) oleh Kepala Kompartemen sebelum Proker dikunci ke status Arsip (archived).
        </p>
      </section>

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

      {!isOwnerKakom && !isArchived && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Penutupan &amp; pengarsipan resmi program kerja merupakan kewenangan eksklusif{" "}
            <strong>Kepala Kompartemen</strong> pemilik unit.
          </span>
        </div>
      )}

      <div
        className={`p-3.5 sm:p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isArchived
            ? "bg-[#F4FAF6] border-[#C8E0D4] text-emerald-950"
            : "bg-white border-[#E6DCD6] text-wine-950"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              isArchived
                ? "bg-emerald-200 text-emerald-800"
                : "bg-brand-burgundy/10 text-brand-burgundy"
            }`}
          >
            {isArchived ? <Lock className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          </div>
          <div>
            <span className="text-[11px] font-mono font-bold uppercase block text-[#5E524E]">
              Status Operasional Proker
            </span>
            <strong className="font-serif text-base sm:text-lg block">
              {statusInfo.label} ({project.operational_status})
            </strong>
          </div>
        </div>

        {!isArchived && isOwnerKakom && (
          <button
            type="button"
            disabled={!canCloseProject || isClosing}
            onClick={() => void handleCloseProject()}
            className="min-h-[38px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
          >
            <Archive className="w-4 h-4" />
            <span>{isClosing ? "Mengarsipkan..." : "Tutup & Arsipkan Proker"}</span>
          </button>
        )}
      </div>

      <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-4">
        <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950">
          3 Syarat Wajib Penutupan Program Kerja (Hard Blocker)
        </h2>

        <div className="divide-y divide-[#EDE4DF] text-xs">
          <div className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
            {isLpjApproved ? (
              <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Square className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <strong className="text-wine-950 font-serif text-sm block">
                1. LPJ 7-Bab Berstatus Approved
              </strong>
              <p className="text-[#5E524E]">
                {isLpjApproved
                  ? "Dokumen LPJ proker telah resmi disetujui oleh Reviewer LPJ."
                  : `Syarat belum terpenuhi (Status LPJ saat ini: ${readiness?.summary.lpj_status || "Belum dibuat"}).`}
              </p>
            </div>
          </div>

          <div className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
            {allLettersDone ? (
              <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Square className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <strong className="text-wine-950 font-serif text-sm block">
                2. Seluruh Pengajuan Surat Proker Tuntas (completed / rejected)
              </strong>
              <p className="text-[#5E524E]">
                {allLettersDone
                  ? `Seluruh ${readiness?.summary.total_letters ?? 0} surat proker telah tuntas.`
                  : `${readiness?.summary.blocking_letters_count} pengajuan surat belum selesai diproses Sekum.`}
              </p>
            </div>
          </div>

          <div className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
            {allFundsSettled ? (
              <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Square className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <strong className="text-wine-950 font-serif text-sm block">
                3. Administrasi Keuangan Proker Bersih
              </strong>
              <p className="text-neutral-dark">
                {allFundsSettled
                  ? readiness?.summary.total_fund_requests
                    ? `Seluruh ${readiness.summary.total_fund_requests} catatan RAB lama telah dituntaskan.`
                    : "Menggunakan Buku Kas Mandiri Proker (tanpa tanggungan pengajuan dana tertunda)."
                  : `${readiness?.summary.blocking_fund_requests_count} tanggungan pencairan lama belum berstatus settled.`}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-wine-950/10 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-wine-950">
            <Info className="w-4 h-4 text-amber-600" />
            <span>Indikator Lunak (Peringatan Non-Blocker)</span>
          </div>
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-start gap-3">
            {allTasksDone ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div>
              <strong className="text-wine-950 block">Status Task Board Tim</strong>
              <p className="text-neutral-dark">
                {allTasksDone
                  ? "Seluruh item pada Task Board berstatus Done."
                  : `Masih terdapat ${remainingTasksCount} tugas yang belum Done (tidak memblokir pengarsipan jika 3 syarat wajib terpenuhi).`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
