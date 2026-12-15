"use client";

import { use } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ArrowLeft,
  FolderKanban,
  CheckCircle2,
  Clock,
  Calendar,
  User,
  ShieldCheck,
  Building,
  FileText,
  AlertTriangle
} from "lucide-react";

export default function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store, currentUser, isLoading } = useAppData();

  if (isLoading || !currentUser) {
    return <BrandLoader message="Memuat detail keterlibatan proker..." />;
  }

  const project = store.projects.find((p) => p.id === id);
  const compartment = store.compartments.find((c) => c.id === project?.compartment_id);
  const myRoster = store.roster.find(
    (r) => r.project_id === project?.id && r.user_id === currentUser.id
  );

  const projectTasks = store.tasks.filter((t) => t.project_id === project?.id);

  if (!project) {
    return (
      <div className="max-w-xl mx-auto py-20 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto" />
        <h1 className="font-serif text-2xl font-bold text-wine-950">
          Program Kerja Tidak Ditemukan
        </h1>
        <Link
          href="/personal/aktivitas"
          className="inline-block px-6 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
        >
          Kembali ke Aktivitas Saya
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Navigation Breadcrumb */}
      <Link
        href="/personal/aktivitas"
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Daftar Aktivitas Saya</span>
      </Link>

      {/* Header */}
      <div className="space-y-1">
        <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy inline-block">
          Detail Keterlibatan
        </span>
        <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950">
          {project.name}
        </h1>
        <p className="text-xs text-[#5E524E]">
          Kompartemen: <strong className="text-wine-950">{compartment?.name || "Kompartemen"}</strong>
        </p>
      </div>

      {/* Role & Status Card */}
      <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs">
          <div className="p-3 rounded-lg bg-[#FAF6F3] border border-[#E6DCD6] space-y-0.5">
            <span className="text-[#5E524E] block font-semibold text-[11px]">
              Peran Anda di Tim
            </span>
            <strong className="text-brand-burgundy font-serif text-sm sm:text-base block">
              {myRoster?.role_title || "Anggota Tim"}
            </strong>
            <span className="text-[11px] text-[#5E524E]">
              Akses: {myRoster?.access_level || "Member"}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#FAF6F3] border border-[#E6DCD6] space-y-0.5">
            <span className="text-[#5E524E] block font-semibold text-[11px]">
              Status Proker
            </span>
            <strong className="text-wine-950 font-serif text-sm sm:text-base block capitalize">
              {project.operational_status}
            </strong>
            <span className="text-[11px] text-[#5E524E]">
              Publikasi: {project.publication_status}
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 p-3 rounded-lg bg-[#FAF6F3] border border-[#E6DCD6] space-y-0.5">
            <span className="text-[#5E524E] block font-semibold text-[11px]">
              Tanggal Bergabung
            </span>
            <strong className="text-wine-950 font-mono text-xs sm:text-sm block">
              {myRoster?.joined_at ? new Date(myRoster.joined_at).toLocaleDateString("id-ID") : "-"}
            </strong>
            <span className="text-[11px] text-[#5E524E]">
              Masa Bakti Kabinet
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-[#EDE4DF] space-y-1.5">
          <strong className="text-xs text-wine-950 block font-semibold">
            Deskripsi Program Kerja:
          </strong>
          <p className="text-xs text-[#4A4240] leading-relaxed">
            {project.description || "Inisiatif strategis HIPMI PT Universitas Telkom dalam mengakselerasi potensi kewirausahaan dan kapabilitas bisnis para kader mahasiswa."}
          </p>
        </div>
      </div>

      {/* Task Assignment Overview */}
      <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3">
        <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#8C563E]" />
          <span>Agenda &amp; Tugas Pada Program Kerja Ini</span>
        </h2>

        {projectTasks.length > 0 ? (
          <div className="divide-y divide-[#EDE4DF]">
            {projectTasks.map((t) => (
              <div
                key={t.id}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded ${
                        t.status === "Done"
                          ? "bg-emerald-100 text-emerald-800"
                          : t.status === "In Progress"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {t.status}
                    </span>
                    <strong className="text-wine-950 font-semibold">{t.title}</strong>
                  </div>
                  <p className="text-[11px] text-[#5E524E]">{t.description}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#6B6260]">
            Belum ada tugas spesifik yang tercatat pada task board program kerja ini.
          </p>
        )}
      </div>
    </div>
  );
}
