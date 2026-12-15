"use client";

import { use } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { PROJECT_STATUS_LABELS } from "@/lib/personal/labels";
import {
  FolderKanban,
  ArrowLeft,
  Plus,
  ChevronRight,
  Users,
} from "lucide-react";

export default function WorkspaceProjectsListPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = use(params);
  const { store } = useAppData();

  const field = store.fields.find((f) => f.id === workspaceId);
  const compartment = store.compartments.find((c) => c.id === workspaceId);
  const unit = field || compartment || store.compartments[0];

  const projects = store.projects.filter(
    (p) => p.compartment_id === workspaceId || p.field_id === workspaceId,
  );

  return (
    <div className="space-y-8 pb-16">
      <Link
        href={`/workspace/${workspaceId}`}
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Overview {unit?.name || "Workspace"}</span>
      </Link>

      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
              Daftar Proker
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">
            Program Kerja {unit?.name || "Unit"}
          </h1>
          <p className="text-xs text-neutral-dark">
            Seluruh inisiatif dan agenda kerja yang dikelola dalam naungan ruang kerja ini.
          </p>
        </div>

        <Link
          href={`/workspace/${workspaceId}/projects/form?mode=create`}
          className="min-h-[42px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-2 self-start sm:self-center shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Program Kerja Baru</span>
        </Link>
      </div>

      <div className="space-y-4">
        {projects.length > 0 ? (
          <div className="rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5C5350] font-bold">
                    <th className="py-3.5 px-4 w-12">No</th>
                    <th className="py-3.5 px-4">Program Kerja</th>
                    <th className="py-3.5 px-4">Status &amp; Publikasi</th>
                    <th className="py-3.5 px-4">Pengelola &amp; Tim</th>
                    <th className="py-3.5 px-4">Target &amp; Lokasi</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE7E1] text-xs">
                  {projects.map((p, idx) => {
                    const statusInfo =
                      PROJECT_STATUS_LABELS[p.operational_status] || PROJECT_STATUS_LABELS.ongoing;
                    const rosterCount = store.roster.filter((r) => r.project_id === p.id).length;
                    const activeManagers = (p.managers || []).filter((m) => m.status === "active");
                    const managerName =
                      activeManagers.length > 0
                        ? store.users.find((u) => u.id === activeManagers[0].user_id)?.name ||
                          p.lead_name ||
                          "Belum ditunjuk"
                        : p.lead_name || "Belum ditunjuk";

                    return (
                      <tr key={p.id} className="hover:bg-[#FAF6F3]/80 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-[#6B6260]">{idx + 1}</td>
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/workspace/projects/${p.id}`}
                            className="font-serif font-bold text-sm text-wine-950 hover:text-brand-burgundy block"
                          >
                            {p.name}
                          </Link>
                          <p className="text-[11px] text-neutral-dark line-clamp-1 max-w-xs">
                            {p.description}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${statusInfo.tone}`}
                            >
                              {statusInfo.label}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border ${
                                p.publication_status === "published"
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : "bg-stone-100 text-stone-700 border-stone-200"
                              }`}
                            >
                              {p.publication_status}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-medium text-wine-950 block">{managerName}</span>
                          <Link
                            href={`/workspace/projects/${p.id}?tab=roster`}
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-brand-burgundy hover:underline mt-0.5"
                          >
                            <Users className="w-3 h-3" /> {rosterCount} Anggota Roster
                          </Link>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-mono text-[11px] text-wine-950">
                            {p.main_event_date || p.target_date || "-"}
                          </div>
                          <div className="text-[11px] text-neutral-dark truncate max-w-[180px]">
                            {p.location || "-"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            href={`/workspace/projects/${p.id}`}
                            className="min-h-[36px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-[11px] font-semibold shadow-xs transition-all inline-flex items-center gap-1"
                          >
                            <span>Buka Proker</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-12 rounded-3xl bg-white border border-dashed border-[#D8CAC1] text-center space-y-3">
            <FolderKanban className="w-10 h-10 text-neutral-300 mx-auto" />
            <p className="text-xs text-neutral-dark">
              Belum ada program kerja yang dibuat dalam ruang kerja ini.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
