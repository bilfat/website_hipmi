"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CalendarEvent } from "@/types/domain";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  List,
  Lock,
  MapPin,
  Plus,
  Table as TableIcon,
  Trash2,
} from "lucide-react";

const CATEGORY_STYLES: Record<
  string,
  { label: string; tone: string; dot: string }
> = {
  Pleno: {
    label: "Rapat Pleno",
    tone: "bg-brand-burgundy/10 text-brand-burgundy border-brand-burgundy/25",
    dot: "bg-brand-burgundy",
  },
  Rapat: {
    label: "Rapat / Rasken",
    tone: "bg-sky-50 text-sky-800 border-sky-200",
    dot: "bg-sky-600",
  },
  "Main Event Proker": {
    label: "Main Event Proker",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-600",
  },
  Radiv: {
    label: "Rapat Divisi (Radiv)",
    tone: "bg-purple-50 text-purple-800 border-purple-200",
    dot: "bg-purple-600",
  },
  "Event Formal": {
    label: "Oprec / WWC / Formal",
    tone: "bg-[#E8B577]/25 text-[#6F4518] border-[#E8B577]/50",
    dot: "bg-[#AF7D66]",
  },
  Lainnya: {
    label: "Kegiatan Internal",
    tone: "bg-neutral-100 text-neutral-700 border-neutral-200",
    dot: "bg-neutral-500",
  },
};

interface ActivityCalendarPanelProps {
  scopedProjectId?: string;
  scopedWorkspaceId?: string;
  compact?: boolean;
  defaultTab?: "list" | "calendar";
}

type ExtendedCalendarEvent = CalendarEvent & {
  project_id?: string | null;
  compartment_id?: string | null;
  field_id?: string | null;
};

export const ActivityCalendarPanel: React.FC<ActivityCalendarPanelProps> = ({
  scopedProjectId,
  scopedWorkspaceId,
  compact = false,
  defaultTab = "list",
}) => {
  const shouldReduceMotion = useReducedMotion();
  const { store, currentUser, permissions, patchPayload } = useAppData();

  const [activeTab, setActiveTab] = useState<"list" | "calendar">(defaultTab);
  const [listDisplay, setListDisplay] = useState<"card" | "table">("card");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [unitLevelFilter, setUnitLevelFilter] = useState<
    "all" | "kabinet" | "bidang" | "kompartemen" | "proker"
  >("all");
  const [filterFieldId, setFilterFieldId] = useState("all");
  const [filterCompId, setFilterCompId] = useState("all");
  const [filterProjectId, setFilterProjectId] = useState("all");
  const [currentMonth, setCurrentMonth] = useState(() => {
    const firstEv = store.calendar_events?.[0];
    if (firstEv) {
      const d = new Date(firstEv.start_time);
      return new Date(d.getFullYear(), d.getMonth(), 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<{
    event: ExtendedCalendarEvent;
    masked: boolean;
    organizerLabel: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form states for + Tambah Kegiatan
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CalendarEvent["category"]>("Pleno");
  const [dateStr, setDateStr] = useState(new Date().toISOString().split("T")[0]);
  const [startTime, setStartTime] = useState("19:00");
  const [endTime, setEndTime] = useState("21:00");
  const [location, setLocation] = useState("Sekretariat / Ruang Rapat");
  const [description, setDescription] = useState("");

  const activeCab =
    store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  const calendarEvents = (store.calendar_events || []) as ExtendedCalendarEvent[];

  const isPMView =
    Boolean(scopedProjectId) ||
    Boolean(permissions?.isPureProjectManager) ||
    permissions?.orgRoleProfile === "project_manager";

  const managedProjectIds = useMemo(() => {
    if (scopedProjectId) return new Set([scopedProjectId]);
    return new Set(permissions?.managedProjectIds || []);
  }, [scopedProjectId, permissions?.managedProjectIds]);

  const unitProjectIds = useMemo(() => {
    if (permissions?.orgRoleProfile === "kabid" && permissions.managedFieldId) {
      return new Set(
        store.projects
          .filter((p) => p.field_id === permissions.managedFieldId)
          .map((p) => p.id)
      );
    }
    if (
      (permissions?.orgRoleProfile === "kakom" ||
        permissions?.orgRoleProfile === "staff") &&
      permissions.managedCompartmentId
    ) {
      return new Set(
        store.projects
          .filter((p) => p.compartment_id === permissions.managedCompartmentId)
          .map((p) => p.id)
      );
    }
    if (scopedWorkspaceId) {
      return new Set(
        store.projects
          .filter(
            (p) =>
              p.compartment_id === scopedWorkspaceId ||
              p.field_id === scopedWorkspaceId
          )
          .map((p) => p.id)
      );
    }
    return new Set<string>();
  }, [
    store.projects,
    permissions?.orgRoleProfile,
    permissions?.managedFieldId,
    permissions?.managedCompartmentId,
    scopedWorkspaceId,
  ]);

  // Resolve organizer unit label & ownership for each CalendarEvent
  const resolveEventMeta = (ev: ExtendedCalendarEvent) => {
    const projId =
      ev.project_id || ev.related_project_id || ev.linked_project_id || null;
    const proj = projId ? store.projects.find((p) => p.id === projId) : null;
    const ctxObj =
      ev.workspace_context && typeof ev.workspace_context === "object"
        ? ev.workspace_context
        : null;
    const ctxId = ctxObj?.id || ev.compartment_id || ev.field_id || null;

    const comp =
      (proj ? store.compartments.find((c) => c.id === proj.compartment_id) : null) ||
      (ev.compartment_id
        ? store.compartments.find((c) => c.id === ev.compartment_id)
        : null) ||
      (ctxId ? store.compartments.find((c) => c.id === ctxId) : null);
    const field =
      (proj ? store.fields.find((f) => f.id === proj.field_id) : null) ||
      (comp ? store.fields.find((f) => f.id === comp.field_id) : null) ||
      (ev.field_id ? store.fields.find((f) => f.id === ev.field_id) : null) ||
      (ctxId ? store.fields.find((f) => f.id === ctxId) : null);

    const unitLevel: "proker" | "kompartemen" | "bidang" | "kabinet" = proj
      ? "proker"
      : comp
        ? "kompartemen"
        : field
          ? "bidang"
          : "kabinet";

    const unitLevelBadge =
      unitLevel === "proker"
        ? "Proker"
        : unitLevel === "kompartemen"
          ? "Kompartemen"
          : unitLevel === "bidang"
            ? "Bidang"
            : "Kabinet";

    const organizerLabel = proj
      ? `${proj.name}${comp ? ` • ${comp.name}` : ""}`
      : comp
        ? comp.name
        : field
          ? field.name
          : ctxObj?.name || "Kabinet HIPMI PT";

    const belongsToOwnProject = Boolean(projId && managedProjectIds.has(projId));
    const belongsToOwnUnit =
      (permissions?.orgRoleProfile === "kabid" &&
        ((field && field.id === permissions.managedFieldId) ||
          (comp && comp.field_id === permissions.managedFieldId) ||
          (proj && proj.field_id === permissions.managedFieldId))) ||
      ((permissions?.orgRoleProfile === "kakom" ||
        permissions?.orgRoleProfile === "staff") &&
        ((comp && comp.id === permissions.managedCompartmentId) ||
          (proj && proj.compartment_id === permissions.managedCompartmentId))) ||
      Boolean(projId && unitProjectIds.has(projId)) ||
      Boolean(scopedWorkspaceId && (ctxId === scopedWorkspaceId || projId === scopedWorkspaceId));

    const isOwnScope = isPMView ? belongsToOwnProject : belongsToOwnUnit;

    // Masking applies ONLY for Project Managers viewing other compartments/prokers on the Calendar tab
    const isMaskedOnCalendar = isPMView && !belongsToOwnProject;

    return {
      projId,
      proj,
      comp,
      field,
      unitLevel,
      unitLevelBadge,
      organizerLabel,
      belongsToOwnProject,
      belongsToOwnUnit,
      isOwnScope,
      isMaskedOnCalendar,
    };
  };

  const profile = permissions?.orgRoleProfile;
  const isExecutive =
    !isPMView &&
    (profile === "top_management" || profile === "sekum" || profile === "bendum");
  const showUnitFilters =
    !scopedProjectId &&
    !scopedWorkspaceId &&
    !isPMView &&
    (isExecutive || profile === "kabid" || profile === "kakom");

  const matchesUnitFilters = (ev: ExtendedCalendarEvent) => {
    const meta = resolveEventMeta(ev);
    if (unitLevelFilter !== "all" && meta.unitLevel !== unitLevelFilter) {
      return false;
    }
    if (filterFieldId !== "all" && meta.field?.id !== filterFieldId) {
      return false;
    }
    if (filterCompId !== "all" && meta.comp?.id !== filterCompId) {
      return false;
    }
    if (filterProjectId !== "all" && meta.projId !== filterProjectId) {
      return false;
    }
    return true;
  };

  // Tab 1 (Daftar Kegiatan): Scoped to own unit + own projects (for Kakom/Kabid) or own proker (for PM)
  const scopedListEvents = useMemo(() => {
    return calendarEvents
      .filter((ev) => {
        if (categoryFilter !== "all" && ev.category !== categoryFilter) {
          return false;
        }
        if (!matchesUnitFilters(ev)) return false;
        if (isExecutive && !scopedWorkspaceId) return true;
        return resolveEventMeta(ev).isOwnScope;
      })
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
  }, [
    calendarEvents,
    categoryFilter,
    isExecutive,
    isPMView,
    scopedWorkspaceId,
    unitLevelFilter,
    filterFieldId,
    filterCompId,
    filterProjectId,
  ]);

  // Tab 2 (Kalender): Shows ALL events across units & projects (masked when PM views other units)
  const calendarTabEvents = useMemo(() => {
    return calendarEvents
      .filter((ev) => {
        if (categoryFilter !== "all" && ev.category !== categoryFilter) {
          return false;
        }
        if (showUnitFilters && !matchesUnitFilters(ev)) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
  }, [
    calendarEvents,
    categoryFilter,
    showUnitFilters,
    unitLevelFilter,
    filterFieldId,
    filterCompId,
    filterProjectId,
  ]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const calendarCells: (number | null)[] = [
    ...Array(firstDayOfWeek).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateStr) return;

    const targetProjId = scopedProjectId || (isPMView ? permissions?.managedProjectIds?.[0] : undefined);
    const targetProj = targetProjId ? store.projects.find((p) => p.id === targetProjId) : null;
    const workspaceIsComp = Boolean(
      scopedWorkspaceId && store.compartments.some((c) => c.id === scopedWorkspaceId),
    );
    const workspaceIsField = Boolean(
      scopedWorkspaceId && store.fields.some((f) => f.id === scopedWorkspaceId),
    );

    const targetCompId = isPMView
      ? targetProj?.compartment_id ?? null
      : workspaceIsComp
        ? scopedWorkspaceId ?? null
        : !isExecutive
          ? permissions?.managedCompartmentId ?? null
          : null;
    const targetComp = targetCompId ? store.compartments.find((c) => c.id === targetCompId) : null;

    const targetFieldId = isPMView
      ? targetProj?.field_id ?? null
      : targetComp
        ? targetComp.field_id
        : workspaceIsField
          ? scopedWorkspaceId ?? null
          : !isExecutive
            ? permissions?.managedFieldId ?? null
            : null;

    try {
      const res = await apiFetch<{ event: ExtendedCalendarEvent }>(
        "/api/v1/calendar",
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            cabinet_id: activeCab?.id,
            title: title.trim(),
            category,
            start_time: `${dateStr}T${startTime}:00+07:00`,
            end_time: `${dateStr}T${endTime}:00+07:00`,
            location: location.trim() || "Telkom University",
            description:
              description.trim() || "Kegiatan internal kabinet / unit / program kerja.",
            visibility: "internal",
            field_id: targetFieldId,
            compartment_id: targetCompId,
            project_id: isPMView ? (targetProjId ?? null) : null,
          },
        }
      );

      patchPayload((prev) => ({
        ...prev,
        calendarEvents: upsertEntityInSlice(prev.calendarEvents, res.event),
      }));
      setFeedback(`Kegiatan "${title.trim()}" berhasil ditambahkan.`);
      setTitle("");
      setDescription("");
      setAddModalOpen(false);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Gagal menambahkan kegiatan."
      );
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    try {
      await apiFetch(`/api/v1/calendar/${encodeURIComponent(id)}`, {
        method: "DELETE",
        skipGlobalMutationEvent: true,
      });
      patchPayload((prev) => ({
        ...prev,
        calendarEvents: removeEntityFromSlice(prev.calendarEvents, id),
      }));
      setSelectedEvent(null);
      setFeedback("Kegiatan berhasil dihapus dari kalender.");
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Gagal menghapus kegiatan."
      );
    }
  };

  return (
    <div className={compact ? "space-y-5" : "space-y-6 pb-12"}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          {!compact && (
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
              {isPMView
                ? "Kegiatan Proker & Peta Jadwal"
                : "Kegiatan Internal Unit & Kalender Organisasi"}
            </span>
          )}
          <h1
            className={`font-serif font-bold text-wine-950 tracking-tight ${
              compact ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl"
            }`}
          >
            Kegiatan &amp; Kalender
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            {isPMView
              ? "Tab Daftar Kegiatan menampilkan agenda internal proker ini. Tab Kalender menampilkan seluruh jadwal organisasi (kegiatan unit lain hanya menampilkan nama kompartemennya)."
              : "Kelola rapat pleno, rasken, dan kegiatan internal unit/proker Anda dalam daftar ringkas atau pantau seluruh jadwal pada kalender terpadu."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Kegiatan</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main 2-Tab Bar + Filter */}
      <div className="p-3 sm:p-4 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* 2 Primary Tabs: Daftar Kegiatan vs Kalender */}
        <div
          role="tablist"
          aria-label="Mode tampilan Kegiatan dan Kalender"
          className="inline-flex p-1 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "list"}
            onClick={() => setActiveTab("list")}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === "list"
                ? "bg-brand-burgundy text-white shadow-xs"
                : "text-neutral-dark hover:text-wine-950"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Daftar Kegiatan ({scopedListEvents.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "calendar"}
            onClick={() => setActiveTab("calendar")}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === "calendar"
                ? "bg-brand-burgundy text-white shadow-xs"
                : "text-neutral-dark hover:text-wine-950"
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Kalender ({calendarTabEvents.length})</span>
          </button>
        </div>

        {/* Category Filter + Card/Table Switch (on Tab 1) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: "all", label: "Semua" },
              { key: "Pleno", label: "Pleno" },
              { key: "Rapat", label: "Rapat / Rasken" },
              { key: "Radiv", label: "Radiv" },
              { key: "Main Event Proker", label: "Main Event" },
            ].map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategoryFilter(cat.key)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  categoryFilter === cat.key
                    ? "bg-brand-burgundy text-white border-brand-burgundy"
                    : "bg-[#FCF8F6] text-neutral-dark border-[#E9E1DC] hover:border-brand-burgundy/40"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {activeTab === "list" && (
            <div className="inline-flex p-0.5 rounded-lg bg-[#FCF8F6] border border-[#E9E1DC]">
              <button
                type="button"
                onClick={() => setListDisplay("card")}
                title="Tampilan Kartu"
                aria-label="Tampilan Kartu"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  listDisplay === "card"
                    ? "bg-white text-brand-burgundy shadow-xs"
                    : "text-neutral-dark"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setListDisplay("table")}
                title="Tampilan Tabel"
                aria-label="Tampilan Tabel"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  listDisplay === "table"
                    ? "bg-white text-brand-burgundy shadow-xs"
                    : "text-neutral-dark"
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Unit / Proker Filter Strip for Pimpinan Kabinet, Kabid, & Kakom */}
      {showUnitFilters && (
        <div className="p-3 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            aria-label="Filter tingkat unit agenda"
            value={unitLevelFilter}
            onChange={(e) =>
              setUnitLevelFilter(
                e.target.value as "all" | "kabinet" | "bidang" | "kompartemen" | "proker",
              )
            }
            className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] text-wine-950 focus:outline-none focus:border-brand-burgundy"
          >
            <option value="all">Semua Tingkat Unit</option>
            {isExecutive && <option value="kabinet">Level Kabinet</option>}
            {(isExecutive || profile === "kabid") && (
              <option value="bidang">Level Bidang</option>
            )}
            <option value="kompartemen">Level Kompartemen</option>
            <option value="proker">Level Program Kerja</option>
          </select>

          {isExecutive && (
            <select
              aria-label="Filter Bidang agenda"
              value={filterFieldId}
              onChange={(e) => {
                setFilterFieldId(e.target.value);
                setFilterCompId("all");
                setFilterProjectId("all");
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] text-wine-950 focus:outline-none focus:border-brand-burgundy"
            >
              <option value="all">Semua Bidang</option>
              {store.fields
                .filter((f) => !activeCab || f.cabinet_id === activeCab.id)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
          )}

          {(isExecutive || profile === "kabid") && (
            <select
              aria-label="Filter Kompartemen agenda"
              value={filterCompId}
              onChange={(e) => {
                setFilterCompId(e.target.value);
                setFilterProjectId("all");
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] text-wine-950 focus:outline-none focus:border-brand-burgundy"
            >
              <option value="all">Semua Kompartemen</option>
              {store.compartments
                .filter(
                  (c) =>
                    (!activeCab || c.cabinet_id === activeCab.id) &&
                    (profile === "kabid"
                      ? c.field_id === permissions?.managedFieldId
                      : filterFieldId === "all" || c.field_id === filterFieldId),
                )
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          )}

          <select
            aria-label="Filter Program Kerja agenda"
            value={filterProjectId}
            onChange={(e) => setFilterProjectId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] text-wine-950 focus:outline-none focus:border-brand-burgundy"
          >
            <option value="all">Semua Program Kerja</option>
            {store.projects
              .filter(
                (p) =>
                  (!activeCab || p.cabinet_id === activeCab.id) &&
                  (profile === "kabid"
                    ? p.field_id === permissions?.managedFieldId
                    : profile === "kakom"
                      ? p.compartment_id === permissions?.managedCompartmentId
                      : (filterFieldId === "all" || p.field_id === filterFieldId) &&
                        (filterCompId === "all" || p.compartment_id === filterCompId)),
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>
      )}

      {/* Animated Tab Panels */}
      <AnimatePresence mode="wait">
        {activeTab === "list" ? (
          <motion.div
            key="tab-list"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
          >
            {scopedListEvents.length === 0 ? (
              <div className="p-8 rounded-3xl bg-white/95 border border-dashed border-[#D8CAC1] text-center space-y-2 text-xs text-neutral-dark">
                <CalendarIcon className="w-7 h-7 text-brand-burgundy/60 mx-auto" />
                <p className="font-serif font-bold text-sm text-wine-950">
                  Belum Ada Kegiatan Internal Tercatat
                </p>
                <p>
                  Klik <strong>Tambah Kegiatan</strong> untuk mencatat pleno,
                  rasken, atau rapat koordinasi unit/proker ini.
                </p>
              </div>
            ) : listDisplay === "card" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {scopedListEvents.map((ev) => {
                  const st =
                    CATEGORY_STYLES[ev.category] || CATEGORY_STYLES.Lainnya;
                  const meta = resolveEventMeta(ev);
                  const d = new Date(ev.start_time);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() =>
                        setSelectedEvent({
                          event: ev,
                          masked: false,
                          organizerLabel: meta.organizerLabel,
                        })
                      }
                      className="text-left p-4 sm:p-5 rounded-2xl bg-white/95 border border-[#E9E1DC] hover:border-brand-burgundy/40 shadow-sm transition-all flex items-start gap-3.5 cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex flex-col items-center justify-center shrink-0">
                        <span className="text-[9px] font-mono uppercase text-brand-burgundy font-bold">
                          {d.toLocaleDateString("id-ID", { month: "short" })}
                        </span>
                        <strong className="font-serif text-lg font-bold text-wine-950 leading-none">
                          {d.getDate()}
                        </strong>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${st.tone}`}
                          >
                            {st.label}
                          </span>
                          <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950">
                            {meta.unitLevelBadge}
                          </span>
                          <span className="text-[10px] font-mono text-[#6B6260] truncate">
                            {meta.organizerLabel}
                          </span>
                        </div>
                        <strong className="font-serif text-sm text-wine-950 block truncate">
                          {ev.title}
                        </strong>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-dark">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-brand-burgundy" />
                            {d.toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            WIB
                          </span>
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-[#8C563E]" />
                            {ev.location}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[10px] font-mono uppercase text-[#6B6260]">
                    <tr>
                      <th className="py-3 px-4">Tanggal &amp; Waktu</th>
                      <th className="py-3 px-4">Kegiatan</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Penyelenggara</th>
                      <th className="py-3 px-4">Lokasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E1DC]">
                    {scopedListEvents.map((ev) => {
                      const st =
                        CATEGORY_STYLES[ev.category] || CATEGORY_STYLES.Lainnya;
                      const meta = resolveEventMeta(ev);
                      const d = new Date(ev.start_time);
                      return (
                        <tr
                          key={ev.id}
                          onClick={() =>
                            setSelectedEvent({
                              event: ev,
                              masked: false,
                              organizerLabel: meta.organizerLabel,
                            })
                          }
                          className="hover:bg-[#FCF8F6] cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-wine-950">
                            {d.toLocaleDateString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}{" "}
                            •{" "}
                            {d.toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-3 px-4 font-semibold text-wine-950">
                            {ev.title}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${st.tone}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-neutral-dark">
                            <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 mr-1.5">
                              {meta.unitLevelBadge}
                            </span>
                            {meta.organizerLabel}
                          </td>
                          <td className="py-3 px-4 text-neutral-dark">
                            {ev.location}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.section
            key="tab-calendar"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            className="p-4 sm:p-6 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-wine-950 capitalize">
                  {currentMonth.toLocaleDateString("id-ID", {
                    month: "long",
                    year: "numeric",
                  })}
                </h2>
                {isPMView && (
                  <p className="text-[11px] text-neutral-dark flex items-center gap-1 mt-0.5">
                    <Lock className="w-3 h-3 text-brand-burgundy" />
                    <span>
                      Kegiatan kompartemen/proker lain hanya menampilkan nama unit penyelenggara.
                    </span>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
                  className="min-w-[38px] min-h-[38px] rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 flex items-center justify-center text-wine-950 cursor-pointer"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
                  className="min-w-[38px] min-h-[38px] rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 flex items-center justify-center text-wine-950 cursor-pointer"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[10px] font-mono font-bold uppercase text-neutral-dark">
              {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((day) => (
                <div key={day} className="py-1.5">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {calendarCells.map((dayNum, idx) => {
                if (!dayNum) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[56px] sm:min-h-[96px] rounded-xl bg-[#FCF8F6]/45"
                    />
                  );
                }
                const cellIso = `${year}-${String(month + 1).padStart(
                  2,
                  "0"
                )}-${String(dayNum).padStart(2, "0")}`;
                const dayItems = calendarTabEvents.filter((ev) =>
                  ev.start_time.startsWith(cellIso)
                );
                const todayIso = new Date().toISOString().slice(0, 10);
                const isToday = cellIso === todayIso;

                return (
                  <div
                    key={cellIso}
                    className={`min-h-[56px] sm:min-h-[96px] p-1 sm:p-2 rounded-xl border flex flex-col justify-start gap-1 ${
                      isToday
                        ? "bg-brand-burgundy/6 border-brand-burgundy/45"
                        : "bg-[#FCF8F6] border-[#E9E1DC]"
                    }`}
                  >
                    <span
                      className={`text-[11px] font-mono font-semibold text-center leading-none ${
                        isToday
                          ? "w-5 h-5 rounded-full bg-brand-burgundy text-white flex items-center justify-center mx-auto sm:mx-0"
                          : "text-wine-950"
                      }`}
                    >
                      {dayNum}
                    </span>

                    <div className="w-full space-y-1 overflow-hidden">
                      {dayItems.slice(0, 2).map((ev) => {
                        const meta = resolveEventMeta(ev);
                        const st =
                          CATEGORY_STYLES[ev.category] || CATEGORY_STYLES.Lainnya;
                        const label = meta.isMaskedOnCalendar
                          ? meta.organizerLabel
                          : ev.title;

                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() =>
                              setSelectedEvent({
                                event: ev,
                                masked: meta.isMaskedOnCalendar,
                                organizerLabel: meta.organizerLabel,
                              })
                            }
                            className={`w-full text-left px-1.5 py-0.5 rounded-md text-[10px] font-semibold truncate border cursor-pointer ${
                              meta.isMaskedOnCalendar
                                ? "bg-stone-100 text-stone-600 border-stone-200"
                                : st.tone
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                      {dayItems.length > 2 && (
                        <span className="text-[9px] font-mono text-neutral-dark block text-center">
                          +{dayItems.length - 2} lagi
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Detail Event Modal (Supports Masked View for PM on other units) */}
      <EditorialModal
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        badge={
          selectedEvent?.masked
            ? "Jadwal Unit Lain"
            : selectedEvent?.event.category || "Kegiatan"
        }
        title={
          selectedEvent?.masked
            ? `Kegiatan ${selectedEvent.organizerLabel}`
            : selectedEvent?.event.title || ""
        }
        subtitle={
          selectedEvent?.masked
            ? "Detail acara bersifat privat untuk unit penyelenggara."
            : selectedEvent?.organizerLabel
        }
        maxWidth="md"
        footer={
          <div className="flex items-center justify-between w-full">
            {selectedEvent &&
            !selectedEvent.masked &&
            (() => {
              const ev = selectedEvent.event;
              const meta = resolveEventMeta(ev);
              const isCabLevel = !meta.projId && !meta.comp && !meta.field;
              const canDeleteThis =
                Boolean(permissions?.isSystemAdmin) ||
                Boolean(currentUser?.id && ev.owner_user_id === currentUser.id) ||
                Boolean(permissions?.isSekum) ||
                Boolean(permissions?.isTopManagement && isCabLevel) ||
                Boolean(
                  (permissions?.isKakom || permissions?.isStaff) &&
                    meta.comp &&
                    meta.comp.id === permissions.managedCompartmentId,
                ) ||
                Boolean(
                  permissions?.isKabid &&
                    meta.field &&
                    meta.field.id === permissions.managedFieldId,
                ) ||
                Boolean(isPMView && meta.belongsToOwnProject);
              if (!canDeleteThis) return null;
              return (
                <button
                  type="button"
                  onClick={() => handleDeleteSchedule(ev.id)}
                  className="px-4 py-2 rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              );
            })() || <span />}
            <button
              type="button"
              onClick={() => setSelectedEvent(null)}
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        }
      >
        {selectedEvent && (
          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1.5">
              <div className="flex items-center gap-2 text-wine-950 font-semibold">
                <Clock className="w-4 h-4 text-brand-burgundy" />
                <span>
                  {new Date(selectedEvent.event.start_time).toLocaleDateString(
                    "id-ID",
                    {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    }
                  )}{" "}
                  •{" "}
                  {new Date(selectedEvent.event.start_time).toLocaleTimeString(
                    "id-ID",
                    { hour: "2-digit", minute: "2-digit" }
                  )}{" "}
                  WIB
                </span>
              </div>

              {!selectedEvent.masked && (
                <div className="flex items-center gap-2 text-neutral-dark">
                  <MapPin className="w-4 h-4 text-[#8C563E]" />
                  <span>{selectedEvent.event.location}</span>
                </div>
              )}
            </div>

            {selectedEvent.masked ? (
              <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-950 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Tanggal ini telah terisi agenda dari{" "}
                  <strong>{selectedEvent.organizerLabel}</strong>. Sebagai
                  Pengelola Proker, detail isi kegiatan unit lain disembunyikan.
                </p>
              </div>
            ) : (
              <p className="text-neutral-dark leading-relaxed">
                {selectedEvent.event.description}
              </p>
            )}
          </div>
        )}
      </EditorialModal>

      {/* Add Internal Activity Modal */}
      <EditorialModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        badge={isExecutive && !scopedWorkspaceId ? "Penjadwalan Kabinet" : "Penjadwalan Internal"}
        title={isExecutive && !scopedWorkspaceId ? "Tambah Agenda Kabinet" : "Tambah Kegiatan Internal"}
        subtitle={
          isExecutive && !scopedWorkspaceId
            ? "Agenda level Kabinet (Rapat Pimpinan, Pleno, atau Koordinasi Lintas Unit) otomatis tampil di Kalender Organisasi."
            : "Catat rapat pleno, rasken, radiv, atau agenda internal unit/proker ke kalender."
        }
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              form="add-activity-calendar-form"
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              Simpan Kegiatan
            </button>
          </>
        }
      >
        <form
          id="add-activity-calendar-form"
          onSubmit={handleCreateSchedule}
          className="space-y-3.5 text-xs"
        >
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Nama Kegiatan</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Rapat Pleno I / Rasken Proker"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Kategori</label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as CalendarEvent["category"])
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              >
                <option value="Pleno">Rapat Pleno</option>
                <option value="Rapat">Rapat / Rasken</option>
                <option value="Radiv">Rapat Divisi (Radiv)</option>
                <option value="Event Formal">Oprec / WWC / Formal</option>
                <option value="Main Event Proker">Main Event Proker</option>
                <option value="Lainnya">Kegiatan Internal Lainnya</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Tanggal</label>
              <input
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Jam Mulai</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Jam Selesai</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Lokasi</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Keterangan</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda pembahasan atau catatan peserta..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950 resize-none"
            />
          </div>
        </form>
      </EditorialModal>
    </div>
  );
};
