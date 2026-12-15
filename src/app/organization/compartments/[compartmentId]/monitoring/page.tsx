"use client";

import { use } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { PROJECT_STATUS_LABELS } from "@/lib/personal/labels";
import {
  ArrowLeft,
  Users,
  FolderKanban,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";

export default function CompartmentMonitoringPage({
  params,
}: {
  params: Promise<{ compartmentId: string }>;
}) {
  const { compartmentId } = use(params);
  const { store } = useAppData();

  const comp = store.compartments.find((c) => c.id === compartmentId) || store.compartments[0];
  const field = store.fields.find((f) => f.id === comp?.field_id);
  const compProjects = store.projects.filter((p) => p.compartment_id === comp?.id);

  if (!comp) {
    return (
      <OrganizationShell>
        <div className="max-w-xl mx-auto py-20 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto" />
          <h1 className="font-serif text-2xl font-bold text-wine-950">
            Kompartemen Tidak Ditemukan
          </h1>
          <Link
            href="/organization/structure"
            className="inline-block px-6 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
          >
            Kembali ke Struktur
          </Link>
        </div>
      </OrganizationShell>
    );
  }

  return (
    <OrganizationShell>
      <div className="space-y-8 pb-16">
        {/* Navigation Breadcrumb */}
        <Link
          href={`/organization/fields/${field?.id || "field-internal"}/monitoring`}
          className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Monitoring {field?.name || "Bidang"}</span>
        </Link>

        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-wine-950/5 text-neutral-light">
                Monitoring Kompartemen
              </span>
            </div>
            <h1 className="font-serif text-3xl font-bold text-wine-950">
              Monitoring {comp.name}
            </h1>
            <p className="text-xs text-neutral-dark">
              Bidang Induk: <strong className="text-wine-950">{field?.name}</strong> • Pengawasan Operasional Unit
            </p>
          </div>

          <Link
            href={`/workspace/${comp.id}`}
            className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-md transition-all flex items-center gap-2 shrink-0 self-start sm:self-center"
          >
            <FolderKanban className="w-4 h-4" />
            <span>Buka Workspace Kompartemen</span>
          </Link>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5 text-xs">
          <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-0.5">
            <span className="text-[#5E524E] block uppercase font-mono text-[11px]">
              Total Program Kerja
            </span>
            <strong className="text-wine-950 font-serif text-lg sm:text-xl block">
              {compProjects.length} Proker
            </strong>
            <span className="text-[11px] text-[#5E524E]">Dikelola oleh kompartemen ini</span>
          </div>

          <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-0.5">
            <span className="text-[#5E524E] block uppercase font-mono text-[11px]">
              Bidang Koordinasi
            </span>
            <strong className="text-brand-burgundy font-serif text-base sm:text-lg block truncate">
              {field?.name || "Bidang"}
            </strong>
            <span className="text-[11px] text-[#5E524E]">Struktur Pelaporan</span>
          </div>

          <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-0.5">
            <span className="text-[#5E524E] block uppercase font-mono text-[11px]">
              Status Operasional
            </span>
            <strong className="text-emerald-700 font-serif text-lg sm:text-xl block">
              Aktif
            </strong>
            <span className="text-[11px] text-[#5E524E]">Periode Arthakarsa</span>
          </div>
        </div>

        {/* Prokers Table */}
        <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3.5">
          <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-brand-burgundy" />
            <span>Program Kerja Kompartemen ({compProjects.length})</span>
          </h2>

          {compProjects.length > 0 ? (
            <div className="overflow-x-auto rounded-2xl border border-[#E7DDD5]">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5C5350] font-bold">
                    <th className="py-3 px-4 w-12">No</th>
                    <th className="py-3 px-4">Program Kerja</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Pengelola &amp; Roster</th>
                    <th className="py-3 px-4">Lokasi &amp; Target</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE7E1] text-xs bg-white">
                  {compProjects.map((p, idx) => {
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
                        <td className="py-3 px-4 font-mono text-[#6B6260]">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <strong className="text-wine-950 font-serif text-sm block">
                            {p.name}
                          </strong>
                          <p className="text-[11px] text-neutral-dark line-clamp-1 max-w-xs">
                            {p.description}
                          </p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${statusInfo.tone}`}
                          >
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-wine-950 block">{managerName}</span>
                          <Link
                            href={`/workspace/projects/${p.id}?tab=roster`}
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-brand-burgundy hover:underline mt-0.5"
                          >
                            <Users className="w-3 h-3" /> {rosterCount} Anggota
                          </Link>
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-[11px] font-mono text-wine-950 block">
                            {p.main_event_date || p.target_date || "-"}
                          </span>
                          <span className="text-[11px] text-neutral-dark truncate block max-w-[180px]">
                            {p.location || "-"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <Link
                            href={`/workspace/projects/${p.id}`}
                            className="min-h-[34px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold text-[11px] transition-colors inline-flex items-center gap-1"
                          >
                            <span>Masuk Workspace Proker</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 rounded-2xl bg-surface-ivory border border-dashed border-[#E2D7D0] text-center text-xs text-neutral-dark">
              Belum ada program kerja di kompartemen ini.
            </div>
          )}
        </div>
      </div>
    </OrganizationShell>
  );
}
