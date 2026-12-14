"use client";

import { use } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import {
  FolderKanban,
  ArrowLeft,
  Plus,
  ChevronRight,
  Calendar,
  MapPin,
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
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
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
          <div className="grid grid-cols-1 gap-4">
            {projects.map((p) => (
              <div
                key={p.id}
                className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] border-l-4 border-l-[#5A1722] shadow-[0_6px_20px_rgba(61,15,22,0.05)] hover:border-brand-burgundy/45 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#FDF7EE] border border-[#EAD5B7] text-[#7E4725]">
                      {p.operational_status}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                        p.publication_status === "published"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-stone-100 text-stone-700 border-stone-200"
                      }`}
                    >
                      {p.publication_status}
                    </span>
                  </div>

                  <h3 className="font-serif text-xl font-bold text-wine-950">{p.name}</h3>
                  <p className="text-xs text-neutral-dark line-clamp-2">{p.description}</p>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#5C5350] font-mono pt-1">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
                      <span>Target: {p.target_date || "-"}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#8C563E]" />
                      <span>Venue: {p.location}</span>
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <Link
                    href={`/workspace/projects/${p.id}`}
                    className="min-h-[42px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-1.5 w-full sm:w-auto"
                  >
                    <span>Masuk Workspace Proker</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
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
