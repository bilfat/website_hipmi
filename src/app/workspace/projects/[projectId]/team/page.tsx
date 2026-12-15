"use client";

import { use, useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { sortProjectRosterByHierarchy } from "@/lib/project-roster";
import {
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import {
  ArrowLeft,
  UserPlus,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { RosterMember } from "@/types/domain";

export default function ProjectTeamRosterPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const { store, currentUser, permissions, patchPayload } = useAppData();

  const project = store.projects.find((p) => p.id === projectId);
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState(store.users[0]?.id || "");
  const [roleTitle, setRoleTitle] = useState("Staff Divisi");
  const [accessLevel, setAccessLevel] = useState<"Manager" | "Member">("Member");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRoster = useCallback(async () => {
    if (!project?.id) return;
    try {
      const res = await apiFetch<{ roster: RosterMember[] }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/roster`,
      );
      setRoster(sortProjectRosterByHierarchy(res.roster));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat daftar panitia.");
    }
  }, [project?.id]);

  const sortedRoster = useMemo(() => sortProjectRosterByHierarchy(roster), [roster]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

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
  const isAssignedManager = Boolean(permissions?.managedProjectIds.includes(project.id));
  const canManageRoster =
    (isOwnerKakom || isAssignedManager) && project.operational_status !== "archived";

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRoster) return;
    const user = store.users.find((u) => u.id === selectedUserId);
    if (!user) return;
    setErrorMsg(null);

    try {
      const res = await apiFetch<{ member: RosterMember }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/roster`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            user_id: user.id,
            name: user.name,
            nim: user.nim || null,
            role_title: roleTitle.trim(),
            access_level: accessLevel,
            is_cadre: user.cadre_status === "verified",
          },
        },
      );
      setRoster((curr) => upsertEntityInSlice(curr, res.member));
      patchPayload((prev) => ({
        ...prev,
        projectRoster: upsertEntityInSlice(prev.projectRoster, res.member),
      }));
      setFeedback(`Anggota ${user.name} berhasil ditambahkan ke tim!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menambahkan anggota tim.");
    }
  };

  const handleRemoveMember = async (rosterId: string) => {
    if (!canManageRoster) return;
    if (!window.confirm("Keluarkan anggota ini dari kepanitiaan?")) return;
    setErrorMsg(null);

    try {
      await apiFetch(
        `/api/v1/projects/${encodeURIComponent(project.id)}/roster/${encodeURIComponent(rosterId)}`,
        { method: "DELETE", skipGlobalMutationEvent: true },
      );
      setRoster((curr) => removeEntityFromSlice(curr, rosterId));
      patchPayload((prev) => ({
        ...prev,
        projectRoster: removeEntityFromSlice(prev.projectRoster, rosterId),
      }));
      setFeedback("Anggota tim berhasil dikeluarkan dari roster.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengeluarkan anggota tim.");
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <Link
        href={`/workspace/projects/${project.id}`}
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Overview {project.name}</span>
      </Link>

      <section className="p-6 sm:p-7 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_8px_28px_rgba(61,15,22,0.04)] space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-[#F8EFF1] border border-[#E8CFD4] text-brand-burgundy">
            Tim Pelaksana
          </span>
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">
          Roster Tim Pelaksana: {project.name}
        </h1>
        <p className="text-xs text-neutral-dark leading-relaxed">
          Pengelolaan susunan kepanitiaan, hierarki wewenang, dan delegasi tugas anggota.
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

      {canManageRoster && currentUser && (
        <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_8px_28px_rgba(61,15,22,0.04)] space-y-4">
          <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-brand-burgundy" />
            <span>Tambah Anggota ke Tim</span>
          </h2>

          <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Pilih Pengguna</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-wine-950"
              >
                {store.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} {u.nim ? `(${u.nim})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Titel Peran / Divisi</label>
              <input
                type="text"
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Contoh: Koordinator Logistik"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Tingkat Akses</label>
              <select
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value as "Manager" | "Member")}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-wine-950"
              >
                <option value="Member">Member (Pelaksana)</option>
                <option value="Manager">Manager (Pimpinan Tim)</option>
              </select>
            </div>

            <div className="sm:col-span-3 flex justify-end pt-2">
              <button
                type="submit"
                className="min-h-[42px] px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tambahkan ke Roster</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_8px_28px_rgba(61,15,22,0.04)] space-y-4">
        <h2 className="font-serif text-lg font-bold text-wine-950">
          Daftar Anggota Tim ({roster.length})
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[#E7DDD5] text-[#5C5350] font-mono uppercase text-[10px]">
                <th className="py-2.5 px-3">Nama Anggota</th>
                <th className="py-2.5 px-3">NIM</th>
                <th className="py-2.5 px-3">Titel Jabatan</th>
                <th className="py-2.5 px-3">Tingkat Akses</th>
                <th className="py-2.5 px-3">Status Kader</th>
                {canManageRoster && <th className="py-2.5 px-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7E1]">
              {sortedRoster.map((r) => (
                <tr key={r.id} className="hover:bg-[#FAF6F3] transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-wine-950">{r.name}</td>
                  <td className="py-2.5 px-3 font-mono text-neutral-dark">{r.nim || "-"}</td>
                  <td className="py-2.5 px-3 font-serif font-medium text-brand-burgundy">
                    {r.role_title}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-mono text-[10px] bg-[#FAF6F3] px-2 py-0.5 rounded border border-[#E7DDD5]">
                      {r.access_level}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded ${
                        r.is_cadre
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-neutral-100 text-neutral-700"
                      }`}
                    >
                      {r.is_cadre ? "Kader" : "Anggota"}
                    </span>
                  </td>
                  {canManageRoster && (
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRemoveMember(r.id)}
                        className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-xl text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Hapus Anggota"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
