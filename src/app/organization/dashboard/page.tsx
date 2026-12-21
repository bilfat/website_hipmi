"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppData } from "@/lib/client/app-data";
import { SPECIAL_SERVICES_CATALOG } from "@/lib/admin/service-catalog";
import { ProjectCardGrid } from "@/components/organization/project-card-grid";
import { CreateProjectModal } from "@/components/organization/create-project-modal";
import { LetterDetailModal } from "@/components/organization/letter-modals";
import { FundRequestDetailModal } from "@/components/organization/finance-modals";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { resolveCalendarEventOrigin } from "@/lib/calendar-meta";
import {
  CalendarEvent,
  CorrespondenceRequest,
  FundRequest,
} from "@/types/domain";
import {
  FolderKanban,
  Mail,
  Wallet,
  Calendar,
  FileText,
  CheckCircle2,
  Clock,
  Search,
  MapPin,
  Bell,
  ArrowRight,
  Users,
  Building2,
  User as UserIcon,
} from "lucide-react";

interface TimelineEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  timeLabel: string;
  type: "letter" | "fund" | "lpj" | "progress";
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: string;
  actionLabel: string;
  href?: string;
  letterRef?: CorrespondenceRequest;
  fundRef?: FundRequest;
}

export default function OrganizationDashboardPage() {
  const router = useRouter();
  const { store, currentUser, permissions, uiPermissions } = useAppData();
  const profile = permissions?.orgRoleProfile;

  // Modals
  const [createProjOpen, setCreateProjOpen] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<CalendarEvent | null>(null);
  const [selectedLetter, setSelectedLetter] = useState<CorrespondenceRequest | null>(null);
  const [selectedFund, setSelectedFund] = useState<FundRequest | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Timeline filters (CeLOE Timeline style)
  const [timelineRange, setTimelineRange] = useState<"all" | "7d" | "30d">("all");
  const [timelineSort, setTimelineSort] = useState<"asc" | "desc">("asc");
  const [timelineSearch, setTimelineSearch] = useState("");

  // Pure Project Manager goes straight to their Project Workspace
  useEffect(() => {
    const primaryHref = permissions?.managedCompartmentId
      ? `/workspace/${permissions.managedCompartmentId}`
      : permissions?.managedFieldId
      ? `/workspace/${permissions.managedFieldId}`
      : permissions?.managedProjectIds?.[0]
      ? `/workspace/projects/${permissions.managedProjectIds[0]}`
      : null;
    if (permissions?.isPureProjectManager && primaryHref) {
      router.replace(primaryHref);
    }
  }, [permissions, router]);

  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  const allCabProjects = store.projects.filter((p) => p.cabinet_id === activeCab?.id);

  // Scope projects strictly by role
  const scopedProjects = useMemo(() => {
    if (profile === "kabid" && permissions?.managedFieldId) {
      return allCabProjects.filter((p) => p.field_id === permissions?.managedFieldId);
    }
    if ((profile === "kakom" || profile === "staff") && permissions?.managedCompartmentId) {
      return allCabProjects.filter((p) => p.compartment_id === permissions?.managedCompartmentId);
    }
    return allCabProjects;
  }, [allCabProjects, profile, permissions?.managedFieldId, permissions?.managedCompartmentId]);

  const scopedProjectIds = useMemo(
    () => new Set(scopedProjects.map((p) => p.id)),
    [scopedProjects]
  );

  // ==================== BLOK 1: PENGUMUMAN HARI INI (FROM KALENDER ORGANISASI 00.01 WIB) ====================
  const calendarEvents = store.calendar_events || [];
  const todayStr = new Date().toISOString().split("T")[0];

  const todayCalendarEvents = useMemo(
    () =>
      calendarEvents
        .filter((ev) => (ev.start_time || "").slice(0, 10) === todayStr)
        .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()),
    [calendarEvents, todayStr]
  );

  const upcomingCalendarEvents = useMemo(
    () =>
      [...calendarEvents]
        .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
        .slice(0, 3),
    [calendarEvents]
  );

  const isShowingToday = todayCalendarEvents.length > 0;
  const announcementItems = isShowingToday
    ? todayCalendarEvents
    : upcomingCalendarEvents.slice(0, 2);

  const isUnitRole = profile === "kakom" || profile === "kabid" || profile === "staff";
  const myComp =
    (profile === "kakom" || profile === "staff") && permissions?.managedCompartmentId
      ? store.compartments.find((c) => c.id === permissions.managedCompartmentId)
      : null;
  const myField =
    profile === "kabid" && permissions?.managedFieldId
      ? store.fields.find((f) => f.id === permissions.managedFieldId)
      : null;
  const myUnitName = myComp?.name || myField?.name || "";
  const unitKeyword = myUnitName
    .replace(/^Kompartemen\s+/i, "")
    .replace(/^Bidang\s+\d+:\s*/i, "")
    .trim()
    .toLowerCase();

  // ==================== KPI SUMMARY (4 Crisp Minimal Cards) ====================
  const pendingLetters = store.correspondence.filter((c) => {
    const isPending = c.status === "submitted" || c.status === "in_review";
    if (!isPending) return false;
    if (!isUnitRole) return true;
    return (
      !c.project_id &&
      (c.submitter_user_id === currentUser?.id ||
        (unitKeyword && c.unit_name.toLowerCase().includes(unitKeyword)))
    );
  });
  const cashBalance = (store.finance_transactions || [])
    .filter((t) => (t.wallet_scope ?? "cabinet") === "cabinet" && t.status === "posted")
    .reduce((acc, t) => {
      if (t.type === "income") return acc + t.amount;
      if (t.type === "expense") return acc - t.amount;
      return acc;
    }, 0);
  const unitWalletBalance = (store.finance_transactions || [])
    .filter((t) => (t.wallet_scope ?? "cabinet") === "unit" && t.status !== "rejected")
    .reduce((acc, t) => (t.type === "income" ? acc + t.amount : acc - t.amount), 0);
  const medpartPaidAccTotal = (store.medpart_submissions || [])
    .filter((m) => m.package_type === "Berbayar" && m.payment_status === "approved")
    .reduce((acc, m) => acc + Number(m.amount || 0), 0);
  const activeProjectsCount = scopedProjects.filter(
    (p) => p.operational_status === "ongoing"
  ).length;
  const projectsWithProgressCount = scopedProjects.filter(
    (p) => (p.progress_notes || []).length > 0
  ).length;
  const revisionLettersCount = store.correspondence.filter(
    (c) => c.status === "revision_needed"
  ).length;

  const correspondenceActivities = store.correspondence_activities || [];
  const kpiCards = useMemo(() => {
    if (profile === "sekum") {
      const doneDocsCount = store.correspondence.filter((c) =>
        ["issued", "completed", "approved"].includes(c.status),
      ).length;
      const revisionCount = store.correspondence.filter(
        (c) => c.status === "revision_needed",
      ).length;
      return [
        {
          label: "Antrean Review Surat",
          value: pendingLetters.length,
          sub: "Justifikasi, Proposal, LPJ & TAK",
          href: "/organization/correspondence",
          icon: Mail,
        },
        {
          label: "Agenda Kegiatan",
          value: correspondenceActivities.length,
          sub: "Tercatat di tracker Persuratan & LPJ",
          href: "/organization/correspondence",
          icon: FileText,
        },
        {
          label: "Selesai / Revisi",
          value: `${doneDocsCount} / ${revisionCount}`,
          sub: `${doneDocsCount} selesai · ${revisionCount} butuh revisi`,
          href: "/organization/correspondence",
          icon: CheckCircle2,
        },
        {
          label: "Jadwal Kalender",
          value: calendarEvents.length,
          sub: "Agenda & rapat pleno",
          href: "/organization/calendar",
          icon: Calendar,
        },
      ];
    }

    if (profile === "bendum") {
      return [
        {
          label: "Saldo Kas Kabinet",
          value: `Rp ${(cashBalance / 1_000_000).toFixed(1)} jt`,
          sub: `Rp ${cashBalance.toLocaleString("id-ID")}`,
          href: "/organization/finance",
          icon: Wallet,
        },
        {
          label: "Audit Event & Tiket",
          value: store.events.length,
          sub: "Rekap per proker & unit",
          href: "/organization/finance/revenue",
          icon: CheckCircle2,
        },
        {
          label: "Medpart Berbayar (ACC)",
          value: `Rp ${(medpartPaidAccTotal / 1_000_000).toFixed(1)} jt`,
          sub: `Non-kas kabinet • Rp ${medpartPaidAccTotal.toLocaleString("id-ID")}`,
          href: "/organization/finance/medpart",
          icon: Clock,
        },
        {
          label: "Saldo Unit & Proker",
          value: `Rp ${(unitWalletBalance / 1_000_000).toFixed(1)} jt`,
          sub: `Pantau ${scopedProjects.length} proker & unit`,
          href: "/organization/finance/units",
          icon: FolderKanban,
        },
      ];
    }

    if (isUnitRole) {
      const workspaceHref =
        (permissions?.managedCompartmentId
          ? `/workspace/${permissions?.managedCompartmentId}`
          : permissions?.managedFieldId
          ? `/workspace/${permissions?.managedFieldId}`
          : null) || "/organization/structure";

      return [
        {
          label: "Proker Unit",
          value: activeProjectsCount,
          sub: `Dari ${scopedProjects.length} proker unit`,
          href: workspaceHref,
          icon: FolderKanban,
        },
        {
          label: "Surat & LPJ Unit",
          value: pendingLetters.length,
          sub: "Khusus pengajuan unit ini",
          href: "/organization/correspondence?scope=unit",
          icon: Mail,
        },
        {
          label: "Keuangan Unit",
          value: `Rp ${(
            (store.finance_transactions || [])
              .filter((t) => {
                if ((t.wallet_scope ?? "cabinet") !== "unit" || t.status === "rejected") return false;
                if (permissions?.managedCompartmentId) return t.compartment_id === permissions.managedCompartmentId && !t.project_id;
                if (permissions?.managedFieldId) return t.field_id === permissions.managedFieldId && !t.project_id && !t.compartment_id;
                return false;
              })
              .reduce((acc, t) => (t.type === "income" ? acc + t.amount : acc - t.amount), 0) / 1_000_000
          ).toFixed(1)} jt`,
          sub: "Saldo kas unit ini",
          href: "/organization/finance?scope=unit",
          icon: Wallet,
        },
        {
          label: "Kegiatan & Kalender",
          value: calendarEvents.length,
          sub: "Agenda internal & kalender",
          href: "/organization/calendar",
          icon: Calendar,
        },
      ];
    }

    if (profile === "top_management") {
      return [
        {
          label: "Proker & Progres",
          value: activeProjectsCount,
          sub: `${scopedProjects.length} total · ${projectsWithProgressCount} isi catatan progres`,
          href: "/organization/structure",
          icon: FolderKanban,
        },
        {
          label: "Persuratan & LPJ",
          value: pendingLetters.length,
          sub: `${correspondenceActivities.length} agenda · ${revisionLettersCount} butuh revisi`,
          href: "/organization/correspondence",
          icon: Mail,
        },
        {
          label: "Saldo Kas Kabinet",
          value: `Rp ${(cashBalance / 1_000_000).toFixed(1)} jt`,
          sub: `Kas pusat • Unit: Rp ${(unitWalletBalance / 1_000_000).toFixed(1)} jt`,
          href: "/organization/finance",
          icon: Wallet,
        },
        {
          label: "Kader Terverifikasi",
          value: store.users.filter((u) => u.cadre_status === "verified").length,
          sub: `${store.compartments.length} kompartemen • ${store.events.length} event`,
          href: "/organization/directory/cadres",
          icon: Users,
        },
      ];
    }

    return [
      {
        label: "Proker Berjalan",
        value: activeProjectsCount,
        sub: `Dari ${scopedProjects.length} total proker`,
        href: (permissions?.managedCompartmentId ? `/workspace/${permissions?.managedCompartmentId}` : permissions?.managedFieldId ? `/workspace/${permissions?.managedFieldId}` : null) || "/organization/structure",
        icon: FolderKanban,
      },
      {
        label: "Persuratan",
        value: pendingLetters.length,
        sub: "Surat dalam proses Sekum",
        href: "/organization/correspondence",
        icon: Mail,
      },
      {
        label: "Kegiatan & Kalender",
        value: calendarEvents.length,
        sub: "Agenda internal & kalender unit",
        href: "/organization/calendar",
        icon: Calendar,
      },
      {
        label: "Kader Terverifikasi",
        value: store.users.filter((u) => u.cadre_status === "verified").length,
        sub: permissions?.canManageCadres
          ? "Klik untuk kelola Database Kader"
          : `${store.compartments.length} kompartemen aktif`,
        href: permissions?.canManageCadres
          ? "/organization/directory/cadres"
          : "/organization/structure",
        icon: Users,
      },
    ];
  }, [
    profile,
    isUnitRole,
    pendingLetters.length,
    revisionLettersCount,
    cashBalance,
    unitWalletBalance,
    medpartPaidAccTotal,
    activeProjectsCount,
    projectsWithProgressCount,
    scopedProjects.length,
    store.correspondence,
    store.events.length,
    correspondenceActivities.length,
    store.finance_transactions,
    store.users,
    store.compartments.length,
    calendarEvents.length,
    permissions?.managedCompartmentId,
    permissions?.managedFieldId,
    permissions?.canManageCadres,
  ]);

  // ==================== BLOK 3: TIMELINE TINDAKAN & JADWAL (CeLOE TIMELINE STYLE) ====================
  const timelineEntries = useMemo(() => {
    const items: TimelineEntry[] = [];

    // 1. Letters requiring action or scoped to user's unit / projects
    store.correspondence.forEach((l) => {
      const inScope =
        profile === "top_management" ||
        profile === "sekum" ||
        (l.project_id && scopedProjectIds.has(l.project_id)) ||
        (l.compartment_id && permissions?.managedCompartmentIds?.includes(l.compartment_id)) ||
        (l.field_id && permissions?.managedFieldIds?.includes(l.field_id)) ||
        l.submitter_user_id === currentUser?.id;
      if (!inScope) return;
      if (!["submitted", "in_review", "revision_needed"].includes(l.status)) return;

      const checked = (l.checklist || []).filter((c) => c.checked).length;
      const total = (l.checklist || []).length;
      const dt = l.updated_at || l.created_at;

      items.push({
        id: `tl-letter-${l.id}`,
        dateKey: dt.slice(0, 10),
        timeLabel: new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }),
        type: "letter",
        title: l.title,
        subtitle: `${l.unit_name} • ${l.routing} • Pengaju: ${l.submitter_name}`,
        badge:
          l.status === "revision_needed"
            ? "Perlu Revisi"
            : `Ceklis ${checked}/${total}`,
        badgeTone:
          l.status === "revision_needed"
            ? "bg-rose-50 text-rose-700 border-rose-200"
            : "bg-amber-50 text-amber-800 border-amber-200",
        actionLabel: permissions?.canReviewLetter ? "Ceklis & Review" : "Lihat Progres",
        letterRef: l,
      });
    });

    // 2. Two-Wallet Transfer notifications in Timeline (replaces legacy RAB clutter)
    (store.finance_transactions || []).forEach((tx) => {
      if ((tx.wallet_scope ?? "cabinet") !== "cabinet" || tx.status === "rejected") return;
      if (tx.transfer_kind !== "unit_claim_from_bendum" && tx.transfer_kind !== "unit_to_bendum") return;
      if (profile !== "bendum" && profile !== "top_management") return;

      items.push({
        id: `tl-tx-${tx.id}`,
        dateKey: tx.date,
        timeLabel: tx.date,
        type: "fund",
        title: `${tx.category} (Rp ${tx.amount.toLocaleString("id-ID")})`,
        subtitle: tx.description || tx.source_account,
        badge:
          tx.transfer_kind === "unit_claim_from_bendum"
            ? "Dicatat Unit Duluan"
            : "Setoran Unit",
        badgeTone:
          tx.transfer_kind === "unit_claim_from_bendum"
            ? "bg-amber-50 text-amber-800 border-amber-200"
            : "bg-emerald-50 text-emerald-800 border-emerald-200",
        actionLabel: "Cek Buku Kas",
        href: "/organization/finance",
      });
    });

    // 3. LPJs awaiting review
    store.lpjs.forEach((lpj) => {
      const inScope =
        profile === "top_management" ||
        permissions?.canReviewLPJ ||
        scopedProjectIds.has(lpj.project_id);
      if (!inScope) return;
      if (!["submitted", "in_review", "revision_needed"].includes(lpj.status)) return;

      const dt = lpj.updated_at || lpj.created_at;
      items.push({
        id: `tl-lpj-${lpj.id}`,
        dateKey: dt.slice(0, 10),
        timeLabel: new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }),
        type: "lpj",
        title: lpj.title,
        subtitle: "Laporan Pertanggungjawaban 7-Bagian",
        badge: lpj.status === "revision_needed" ? "Revisi LPJ" : "Review LPJ",
        badgeTone: "bg-purple-50 text-purple-800 border-purple-200",
        actionLabel: "Periksa LPJ",
        href: `/organization/lpj/${lpj.id}`,
      });
    });

    // 4. Latest Project Progress Notes (gives Executive, Kabid & Kakom direct visibility without duplicate calendar noise)
    scopedProjects.forEach((proj) => {
      const notes = proj.progress_notes || [];
      if (notes.length === 0) return;
      const latest = notes[0];
      const dt = latest.created_at || proj.start_date || new Date().toISOString();
      items.push({
        id: `tl-prog-${proj.id}-${latest.id}`,
        dateKey: dt.slice(0, 10),
        timeLabel: new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }),
        type: "progress",
        title: `Progres Proker: ${proj.name}`,
        subtitle: `${latest.stage} • ${latest.achievements || "Catatan perkembangan tercatat"}`,
        badge: latest.stage,
        badgeTone: "bg-[#F8EFF1] text-brand-burgundy border-[#EBD8DD]",
        actionLabel: "Buka Progres",
        href: `/workspace/projects/${proj.id}?tab=overview`,
      });
    });

    // Apply search & time range filter
    const nowMs = Date.now();
    const filtered = items.filter((item) => {
      if (timelineRange !== "all") {
        const diffDays =
          Math.abs(new Date(item.dateKey).getTime() - nowMs) / (1000 * 60 * 60 * 24);
        if (timelineRange === "7d" && diffDays > 7) return false;
        if (timelineRange === "30d" && diffDays > 30) return false;
      }
      if (timelineSearch.trim()) {
        const q = timelineSearch.trim().toLowerCase();
        if (
          !item.title.toLowerCase().includes(q) &&
          !item.subtitle.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    // Sort by date
    filtered.sort((a, b) => {
      const diff = a.dateKey.localeCompare(b.dateKey);
      return timelineSort === "asc" ? diff : -diff;
    });

    return filtered;
  }, [
    store.correspondence,
    store.finance_transactions,
    store.lpjs,
    scopedProjects,
    profile,
    scopedProjectIds,
    currentUser?.id,
    permissions?.canReviewLetter,
    permissions?.isBendum,
    permissions?.canReviewLPJ,
    permissions?.managedCompartmentIds,
    permissions?.managedFieldIds,
    timelineRange,
    timelineSort,
    timelineSearch,
  ]);

  // Group timeline entries by dateKey (CeLOE Timeline grouped by Date headings!)
  const groupedTimeline = useMemo(() => {
    const map = new Map<string, TimelineEntry[]>();
    timelineEntries.slice(0, 12).forEach((entry) => {
      const arr = map.get(entry.dateKey) || [];
      arr.push(entry);
      map.set(entry.dateKey, arr);
    });
    return Array.from(map.entries());
  }, [timelineEntries]);

  return (
    <div className="space-y-4 sm:space-y-6 pb-8">
      {/* Compact Welcome Header + Cabinet Identity */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EDE4DF]">
        <div className="space-y-0.5">
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8C563E] font-bold">
            {activeCab?.name || "Kabinet Arthakarsa"} ({activeCab?.period || "2026/2027"}) •{" "}
            {(permissions?.orgRoleProfile || "Organisasi")}
          </span>
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            Selamat Datang, {(currentUser?.name || "").split(" ")[0]}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {profile === "sekum" && (
            <div className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E6DCD6] text-xs sm:text-sm text-wine-950">
              <Wallet className="w-4 h-4 text-brand-burgundy shrink-0" />
              <span className="text-[#5E524E] font-medium">Kas Kabinet:</span>
              <strong className="font-mono font-bold text-brand-burgundy tabular-nums">
                Rp {cashBalance.toLocaleString("id-ID")}
              </strong>
            </div>
          )}

          <Link
            href="/organization/calendar"
            className="min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-xs sm:text-sm font-semibold text-wine-950 hover:text-brand-burgundy transition-colors"
          >
            <Calendar className="w-4 h-4 text-brand-burgundy" />
            <span>Kegiatan &amp; Kalender</span>
          </Link>
        </div>
      </div>

      {toastMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 4 Hierarchical Role KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          const isPrimary = idx === 0;
          return (
            <Link
              key={card.label}
              href={card.href}
              className={`group p-3 sm:p-4 rounded-xl transition-colors space-y-1.5 ${
                isPrimary
                  ? "border border-[#3D0F16] bg-gradient-to-br from-[#5A1722] via-[#47111A] to-[#2E0A10] text-white"
                  : "bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-mono uppercase tracking-wider font-bold ${
                    isPrimary ? "text-[#F5D6A8]" : "text-brand-burgundy"
                  }`}
                >
                  {card.label}
                </span>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isPrimary
                      ? "bg-white/15 border border-[#E8B577]/30 text-[#E8B577]"
                      : "bg-[#F8EFF1] text-brand-burgundy"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <strong
                className={`font-serif text-lg sm:text-2xl font-bold block truncate tabular-nums ${
                  isPrimary ? "text-white" : "text-wine-950"
                }`}
              >
                {card.value}
              </strong>
              <span
                className={`text-[11px] block truncate ${
                  isPrimary ? "text-white/80" : "text-[#5E524E]"
                }`}
              >
                {card.sub}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Executive Financial & Operations Monitoring Strip (Ketum, Waketum & Sekjen) */}
      {profile === "top_management" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {[
            {
              label: "Kas Pengurus",
              desc: "Pantau termin 1–3 pengurus",
              href: "/organization/finance/kas",
            },
            {
              label: "Keuangan Unit",
              desc: `Saldo: Rp ${(unitWalletBalance / 1_000_000).toFixed(1)} jt`,
              href: "/organization/finance/units",
            },
            {
              label: "Audit Tiket Event",
              desc: `${store.events.length} event tercatat`,
              href: "/organization/finance/revenue",
            },
            {
              label: "Audit Medpart",
              desc: `Rp ${medpartPaidAccTotal.toLocaleString("id-ID")}`,
              href: "/organization/finance/medpart",
            },
            {
              label: "Statistik & Laporan",
              desc: "Rekap kinerja & PDF/CSV",
              href: "/organization/reports",
            },
          ].map((quick) => (
            <Link
              key={quick.href}
              href={quick.href}
              className="group p-3.5 rounded-2xl bg-white border border-[#E2D7D0] hover:border-brand-burgundy/45 shadow-2xs flex items-center justify-between gap-2 transition-colors"
            >
              <div className="min-w-0">
                <strong className="text-xs font-bold text-wine-950 group-hover:text-brand-burgundy block truncate">
                  {quick.label}
                </strong>
                <span className="text-[11px] text-neutral-dark block truncate">
                  {quick.desc}
                </span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#8C563E] group-hover:text-brand-burgundy shrink-0" />
            </Link>
          ))}
        </div>
      )}

      {/* Inherited / Assigned 7 Special Services Quick Strip (Kabid, Kakom, Staff) */}
      {isUnitRole && (permissions?.assignedSpecialServices?.length ?? 0) > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-[0.14em] font-bold text-brand-burgundy">
              {profile === "kabid"
                ? `Layanan Khusus Bidang (${permissions?.assignedSpecialServices?.length ?? 0})`
                : `Layanan Khusus Unit (${permissions?.assignedSpecialServices?.length ?? 0})`}
            </span>
            <span className="text-[11px] text-[#5E524E]">
              {profile === "kabid"
                ? "Terintegrasi dari kompartemen di bawah bidang • Pantau & Edit"
                : "Akses layanan yang diberikan oleh Admin"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {SPECIAL_SERVICES_CATALOG.filter((svc) =>
              permissions?.assignedSpecialServices?.includes(svc.key),
            ).map((svc) => {
              const ownerName = uiPermissions?.serviceOwnerLabels?.[svc.key];
              return (
                <Link
                  key={svc.key}
                  href={svc.href}
                  className="group p-3.5 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45 flex items-center justify-between gap-2.5 transition-colors"
                >
                  <div className="min-w-0">
                    <strong className="text-xs sm:text-sm font-bold text-wine-950 group-hover:text-brand-burgundy block truncate">
                      {svc.shortLabel}
                    </strong>
                    <span className="text-[11px] text-[#5E524E] block truncate">
                      {ownerName && ownerName !== "Belum ditetapkan"
                        ? `Unit: ${ownerName}`
                        : svc.title}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#8C563E] group-hover:text-brand-burgundy shrink-0" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Widescreen 2-Column Layout: Main Proker & Timeline (Left 8 cols) + Pengumuman Sticky Rail (Right 4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 xl:gap-8 items-start">
        <div className="xl:col-span-8 min-w-0 space-y-8">
          {/* ==================== BLOK 2: OVERVIEW PROGRAM KERJA (CeLOE COURSE OVERVIEW STYLE!) ==================== */}
          <ProjectCardGrid
            store={store}
            projects={scopedProjects}
            showFieldFilter={profile === "top_management" || profile === "sekum" || profile === "bendum"}
            showCompartmentFilter={profile !== "kakom" && profile !== "staff"}
            canCreateProject={permissions?.isKakom}
            onCreateProject={() => setCreateProjOpen(true)}
            title={
              profile === "kakom" || profile === "staff"
                ? "Program Kerja Kompartemen Saya"
                : profile === "kabid"
                ? "Program Kerja Bidang Saya"
                : "Overview Program Kerja Kabinet"
            }
            subtitle="Klik kartu program kerja untuk membuka workspace Proker (Progres, Roster, Event, Persuratan & LPJ, Keuangan, Kegiatan & Kalender)."
          />

          {/* ==================== BLOK 3: TIMELINE TINDAKAN & JADWAL MENDATANG (CeLOE TIMELINE STYLE!) ==================== */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-wine-950 tracking-tight">
                  Timeline Tindak Lanjut &amp; Progres
                </h2>
                <p className="text-sm text-neutral-dark">
                  Antrean persuratan, mutasi kas unit, LPJ, dan laporan progres proker terbaru dikelompokkan berdasarkan tanggal.
                </p>
              </div>
            </div>

            {/* Timeline Controls */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
              <select
                value={timelineRange}
                onChange={(e) => setTimelineRange(e.target.value as "all" | "7d" | "30d")}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E2D7D0] text-sm text-wine-950 font-medium"
              >
                <option value="all">Semua Waktu</option>
                <option value="7d">7 Hari Terdekat</option>
                <option value="30d">30 Hari Terdekat</option>
              </select>

              <select
                value={timelineSort}
                onChange={(e) => setTimelineSort(e.target.value as "asc" | "desc")}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E2D7D0] text-sm text-wine-950 font-medium"
              >
                <option value="asc">Urutkan: Tanggal Terdekat</option>
                <option value="desc">Urutkan: Terbaru</option>
              </select>

              <div className="relative col-span-2 sm:flex-1 sm:min-w-[220px] sm:max-w-md">
                <Search className="w-4 h-4 text-[#6B6260] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={timelineSearch}
                  onChange={(e) => setTimelineSearch(e.target.value)}
                  placeholder="Cari surat, mutasi unit, LPJ, atau progres proker..."
                  className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl bg-white border border-[#E2D7D0] text-sm text-wine-950"
                />
              </div>
            </div>

            {/* Grouped Timeline Card */}
            <div className="rounded-xl bg-white border border-[#E6DCD6] divide-y divide-[#EDE4DF]">
              {groupedTimeline.length > 0 ? (
                groupedTimeline.map(([dateKey, entries]) => {
                  const formattedDate = new Date(dateKey + "T00:00:00").toLocaleDateString("id-ID", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  });

                  return (
                    <div key={dateKey} className="p-3.5 sm:p-5 space-y-3">
                      <h3 className="font-serif text-sm sm:text-base font-bold text-wine-950">
                        {formattedDate}
                      </h3>

                      <div className="divide-y divide-[#EDE4DF]">
                        {entries.map((entry) => {
                          const Icon =
                            entry.type === "letter"
                              ? Mail
                              : entry.type === "fund"
                              ? Wallet
                              : entry.type === "lpj"
                              ? FileText
                              : FolderKanban;

                          const iconTone =
                            entry.type === "letter"
                              ? "bg-brand-burgundy/10 text-brand-burgundy"
                              : entry.type === "fund"
                              ? "bg-emerald-50 text-emerald-700"
                              : entry.type === "lpj"
                              ? "bg-purple-50 text-purple-700"
                              : "bg-[#F8EFF1] text-brand-burgundy";

                          const handleClick = () => {
                            if (entry.letterRef) setSelectedLetter(entry.letterRef);
                            else if (entry.fundRef) setSelectedFund(entry.fundRef);
                            else if (entry.href) router.push(entry.href);
                          };

                          return (
                            <div
                              key={entry.id}
                              className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconTone}`}
                                >
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <strong className="text-wine-950 font-semibold leading-snug text-xs sm:text-sm">
                                      {entry.title}
                                    </strong>
                                    {entry.badge && (
                                      <span
                                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                          entry.badgeTone ||
                                          "bg-[#FAF6F3] text-wine-950 border-[#E6DCD6]"
                                        }`}
                                      >
                                        {entry.badge}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#5E524E] truncate">
                                    {entry.subtitle}
                                  </p>
                                  <span className="text-[11px] font-mono text-[#5E524E] block">
                                    {entry.timeLabel} WIB
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={handleClick}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-brand-burgundy/35 bg-white text-brand-burgundy hover:bg-brand-burgundy hover:text-white text-xs font-semibold transition-colors shrink-0 self-start sm:self-center cursor-pointer"
                              >
                                {entry.actionLabel}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-xs sm:text-sm text-[#5E524E]">
                  Tidak ada tindakan atau jadwal yang sesuai filter timeline saat ini.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Sticky Column (4 cols on xl): Pengumuman Kegiatan Hari Ini */}
        <aside className="xl:col-span-4 xl:sticky xl:top-24 space-y-4">
          <section className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3.5">
            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#EDE4DF]">
              <div className="space-y-1">
                <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-brand-burgundy" />
                  <span>Pengumuman Kegiatan</span>
                </h2>
                <span className="inline-block text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                  {isShowingToday
                    ? "Aktif 00.01 WIB • Kalender"
                    : "Jadwal Terdekat • Kalender"}
                </span>
              </div>
              <Link
                href="/organization/calendar"
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1 shrink-0 pt-1"
              >
                <span>Semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {announcementItems.length > 0 ? (
              <div className="divide-y divide-[#EDE4DF]">
                {announcementItems.map((ev) => {
                  const dt = new Date(ev.start_time);
                  const dayNum = dt.toLocaleDateString("id-ID", { day: "numeric" });
                  const monthShort = dt.toLocaleDateString("id-ID", {
                    month: "short",
                  });
                  const timeStr = dt.toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });
                  const origin = resolveCalendarEventOrigin(ev, {
                    projects: store.projects,
                    compartments: store.compartments,
                    fields: store.fields,
                    users: store.users,
                  });

                  return (
                    <div
                      key={ev.id}
                      className="py-3 first:pt-0 last:pb-0 space-y-2.5"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-12 text-center py-1.5 px-1 rounded-lg bg-[#FAF6F3] border border-[#EDE4DF] shrink-0">
                          <strong className="font-serif text-lg font-bold text-wine-950 leading-none block">
                            {dayNum}
                          </strong>
                          <span className="text-[11px] font-semibold text-brand-burgundy uppercase block mt-0.5">
                            {monthShort}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                              {ev.category}
                            </span>
                            <span className="text-xs font-mono text-[#5E524E]">
                              {timeStr} WIB
                            </span>
                          </div>
                          <h3 className="font-serif text-sm sm:text-base font-bold text-wine-950 leading-snug">
                            {ev.title}
                          </h3>
                          <p className="text-xs text-[#5E524E] inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#8C563E] shrink-0" />
                            <span className="truncate">{ev.location || "Lokasi menyusul"}</span>
                          </p>
                          <div className="pt-0.5 space-y-0.5 text-[11px] text-[#5E524E]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Building2 className="w-3 h-3 text-brand-burgundy shrink-0" />
                              <span className="truncate">
                                <span className="font-semibold text-wine-950">
                                  {origin.unitLevelBadge}:
                                </span>{" "}
                                {origin.organizerLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UserIcon className="w-3 h-3 text-[#8C563E] shrink-0" />
                              <span className="truncate">
                                Pembuat:{" "}
                                <strong className="font-semibold text-wine-950">
                                  {origin.creatorName || "Pengurus Kabinet"}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedAnnouncement(ev)}
                        className="w-full min-h-[38px] px-4 py-1.5 rounded-full border border-brand-burgundy/40 bg-white text-brand-burgundy hover:bg-brand-burgundy hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Lihat Detail
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 rounded-lg bg-[#FAF6F3] border border-dashed border-[#E6DCD6] text-xs sm:text-sm text-[#5E524E] text-center">
                Belum ada kegiatan yang dijadwalkan pada Kalender.
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* ==================== MODALS ==================== */}
      {currentUser && (
        <CreateProjectModal
          isOpen={createProjOpen}
          onClose={() => setCreateProjOpen(false)}
          store={store}
          currentUser={currentUser}
          defaultCompartmentId={permissions?.managedCompartmentId}
          onCreated={(name) =>
            setToastMsg(`Draf Program Kerja "${name}" berhasil dibuat dan muncul di Overview Proker.`)
          }
        />
      )}

      <LetterDetailModal
        letter={selectedLetter}
        onClose={() => setSelectedLetter(null)}
        store={store}
        currentUser={currentUser}
        canReviewLetter={Boolean(permissions?.canReviewLetter)}
        onUpdated={(msg) => setToastMsg(msg)}
      />

      <FundRequestDetailModal
        request={selectedFund}
        onClose={() => setSelectedFund(null)}
        store={store}
        currentUser={currentUser}
        isBendum={Boolean(permissions?.isBendum)}
        canConfirmReceipt={Boolean(
          selectedFund &&
          (selectedFund.submitter_user_id === currentUser?.id || permissions?.isKakom)
        )}
        onUpdated={(msg) => setToastMsg(msg)}
      />

      {/* Calendar Announcement Detail Modal */}
      <EditorialModal
        isOpen={!!selectedAnnouncement}
        onClose={() => setSelectedAnnouncement(null)}
        badge={selectedAnnouncement?.category || "Kalender Organisasi"}
        title={selectedAnnouncement?.title || "Detail Jadwal"}
        subtitle="Sumber: Kalender Organisasi HIPMI PT Telkom (sinkron otomatis mulai 00.01 WIB)"
        maxWidth="md"
        footer={
          <>
            <Link
              href="/organization/calendar"
              onClick={() => setSelectedAnnouncement(null)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Buka Kalender
            </Link>
            <button
              type="button"
              onClick={() => setSelectedAnnouncement(null)}
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
            >
              Tutup
            </button>
          </>
        }
      >
        {selectedAnnouncement &&
          (() => {
            const origin = resolveCalendarEventOrigin(selectedAnnouncement, {
              projects: store.projects,
              compartments: store.compartments,
              fields: store.fields,
              users: store.users,
            });
            return (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5]">
                    <span className="text-[10px] font-mono uppercase text-[#5C5350] block">
                      Penyelenggara / Unit ({origin.unitLevelBadge})
                    </span>
                    <strong className="text-wine-950">{origin.organizerLabel}</strong>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5]">
                    <span className="text-[10px] font-mono uppercase text-[#5C5350] block">
                      Pembuat Agenda
                    </span>
                    <strong className="text-wine-950">
                      {origin.creatorName || "Pengurus Kabinet"}
                    </strong>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5]">
                    <span className="text-[10px] font-mono uppercase text-[#5C5350] block">
                      Waktu Mulai
                    </span>
                    <strong className="text-wine-950">
                      {new Date(selectedAnnouncement.start_time).toLocaleString("id-ID", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      })}{" "}
                      WIB
                    </strong>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5]">
                    <span className="text-[10px] font-mono uppercase text-[#5C5350] block">
                      Lokasi
                    </span>
                    <strong className="text-wine-950">
                      {selectedAnnouncement.location || "Menyesuaikan"}
                    </strong>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5]">
                  <strong className="text-wine-950 block mb-1">Keterangan Kegiatan</strong>
                  <p className="text-neutral-dark leading-relaxed">
                    {selectedAnnouncement.description || "Tidak ada catatan tambahan."}
                  </p>
                </div>
              </div>
            );
          })()}
      </EditorialModal>
    </div>
  );
}
