"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import type { BootstrapProjectManager } from "@/types/bootstrap";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { buildProjectManagerBlockedMap } from "@/lib/assignment-eligibility";
import { User } from "@/types/domain";
import {
  ArrowLeft,
  CheckCircle2,
  UserMinus,
  ShieldCheck,
  Eye,
  AlertCircle,
} from "lucide-react";

interface ManagerRow {
  id: string;
  project_id: string;
  user_id: string;
  assigned_by: string;
  status: string;
  assigned_at: string;
  ended_at: string | null;
}

export default function ProjectManagersPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const { store, currentUser, permissions, patchPayload, refreshMeOnly } = useAppData();

  const project = store.projects.find((p) => p.id === projectId);
  const [managers, setManagers] = useState<ManagerRow[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const loadManagers = useCallback(async () => {
    if (!project?.id) return;
    try {
      const res = await apiFetch<{ managers: ManagerRow[] }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/managers`,
      );
      setManagers(res.managers);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat pengelola proker.");
    }
  }, [project?.id]);

  useEffect(() => {
    void loadManagers();
  }, [loadManagers]);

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

  const activeManagers = managers.filter((m) => m.status === "active");

  const handleAssignManager = async (candidate: User) => {
    if (!isOwnerKakom) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ manager: BootstrapProjectManager }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/managers`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: { user_id: candidate.id },
        },
      );
      const detail = await apiFetch<{ roster: typeof store.roster }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}`,
      );
      setManagers((curr) => upsertEntityInSlice(curr, res.manager));
      patchPayload((prev) => ({
        ...prev,
        projectManagers: upsertEntityInSlice(prev.projectManagers, res.manager),
        projectRoster: [
          ...prev.projectRoster.filter((r) => r.project_id !== project.id),
          ...detail.roster,
        ],
      }));
      if (candidate.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setFeedback(
        `${candidate.name} (NIM: ${candidate.nim || "-"}) resmi ditunjuk sebagai Pengelola Proker.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menunjuk pengelola proker.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevokeManager = async (managerId: string) => {
    if (!isOwnerKakom) return;
    if (!window.confirm("Cabut hak Pengelola Proker ini?")) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ manager: BootstrapProjectManager }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/managers`,
        {
          method: "DELETE",
          skipGlobalMutationEvent: true,
          body: { manager_id: managerId },
        },
      );
      setManagers((curr) => upsertEntityInSlice(curr, res.manager));
      patchPayload((prev) => ({
        ...prev,
        projectManagers: upsertEntityInSlice(prev.projectManagers, res.manager),
      }));
      if (res.manager?.user_id === currentUser?.id) {
        await refreshMeOnly();
      }
      setFeedback("Hak Pengelola Proker berhasil dicabut.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mencabut pengelola proker.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      <div className="space-y-1">
        <Link
          href={`/workspace/projects/${project.id}`}
          className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke {project.name}</span>
        </Link>
        <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold block pt-1">
          Kewenangan Kepala Kompartemen
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
          Pengelola Proker: {project.name}
        </h1>
        <p className="text-xs text-neutral-dark">
          Cari kader berdasarkan NIM atau nama akun untuk menunjuk atau mencabut hak Pengelola Proker.
        </p>
      </div>

      {!isOwnerKakom && (
        <div className="p-3.5 rounded-2xl bg-amber-50/85 border border-amber-200/90 text-xs text-amber-950 flex items-center gap-2">
          <Eye className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Mode Pemantauan — Hanya Kepala Kompartemen pemilik yang berwenang menunjuk atau mencabut Pengelola Proker.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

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

      <section className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3.5">
        <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-brand-burgundy" />
          <span>Pengelola Proker Aktif ({activeManagers.length})</span>
        </h2>

        {activeManagers.length > 0 ? (
          <div className="divide-y divide-[#EDE4DF] text-xs">
            {activeManagers.map((m) => {
              const u = store.users.find((usr) => usr.id === m.user_id);
              return (
                <div
                  key={m.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-brand-burgundy text-[#F5D6A8] text-xs font-bold flex items-center justify-center shrink-0">
                      {(u?.name || "M").charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <strong className="font-serif text-sm text-wine-950 block truncate">
                        {u?.name || m.user_id}
                      </strong>
                      <span className="text-[11px] font-mono text-brand-burgundy font-semibold block">
                        NIM: {u?.nim || "-"}
                      </span>
                      <span className="text-[11px] text-[#5E524E] block truncate">
                        {u?.email || "-"}
                      </span>
                    </div>
                  </div>
                  {isOwnerKakom && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRevokeManager(m.id)}
                      className="min-h-[36px] px-3 py-1 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-[11px] inline-flex items-center gap-1 shrink-0 disabled:opacity-40 cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>Cabut</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#5E524E] p-4 rounded-lg bg-[#FAF6F3] text-center">
            Belum ada Pengelola Proker aktif pada program kerja ini.
          </p>
        )}
      </section>

      {isOwnerKakom && (
        <section className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3.5">
          <div>
            <h2 className="font-serif text-lg font-bold text-wine-950">
              Cari &amp; Tunjuk Kader Terverifikasi berdasarkan NIM
            </h2>
            <p className="text-xs text-neutral-dark">
              Masukkan NIM atau nama kader; sistem langsung menampilkan identitas akun dan status verifikasi kadernya.
            </p>
          </div>
          <CadreNimLookup
            users={store.users}
            assignedUserIds={activeManagers.map((m) => m.user_id)}
            blockedReasonsByUserId={buildProjectManagerBlockedMap(
              store.cabinet_assignments,
              project.cabinet_id,
            )}
            mode="assign"
            onSelect={(candidate) => void handleAssignManager(candidate)}
          />
        </section>
      )}
    </div>
  );
}
