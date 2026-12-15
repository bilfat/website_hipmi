"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { MockStoreData, Project } from "@/types/domain";
import { PROJECT_STATUS_LABELS } from "@/lib/personal/labels";
import {
  FolderKanban,
  Search,
  Calendar,
  Users,
  Mail,
  Wallet,
  AlertTriangle,
  Plus,
  LayoutGrid,
  List,
  Table2,
  User as UserIcon,
  ArrowRight,
  FileText,
} from "lucide-react";

interface ProjectCardGridProps {
  store: MockStoreData;
  projects: Project[];
  showFieldFilter?: boolean;
  showCompartmentFilter?: boolean;
  canCreateProject?: boolean;
  onCreateProject?: () => void;
  defaultViewMode?: ViewMode;
  title?: string;
  subtitle?: string;
}

type StatusTab = "all" | "ongoing" | "upcoming" | "post_event" | "archived";
type SortMode = "name" | "date" | "status";
type ViewMode = "table" | "grid" | "list";

// Curated Aurora Glass Editorial geometric banner palettes (HIPMI-harmonized)
const COVER_PALETTES = [
  {
    bg: "linear-gradient(135deg, #5A1722 0%, #3D0F16 60%, #26080D 100%)",
    pattern: "radial-gradient(circle at 82% 24%, rgba(232,181,119,0.34), transparent 46%), radial-gradient(circle at 18% 82%, rgba(255,255,255,0.08), transparent 42%)",
  },
  {
    bg: "linear-gradient(135deg, #8B4A38 0%, #5A2822 55%, #3B1715 100%)",
    pattern: "radial-gradient(circle at 22% 20%, rgba(245,214,168,0.32), transparent 45%), radial-gradient(circle at 85% 80%, rgba(255,255,255,0.08), transparent 44%)",
  },
  {
    bg: "linear-gradient(135deg, #2E4A45 0%, #1E3330 60%, #132220 100%)",
    pattern: "radial-gradient(circle at 78% 28%, rgba(232,181,119,0.28), transparent 45%), radial-gradient(circle at 15% 85%, rgba(255,255,255,0.09), transparent 40%)",
  },
  {
    bg: "linear-gradient(135deg, #473355 0%, #31213D 60%, #1F1427 100%)",
    pattern: "radial-gradient(circle at 80% 25%, rgba(232,181,119,0.30), transparent 45%), radial-gradient(circle at 20% 80%, rgba(255,255,255,0.08), transparent 42%)",
  },
  {
    bg: "linear-gradient(135deg, #9C6B3B 0%, #6D4724 58%, #472C15 100%)",
    pattern: "radial-gradient(circle at 20% 25%, rgba(255,244,224,0.28), transparent 45%), radial-gradient(circle at 82% 78%, rgba(61,15,22,0.22), transparent 45%)",
  },
];

export function ProjectCardGrid({
  store,
  projects,
  showFieldFilter = false,
  showCompartmentFilter = true,
  canCreateProject = false,
  onCreateProject,
  defaultViewMode = "grid",
  title = "Overview Program Kerja",
  subtitle = "Klik kartu program kerja untuk membuka ruang kerja Project 360.",
}: ProjectCardGridProps) {
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [selectedField, setSelectedField] = useState("");
  const [selectedCompartment, setSelectedCompartment] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("name");
  const [viewMode, setViewMode] = useState<ViewMode>(defaultViewMode);
  const [query, setQuery] = useState("");

  const relevantFieldIds = Array.from(new Set(projects.map((p) => p.field_id)));
  const fieldOptions = store.fields.filter((f) => relevantFieldIds.includes(f.id));

  const relevantCompIds = Array.from(
    new Set(
      projects
        .filter((p) => !selectedField || p.field_id === selectedField)
        .map((p) => p.compartment_id)
    )
  );
  const compOptions = store.compartments.filter((c) => relevantCompIds.includes(c.id));

  const filteredProjects = useMemo(() => {
    const list = projects.filter((p) => {
      if (selectedField && p.field_id !== selectedField) return false;
      if (selectedCompartment && p.compartment_id !== selectedCompartment) return false;
      if (statusTab === "ongoing" && p.operational_status !== "ongoing") return false;
      if (
        statusTab === "upcoming" &&
        p.operational_status !== "draft" &&
        p.operational_status !== "planned"
      ) {
        return false;
      }
      if (statusTab === "post_event" && p.operational_status !== "post_event") return false;
      if (statusTab === "archived" && p.operational_status !== "archived") return false;

      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const compName = store.compartments.find((c) => c.id === p.compartment_id)?.name || "";
        if (
          !p.name.toLowerCase().includes(q) &&
          !compName.toLowerCase().includes(q) &&
          !(p.lead_name || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === "date") {
        return (
          new Date(a.main_event_date || "2099-12-31").getTime() -
          new Date(b.main_event_date || "2099-12-31").getTime()
        );
      }
      if (sortMode === "status") {
        return a.operational_status.localeCompare(b.operational_status);
      }
      return a.name.localeCompare(b.name);
    });
  }, [projects, selectedField, selectedCompartment, statusTab, query, sortMode, store.compartments]);

  const tabItems: { id: StatusTab; label: string; count: number }[] = [
    { id: "all", label: "Semua", count: projects.length },
    {
      id: "ongoing",
      label: "Berjalan",
      count: projects.filter((p) => p.operational_status === "ongoing").length,
    },
    {
      id: "upcoming",
      label: "Akan Datang",
      count: projects.filter(
        (p) => p.operational_status === "draft" || p.operational_status === "planned"
      ).length,
    },
    {
      id: "post_event",
      label: "Pasca Acara",
      count: projects.filter((p) => p.operational_status === "post_event").length,
    },
    {
      id: "archived",
      label: "Diarsipkan",
      count: projects.filter((p) => p.operational_status === "archived").length,
    },
  ];

  return (
    <section className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-wine-950 tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-neutral-dark">{subtitle}</p>
        </div>

        {canCreateProject && onCreateProject && (
          <button
            type="button"
            onClick={onCreateProject}
            className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Proker Baru</span>
          </button>
        )}
      </div>

      {/* CeLOE-Style Underline Status Tabs */}
      <div className="border-b border-[#E9E1DC] flex items-center gap-5 overflow-x-auto">
        {tabItems.map((tab) => {
          const isActive = statusTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={`relative pb-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                isActive
                  ? "text-brand-burgundy"
                  : "text-neutral-dark hover:text-wine-950"
              }`}
            >
              <span>
                {tab.label}{" "}
                <span className="font-mono text-[10px] opacity-70">({tab.count})</span>
              </span>
              {isActive && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-brand-burgundy" />
              )}
            </button>
          );
        })}
      </div>

      {/* CeLOE-Style Compact Toolbar: Sort + Search + Unit Filters + Grid/List Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E2D7D0] text-xs text-wine-950 font-medium focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20"
            aria-label="Urutkan program kerja"
          >
            <option value="name">Urutkan: Nama Proker</option>
            <option value="date">Urutkan: Main Event Terdekat</option>
            <option value="status">Urutkan: Status</option>
          </select>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#6B6260] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari proker atau pengelola..."
              className="w-full min-h-[42px] pl-8 pr-3 py-2 rounded-xl bg-white border border-[#E2D7D0] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 text-xs text-wine-950"
            />
          </div>

          {showFieldFilter && fieldOptions.length > 1 && (
            <select
              value={selectedField}
              onChange={(e) => {
                setSelectedField(e.target.value);
                setSelectedCompartment("");
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E2D7D0] text-xs text-wine-950"
            >
              <option value="">Semua Bidang</option>
              {fieldOptions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}

          {showCompartmentFilter && compOptions.length > 1 && (
            <select
              value={selectedCompartment}
              onChange={(e) => setSelectedCompartment(e.target.value)}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E2D7D0] text-xs text-wine-950"
            >
              <option value="">Semua Kompartemen</option>
              {compOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name.replace("Kompartemen ", "")}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Table / Grid / List View Switcher */}
        <div className="flex items-center p-1 rounded-xl bg-white border border-[#E2D7D0] shrink-0">
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors ${
              viewMode === "table"
                ? "bg-brand-burgundy text-white shadow-xs"
                : "text-neutral-dark hover:text-wine-950"
            }`}
            title="Tampilan Tabel"
            aria-label="Tampilan Tabel"
          >
            <Table2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors ${
              viewMode === "grid"
                ? "bg-brand-burgundy text-white shadow-xs"
                : "text-neutral-dark hover:text-wine-950"
            }`}
            title="Tampilan Kartu (Grid)"
            aria-label="Tampilan Kartu"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors ${
              viewMode === "list"
                ? "bg-brand-burgundy text-white shadow-xs"
                : "text-neutral-dark hover:text-wine-950"
            }`}
            title="Tampilan Daftar (List)"
            aria-label="Tampilan Daftar"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Table, Cards (4-Col Grid), or Compact List */}
      {filteredProjects.length > 0 ? (
        viewMode === "table" ? (
          <div className="rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_20px_rgba(61,15,22,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[880px]">
                <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5C5350] font-bold">
                    <th className="py-3.5 px-4 w-12">No</th>
                    <th className="py-3.5 px-4">Program Kerja &amp; Unit</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Pengelola (PIC)</th>
                    <th className="py-3.5 px-4">Panitia &amp; Dokumen</th>
                    <th className="py-3.5 px-4">Main Event &amp; Lokasi</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE7E1] text-xs">
                  {filteredProjects.map((project, idx) => {
                    const comp = store.compartments.find((c) => c.id === project.compartment_id);
                    const statusInfo =
                      PROJECT_STATUS_LABELS[project.operational_status] || PROJECT_STATUS_LABELS.ongoing;
                    const rosterCount = store.roster.filter((r) => r.project_id === project.id).length;
                    const projLetters = store.correspondence.filter((c) => c.project_id === project.id);
                    const progressNotes = project.progress_notes || [];
                    const latestProgress = progressNotes[0];
                    const projTxCount = (store.finance_transactions || []).filter(
                      (t) =>
                        t.project_id === project.id &&
                        (t.wallet_scope ?? "cabinet") === "unit" &&
                        t.status !== "rejected"
                    ).length;
                    const activeManagers = (project.managers || []).filter((m) => m.status === "active");
                    const managerName =
                      activeManagers.length > 0
                        ? store.users.find((u) => u.id === activeManagers[0].user_id)?.name ||
                          project.lead_name ||
                          "Belum ditunjuk"
                        : project.lead_name || "Belum ditunjuk";

                    return (
                      <tr key={project.id} className="hover:bg-[#FAF6F3]/80 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-[#6B6260]">{idx + 1}</td>
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/workspace/projects/${project.id}`}
                            className="font-serif font-bold text-sm text-wine-950 hover:text-brand-burgundy block"
                          >
                            {project.name}
                          </Link>
                          <span className="text-[11px] font-mono text-[#6B6260]">
                            {comp?.name || "Unit Kompartemen"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${statusInfo.tone}`}
                          >
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-medium text-wine-950 block">{managerName}</span>
                          {activeManagers.length > 1 && (
                            <span className="text-[10px] font-mono text-[#6B6260]">
                              +{activeManagers.length - 1} pengelola lainnya
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-neutral-dark">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/workspace/projects/${project.id}?tab=overview`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold hover:underline"
                            >
                              <FileText className="w-3 h-3" />{" "}
                              {latestProgress
                                ? `${progressNotes.length} Progres (${latestProgress.stage})`
                                : "0 Progres"}
                            </Link>
                            <Link
                              href={`/workspace/projects/${project.id}?tab=roster`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F8EFF1] text-brand-burgundy font-semibold hover:underline"
                            >
                              <Users className="w-3 h-3" /> {rosterCount} Anggota
                            </Link>
                            <span className="text-[#5C5350]">{projLetters.length} Surat</span>
                            <span className="text-[#5C5350]">{projTxCount} Kas</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-mono text-[11px] text-wine-950">
                            {project.main_event_date
                              ? new Date(project.main_event_date).toLocaleDateString("id-ID", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : "Belum ditentukan"}
                          </div>
                          <div className="text-[11px] text-neutral-dark truncate max-w-[180px]">
                            {project.location || "-"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            href={`/workspace/projects/${project.id}`}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs transition-colors"
                          >
                            <span>Buka Proker</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredProjects.map((project, idx) => {
              const comp = store.compartments.find((c) => c.id === project.compartment_id);
              const statusInfo =
                PROJECT_STATUS_LABELS[project.operational_status] || PROJECT_STATUS_LABELS.ongoing;
              const palette = COVER_PALETTES[idx % COVER_PALETTES.length];

              const rosterCount = store.roster.filter((r) => r.project_id === project.id).length;
              const projLetters = store.correspondence.filter((c) => c.project_id === project.id);
              const progressNotes = project.progress_notes || [];
              const latestProgress = progressNotes[0];
              const projTxCount = (store.finance_transactions || []).filter(
                (t) =>
                  t.project_id === project.id &&
                  (t.wallet_scope ?? "cabinet") === "unit" &&
                  t.status !== "rejected"
              ).length;
              const activeManagers = (project.managers || []).filter((m) => m.status === "active");
              const managerName =
                activeManagers.length > 0
                  ? store.users.find((u) => u.id === activeManagers[0].user_id)?.name ||
                    project.lead_name ||
                    "Belum ditunjuk"
                  : project.lead_name || "Belum ditunjuk";

              const needsAttention =
                activeManagers.length === 0 ||
                projLetters.some((l) => l.status === "revision_needed");

              return (
                <Link
                  key={project.id}
                  href={`/workspace/projects/${project.id}`}
                  className="group rounded-2xl bg-white border border-[#E9E1DC] shadow-[0_4px_16px_rgba(61,15,22,0.04)] hover:border-brand-burgundy/45 hover:shadow-[0_14px_34px_rgba(61,15,22,0.10)] transition-all overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {/* Editorial Geometric Cover Banner (CeLOE Card Cover Style) */}
                    <div
                      className="h-28 relative p-3 flex flex-col justify-between overflow-hidden"
                      style={{ backgroundImage: `${palette.pattern}, ${palette.bg}` }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border backdrop-blur-md bg-white/90 ${statusInfo.tone}`}
                        >
                          {statusInfo.label}
                        </span>
                        {needsAttention && (
                          <span
                            title="Perlu perhatian (Manager belum ditunjuk / revisi)"
                            className="w-6 h-6 rounded-full bg-amber-400/95 text-wine-950 flex items-center justify-center shadow-sm"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>

                      {/* Subtle Period / Compartment Tag overlapping bottom-left (just like 2627/1 in CeLOE!) */}
                      <div className="flex items-end justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-lg bg-white/95 text-brand-burgundy shadow-sm truncate max-w-[80%]">
                          {comp?.name.replace("Kompartemen ", "") || "Unit"} • 26/27
                        </span>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 space-y-2.5">
                      <h3 className="font-serif text-sm sm:text-[15px] font-bold text-wine-950 leading-snug group-hover:text-brand-burgundy transition-colors line-clamp-2 min-h-[2.5rem]">
                        {project.name}
                      </h3>

                      <div className="flex items-center gap-1.5 text-[11px] text-neutral-dark">
                        <UserIcon className="w-3.5 h-3.5 text-[#8C563E] shrink-0" />
                        <span className="truncate font-medium">{managerName}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-[#5C5350] pt-1">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" /> {rosterCount} Tim
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {projLetters.length} Surat
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Wallet className="w-3 h-3" /> {projTxCount} Kas
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <FileText className="w-3 h-3" /> {progressNotes.length} Progres
                        </span>
                      </div>
                      {latestProgress ? (
                        <p className="text-[11px] text-neutral-dark bg-[#FCF8F6] border border-[#EFE7E1] rounded-xl px-2.5 py-1.5 line-clamp-2">
                          <strong className="text-wine-950">{latestProgress.stage}:</strong>{" "}
                          {latestProgress.achievements || "Update perkembangan proker tercatat."}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="px-4 pb-4 pt-2 border-t border-[#E7DDD5] flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-[#5C5350] inline-flex items-center gap-1 truncate">
                      <Calendar className="w-3 h-3 text-brand-burgundy/70 shrink-0" />
                      {project.main_event_date
                        ? new Date(project.main_event_date).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                          })
                        : "TBD"}
                    </span>
                    <span className="px-3 py-1.5 rounded-lg border border-brand-burgundy/40 text-brand-burgundy group-hover:bg-brand-burgundy group-hover:text-white text-[11px] font-semibold transition-colors shrink-0">
                      Buka Proker
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          /* List View */
          <div className="space-y-2.5">
            {filteredProjects.map((project) => {
              const comp = store.compartments.find((c) => c.id === project.compartment_id);
              const statusInfo =
                PROJECT_STATUS_LABELS[project.operational_status] || PROJECT_STATUS_LABELS.ongoing;
              const rosterCount = store.roster.filter((r) => r.project_id === project.id).length;
              const projLetters = store.correspondence.filter((c) => c.project_id === project.id);
              const progressNotes = project.progress_notes || [];
              const latestProgress = progressNotes[0];
              const projTxCount = (store.finance_transactions || []).filter(
                (t) =>
                  t.project_id === project.id &&
                  (t.wallet_scope ?? "cabinet") === "unit" &&
                  t.status !== "rejected"
              ).length;

              return (
                <Link
                  key={project.id}
                  href={`/workspace/projects/${project.id}`}
                  className="group p-4 rounded-2xl bg-white border border-[#E9E1DC] hover:border-brand-burgundy/45 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-brand-burgundy/10 text-brand-burgundy">
                        {comp?.name.replace("Kompartemen ", "") || "Unit"}
                      </span>
                      <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${statusInfo.tone}`}>
                        {statusInfo.label}
                      </span>
                      <span className="text-[10px] font-mono text-[#5C5350]">
                        {rosterCount} Tim • {projLetters.length} Surat • {projTxCount} Kas • {progressNotes.length} Progres
                        {latestProgress ? ` (${latestProgress.stage})` : ""}
                      </span>
                    </div>
                    <strong className="font-serif text-base text-wine-950 group-hover:text-brand-burgundy transition-colors block truncate">
                      {project.name}
                    </strong>
                    <span className="text-[11px] text-neutral-dark">
                      PIC: {project.lead_name || "Belum ditunjuk"} • Main Event:{" "}
                      {project.main_event_date || "Belum ditentukan"}
                    </span>
                  </div>

                  <span className="px-4 py-2 rounded-lg border border-brand-burgundy/40 text-brand-burgundy group-hover:bg-brand-burgundy group-hover:text-white font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center transition-colors">
                    <span>Buka Proker</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        )
      ) : (
        <div className="p-10 rounded-3xl bg-white/95 border border-dashed border-[#E9E1DC] text-center space-y-2">
          <FolderKanban className="w-9 h-9 text-neutral-300 mx-auto" />
          <p className="text-xs text-neutral-dark">
            Belum ada program kerja yang cocok dengan tab atau pencarian ini.
          </p>
        </div>
      )}
    </section>
  );
}
