"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useMockStore, mutateStore, addActivityHistory, addAuditEvent } from "@/lib/mock/store";
import { resolveUserPermissions } from "@/lib/auth/permission-resolver";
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
} from "lucide-react";

/**
 * WRK-10 Canonical Project Closure (Unified with WRK-05 Project 360):
 * - Operational flow: draft -> planned -> ongoing -> post_event -> archived (Kakom only)
 * - 3 Hard Blockers: (1) LPJ approved, (2) All project letters issued/completed/rejected, (3) All fund requests settled/rejected
 * - Soft Indicator (non-blocking): Task Board Done progress
 * - Final Status: archived (Read-Only workspace, permanent history & roster)
 */
export default function ProjectClosurePage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const { store, currentUser } = useMockStore();
  const permissions = resolveUserPermissions(currentUser, store);

  const project = store.projects.find((p) => p.id === projectId) || store.projects[0];
  const projectTasks = store.tasks.filter((t) => t.project_id === project?.id);
  const projectLPJ = store.lpjs.find((l) => l.project_id === project?.id);
  const projectLetters = store.correspondence.filter((c) => c.project_id === project?.id);
  const projectFunds = store.fund_requests.filter((f) => f.project_id === project?.id);

  const isOwnerKakom =
    permissions.isKakom &&
    (!permissions.managedCompartmentId ||
      permissions.managedCompartmentId === project?.compartment_id);

  // 3 Canonical Hard Blockers
  const isLpjApproved = projectLPJ?.status === "approved";
  const allLettersDone =
    projectLetters.length === 0 ||
    projectLetters.every((l) =>
      ["issued", "completed", "rejected", "archived"].includes(l.status)
    );
  const allFundsSettled =
    projectFunds.length === 0 ||
    projectFunds.every((f) => ["settled", "rejected"].includes(f.status));

  const canCloseProject = isOwnerKakom && isLpjApproved && allLettersDone && allFundsSettled;

  // Soft Indicator (non-blocking)
  const remainingTasksCount = projectTasks.filter((t) => t.status !== "Done").length;
  const allTasksDone = projectTasks.length === 0 || remainingTasksCount === 0;
  const isArchived = project.operational_status === "archived";

  const [feedback, setFeedback] = useState<string | null>(null);

  const handleCloseProject = () => {
    if (!canCloseProject || isArchived) return;

    mutateStore((draft) => {
      const p = draft.projects.find((item) => item.id === project.id);
      if (p) {
        p.operational_status = "archived";
        (p.managers || []).forEach((m) => {
          if (m.status === "active") m.status = "ended";
        });

        addActivityHistory(
          currentUser.name,
          "menutup & mengarsipkan program kerja secara resmi",
          p.name,
          "Penutupan Proker"
        );

        addAuditEvent(
          currentUser.id,
          currentUser.name,
          "CLOSE_AND_ARCHIVE_PROJECT",
          "Project",
          p.id,
          project.operational_status,
          "archived"
        );
      }
    });

    setFeedback(`Program kerja ${project.name} resmi ditutup & diarsipkan (Mode Read-Only)!`);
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

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-brand-burgundy/10 text-brand-burgundy">
            Screen ID: WRK-10
          </span>
          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-wine-950/5 text-neutral-light">
            Checklist Penutupan Kanonik
          </span>
        </div>
        <h1 className="font-serif text-3xl font-bold text-wine-950">
          Penutupan &amp; Arsip Proker: {project.name}
        </h1>
        <p className="text-xs text-neutral-dark">
          Validasi 3 syarat wajib (LPJ Approved, Surat Tuntas, Dana Settled) oleh Kepala Kompartemen sebelum Proker dikunci ke status Arsip (`archived`).
        </p>
      </div>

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
            Penutupan &amp; pengarsipan resmi program kerja merupakan kewenangan eksklusif <strong>Kepala Kompartemen</strong> pemilik unit.
          </span>
        </div>
      )}

      {/* Status Banner */}
      <div
        className={`p-6 rounded-3xl border shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isArchived
            ? "bg-emerald-50 border-emerald-300 text-emerald-950"
            : "bg-surface-card border-wine-950/10 text-wine-950"
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              isArchived ? "bg-emerald-200 text-emerald-800" : "bg-brand-burgundy/10 text-brand-burgundy"
            }`}
          >
            {isArchived ? <Lock className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
          </div>
          <div>
            <span className="text-[10px] font-mono font-bold uppercase block">
              Status Operasional Proker
            </span>
            <strong className="font-serif text-xl block">
              {statusInfo.label} ({project.operational_status})
            </strong>
          </div>
        </div>

        {!isArchived && isOwnerKakom && (
          <button
            type="button"
            disabled={!canCloseProject}
            onClick={handleCloseProject}
            className="px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md transition-all flex items-center gap-2"
          >
            <Archive className="w-4 h-4" />
            <span>Tutup &amp; Arsipkan Proker</span>
          </button>
        )}
      </div>

      {/* 3 Hard Blocker Requirements */}
      <div className="p-6 sm:p-8 rounded-3xl bg-surface-card border border-wine-950/10 shadow-lg space-y-6">
        <h2 className="font-serif text-lg font-bold text-wine-950">
          3 Syarat Wajib Penutupan Program Kerja (Hard Blocker)
        </h2>

        <div className="space-y-3.5 text-xs">
          <div className="p-4 rounded-2xl bg-surface-ivory border border-wine-950/10 flex items-start gap-3.5">
            {isLpjApproved ? (
              <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Square className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <strong className="text-wine-950 font-serif text-sm block">
                1. LPJ 7-Bab Berstatus Approved
              </strong>
              <p className="text-neutral-dark">
                {isLpjApproved
                  ? "Dokumen LPJ proker telah resmi disetujui oleh Reviewer LPJ."
                  : `Syarat belum terpenuhi (Status LPJ saat ini: ${projectLPJ?.status || "Belum dibuat"}).`}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-ivory border border-wine-950/10 flex items-start gap-3.5">
            {allLettersDone ? (
              <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Square className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <strong className="text-wine-950 font-serif text-sm block">
                2. Seluruh Pengajuan Surat Proker Tuntas (`issued` / `completed` / `rejected`)
              </strong>
              <p className="text-neutral-dark">
                {allLettersDone
                  ? `Seluruh ${projectLetters.length} surat proker telah tuntas.`
                  : "Masih terdapat pengajuan surat yang belum selesai diproses Sekum."}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-ivory border border-wine-950/10 flex items-start gap-3.5">
            {allFundsSettled ? (
              <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Square className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <strong className="text-wine-950 font-serif text-sm block">
                3. Seluruh Pengajuan Dana Proker Berstatus `settled` / `rejected`
              </strong>
              <p className="text-neutral-dark">
                {allFundsSettled
                  ? `Seluruh ${projectFunds.length} pengajuan dana proker telah dituntaskan Bendum.`
                  : "Masih terdapat pengajuan dana yang belum ditandai tuntas (settled) oleh Bendum."}
              </p>
            </div>
          </div>
        </div>

        {/* Soft Indicator: Task Board */}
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
