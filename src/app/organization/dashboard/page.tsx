"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppData } from "@/lib/client/app-data";
import { ProjectCardGrid } from "@/components/organization/project-card-grid";
import { CreateProjectModal } from "@/components/organization/create-project-modal";
import { LetterDetailModal } from "@/components/organization/letter-modals";
import { FundRequestDetailModal } from "@/components/organization/finance-modals";
import { EditorialModal } from "@/components/ui/editorial-modal";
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
} from "lucide-react";

interface TimelineEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  timeLabel: string;
  type: "letter" | "fund" | "lpj" | "calendar";
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: string;
  actionLabel: string;
  href?: string;
  letterRef?: CorrespondenceRequest;
  fundRef?: FundRequest;
  calendarRef?: CalendarEvent;
}

export default function OrganizationDashboardPage() {
  const router = useRouter();
  const { store, currentUser, permissions } = useAppData();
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

  // ==================== KPI SUMMARY (4 Crisp Minimal Cards) ====================
  const pendingLetters = store.correspondence.filter(
    (c) => c.status === "submitted" || c.status === "in_review"
  );
  const pendingFunds = store.fund_requests.filter(
    (f) => f.status === "submitted" || f.status === "in_review" || f.status === "approved"
  );
  const cashBalance = store.finance_transactions.reduce((acc, t) => {
    if (t.type === "income") return acc + t.amount;
    if (t.type === "expense") return acc - t.amount;
    return acc;
  }, 0);
  const activeProjectsCount = scopedProjects.filter(
    (p) => p.operational_status === "ongoing"
  ).length;

  const kpiCards = useMemo(() => {
    if (profile === "sekum") {
      return [
        {
          label: "Antrean Surat",
          value: pendingLetters.length,
          sub: "Menunggu ceklis & review",
          href: "/organization/correspondence",
          icon: Mail,
        },
        {
          label: "Surat Terbit",
          value: store.correspondence.filter((c) => ["issued", "completed"].includes(c.status)).length,
          sub: "Nomor resmi aktif",
          href: "/organization/correspondence/requests",
          icon: CheckCircle2,
        },
        {
          label: "Dokumen & LPJ",
          value: store.documents.length + store.lpjs.length,
          sub: "Arsip kabinet",
          href: "/organization/documents",
          icon: FileText,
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
          label: "RAB Menunggu",
          value: pendingFunds.length,
          sub: "Perlu review / pencairan",
          href: "/organization/finance/requests",
          icon: Clock,
        },
        {
          label: "Total Transaksi",
          value: store.finance_transactions.length,
          sub: "Tercatat beserta bukti",
          href: "/organization/finance/transactions",
          icon: CheckCircle2,
        },
        {
          label: "Proker Aktif",
          value: activeProjectsCount,
          sub: `Dari ${scopedProjects.length} proker`,
          href: "/organization/finance/reports",
          icon: FolderKanban,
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
        label: "Pengajuan RAB",
        value: pendingFunds.length,
        sub: "Dana menunggu proses",
        href: "/organization/finance",
        icon: Wallet,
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
    pendingLetters.length,
    pendingFunds.length,
    cashBalance,
    activeProjectsCount,
    scopedProjects.length,
    store.correspondence,
    store.documents.length,
    store.lpjs.length,
    store.finance_transactions.length,
    store.users,
    store.compartments.length,
    calendarEvents.length,
    (permissions?.managedCompartmentId ? `/workspace/${permissions?.managedCompartmentId}` : permissions?.managedFieldId ? `/workspace/${permissions?.managedFieldId}` : null),
  ]);

  // ==================== BLOK 3: TIMELINE TINDAKAN & JADWAL (CeLOE TIMELINE STYLE) ====================
  const timelineEntries = useMemo(() => {
    const items: TimelineEntry[] = [];

    // 1. Letters requiring action or scoped to user's projects
    store.correspondence.forEach((l) => {
      const inScope =
        profile === "top_management" ||
        profile === "sekum" ||
        (l.project_id && scopedProjectIds.has(l.project_id)) ||
        l.submitter_user_id === currentUser?.id;
      if (!inScope) return;
      if (!["submitted", "in_review", "revision_needed"].includes(l.status)) return;

      const checked = (l.checklist || []).filter((c) => c.checked).length;
      const total = (l.checklist || []).length;
      const dt = l.updated_at || l.created_at;

      items.push({
        id: `tl-letter-${l.id}`,
        dateKey: dt.slice(0, 10),
        timeLabel: new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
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

    // 2. Fund Requests requiring review, disbursement, or receipt confirmation
    store.fund_requests.forEach((f) => {
      const inScope =
        profile === "top_management" ||
        profile === "bendum" ||
        (f.project_id && scopedProjectIds.has(f.project_id)) ||
        f.submitter_user_id === currentUser?.id;
      if (!inScope) return;
      if (!["submitted", "in_review", "approved", "partially_disbursed", "fully_disbursed", "revision_needed"].includes(f.status)) {
        return;
      }

      const dt = f.updated_at || f.created_at;
      const needsConfirm = f.status === "partially_disbursed";
      const needsSettle = f.status === "fully_disbursed";
      items.push({
        id: `tl-fund-${f.id}`,
        dateKey: dt.slice(0, 10),
        timeLabel: new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        type: "fund",
        title: `${f.purpose} (Rp ${f.requested_amount.toLocaleString("id-ID")})`,
        subtitle: `${f.unit_name} • Pengaju: ${f.submitter_name}`,
        badge: needsSettle
          ? "Menunggu Settled"
          : needsConfirm
          ? "Konfirmasi Terima"
          : f.status === "approved"
          ? "Siap Cairkan"
          : f.status === "revision_needed"
          ? "Revisi RAB"
          : "Review Bendum",
        badgeTone: needsSettle || needsConfirm
          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
          : f.status === "revision_needed"
          ? "bg-rose-50 text-rose-700 border-rose-200"
          : "bg-sky-50 text-sky-800 border-sky-200",
        actionLabel: permissions?.isBendum
          ? needsSettle
            ? "Tandai Settled"
            : "Review / Cairkan"
          : needsConfirm
          ? "Konfirmasi Terima"
          : "Rincian RAB",
        fundRef: f,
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
        timeLabel: new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        type: "lpj",
        title: lpj.title,
        subtitle: "Laporan Pertanggungjawaban 7-Bagian",
        badge: lpj.status === "revision_needed" ? "Revisi LPJ" : "Review LPJ",
        badgeTone: "bg-purple-50 text-purple-800 border-purple-200",
        actionLabel: "Periksa LPJ",
        href: `/organization/lpj/${lpj.id}`,
      });
    });

    // 4. Calendar Pleno / Scheduled Activities
    calendarEvents.forEach((ev) => {
      const dt = ev.start_time || new Date().toISOString();
      items.push({
        id: `tl-cal-${ev.id}`,
        dateKey: dt.slice(0, 10),
        timeLabel: new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        type: "calendar",
        title: ev.title,
        subtitle: `${ev.category} • ${ev.location || "Lokasi menyesuaikan"}`,
        badge: ev.category,
        badgeTone: "bg-[#FCF8F6] text-wine-950 border-[#E9E1DC]",
        actionLabel: "Detail Jadwal",
        calendarRef: ev,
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
    store.fund_requests,
    store.lpjs,
    calendarEvents,
    profile,
    scopedProjectIds,
    currentUser?.id,
    permissions?.canReviewLetter,
    permissions?.isBendum,
    permissions?.canReviewLPJ,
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
    <div className="space-y-8 pb-14">
      {/* Compact Welcome Header + Cabinet Identity */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
            {activeCab?.name || "Kabinet Arthakarsa"} ({activeCab?.period || "2026/2027"}) •{" "}
            {(permissions?.orgRoleProfile || "Organisasi")}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Selamat Datang, {(currentUser?.name || "").split(" ")[0]}
          </h1>
        </div>

        <Link
          href="/organization/calendar"
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 hover:text-brand-burgundy shadow-xs self-start sm:self-auto transition-colors"
        >
          <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
          <span>Buka Kalender Organisasi</span>
        </Link>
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          const kpiTones = [
            {
              card: "border-[#3D0F16] bg-gradient-to-br from-[#5A1722] via-[#47111A] to-[#2E0A10] text-white shadow-[0_8px_24px_rgba(61,15,22,0.16)]",
              label: "text-[#F5D6A8]",
              iconBox: "bg-white/15 border border-[#E8B577]/30 text-[#E8B577]",
              value: "text-white",
              sub: "text-white/80",
            },
            {
              card: "bg-[#FBF2F4] border border-[#E6CCD3] border-t-[3px] border-t-[#5A1722] shadow-[0_4px_16px_rgba(90,23,34,0.06)] hover:border-brand-burgundy",
              label: "text-brand-burgundy",
              iconBox: "bg-[#F2DCE1] text-brand-burgundy",
              value: "text-wine-950",
              sub: "text-[#693D45]",
            },
            {
              card: "bg-[#FDF7EE] border border-[#EAD5B7] border-t-[3px] border-t-[#B8734E] shadow-[0_4px_16px_rgba(184,115,78,0.06)] hover:border-[#B8734E]",
              label: "text-[#7E4725]",
              iconBox: "bg-[#F6E4CC] text-[#8C4D27]",
              value: "text-wine-950",
              sub: "text-[#6E4932]",
            },
            {
              card: "bg-[#F2F9F5] border border-[#C6E2D3] border-t-[3px] border-t-[#2F7A59] shadow-[0_4px_16px_rgba(47,122,89,0.06)] hover:border-[#2F7A59]",
              label: "text-[#225E44]",
              iconBox: "bg-[#DCF0E4] text-[#225E44]",
              value: "text-[#153B2A]",
              sub: "text-[#35634E]",
            },
          ];
          const tone = kpiTones[idx % kpiTones.length];
          return (
            <Link
              key={card.label}
              href={card.href}
              className={`group p-4 sm:p-5 rounded-2xl hover:-translate-y-0.5 transition-all space-y-2 ${tone.card}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-mono uppercase tracking-wider font-bold ${tone.label}`}>
                  {card.label}
                </span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${tone.iconBox}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <strong className={`font-serif text-xl sm:text-2xl font-bold block truncate ${tone.value}`}>
                {card.value}
              </strong>
              <span className={`text-[11px] block truncate ${tone.sub}`}>{card.sub}</span>
            </Link>
          );
        })}
      </div>

      {/* ==================== BLOK 1: PENGUMUMAN HARI INI (OTOMATIS DARI KALENDER 00.01 WIB — CeLOE STYLE!) ==================== */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-wine-950 flex items-center gap-2">
              <Bell className="w-4 h-4 text-brand-burgundy" />
              <span>Pengumuman Kegiatan Hari Ini</span>
            </h2>
            <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
              {isShowingToday
                ? "Aktif 00.01 WIB • Kalender"
                : "Jadwal Terdekat • Kalender"}
            </span>
          </div>
          <Link
            href="/organization/calendar"
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <span>Lihat semua di Kalender</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {announcementItems.length > 0 ? (
          <div className="space-y-3">
            {announcementItems.map((ev) => {
              const dt = new Date(ev.start_time);
              const dayNum = dt.toLocaleDateString("id-ID", { day: "numeric" });
              const monthYear = dt.toLocaleDateString("id-ID", {
                month: "long",
                year: "numeric",
              });
              const timeStr = dt.toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <div
                  key={ev.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2D7D0] shadow-[0_4px_18px_rgba(61,15,22,0.04)] hover:border-brand-burgundy/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 min-w-0">
                    {/* Responsive Date Box: inline pill bar on mobile, signature block on sm+ */}
                    <div className="w-full sm:w-28 flex sm:block items-center justify-between gap-2 sm:text-center py-2 px-3 sm:px-2.5 rounded-xl bg-[#FAF6F3] border border-[#E7DDD5] shrink-0">
                      <div className="flex sm:block items-baseline gap-1.5">
                        <strong className="font-serif text-lg sm:text-2xl font-bold text-wine-950 leading-none">
                          {dayNum}
                        </strong>
                        <span className="text-[11px] font-semibold text-brand-burgundy sm:block sm:mt-1 leading-tight">
                          {monthYear}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono font-semibold text-[#5C5350] sm:block sm:mt-0.5 uppercase">
                        {timeStr} WIB
                      </span>
                    </div>

                    {/* Announcement Content */}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                          {ev.category}
                        </span>
                        <span className="text-[11px] text-neutral-dark inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#8C563E]" />
                          <span>{ev.location || "Lokasi menyusul"}</span>
                        </span>
                      </div>
                      <h3 className="font-serif text-base sm:text-lg font-bold text-wine-950 leading-snug">
                        {ev.title}
                      </h3>
                      <p className="text-xs text-neutral-dark line-clamp-2 leading-relaxed">
                        {ev.description || "Kegiatan resmi terjadwal pada Kalender Organisasi HIPMI PT Telkom."}
                      </p>
                    </div>
                  </div>

                  {/* CeLOE Signature Right Outlined Action Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedAnnouncement(ev)}
                    className="min-h-[40px] px-4 py-2 rounded-full border border-brand-burgundy/40 text-brand-burgundy hover:bg-brand-burgundy hover:text-white text-xs font-semibold transition-colors shrink-0 self-start sm:self-center"
                  >
                    Lihat Detail
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-white border border-dashed border-[#E9E1DC] text-xs text-neutral-dark text-center">
            Belum ada kegiatan yang dijadwalkan pada Kalender Organisasi.
          </div>
        )}
      </section>

      {/* ==================== BLOK 2: OVERVIEW PROGRAM KERJA (CeLOE COURSE OVERVIEW STYLE!) ==================== */}
      <ProjectCardGrid
        store={store}
        projects={scopedProjects}
        showFieldFilter={profile === "top_management" || profile === "sekum" || profile === "bendum"}
        showCompartmentFilter={profile !== "kakom" && profile !== "staff"}
        canCreateProject={permissions?.isKakom}
        onCreateProject={() => setCreateProjOpen(true)}
        title={
          profile === "kakom"
            ? "Program Kerja Kompartemen Saya"
            : profile === "kabid"
            ? "Program Kerja Bidang Saya"
            : "Overview Program Kerja Kabinet"
        }
        subtitle="Klik kartu program kerja untuk membuka ruang kerja Project 360 (7 tab: Progres, Roster, Event, Persuratan, Keuangan, LPJ, Riwayat)."
      />

      {/* ==================== BLOK 3: TIMELINE TINDAKAN & JADWAL MENDATANG (CeLOE TIMELINE STYLE!) ==================== */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-wine-950 tracking-tight">
              Timeline Tindakan &amp; Jadwal
            </h2>
            <p className="text-xs text-neutral-dark">
              Antrean persuratan, pengajuan RAB, LPJ, serta jadwal rapat organisasi dikelompokkan berdasarkan tanggal.
            </p>
          </div>
          <Link
            href="/organization/action-center"
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <span>Buka Action Center</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Timeline Controls */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <select
            value={timelineRange}
            onChange={(e) => setTimelineRange(e.target.value as "all" | "7d" | "30d")}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E2D7D0] text-xs text-wine-950 font-medium"
          >
            <option value="all">Semua Waktu</option>
            <option value="7d">7 Hari Terdekat</option>
            <option value="30d">30 Hari Terdekat</option>
          </select>

          <select
            value={timelineSort}
            onChange={(e) => setTimelineSort(e.target.value as "asc" | "desc")}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E2D7D0] text-xs text-wine-950 font-medium"
          >
            <option value="asc">Urutkan: Tanggal Terdekat</option>
            <option value="desc">Urutkan: Terbaru</option>
          </select>

          <div className="relative col-span-2 sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#6B6260] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={timelineSearch}
              onChange={(e) => setTimelineSearch(e.target.value)}
              placeholder="Cari surat, RAB, LPJ, atau rapat..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E2D7D0] text-xs text-wine-950"
            />
          </div>
        </div>

        {/* Grouped Timeline Card */}
        <div className="rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] divide-y divide-[#E7DDD5]">
          {groupedTimeline.length > 0 ? (
            groupedTimeline.map(([dateKey, entries]) => {
              const formattedDate = new Date(dateKey + "T00:00:00").toLocaleDateString("id-ID", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              });

              return (
                <div key={dateKey} className="p-5 sm:p-6 space-y-4">
                  <h3 className="font-serif text-sm sm:text-base font-bold text-wine-950">
                    {formattedDate}
                  </h3>

                  <div className="space-y-3">
                    {entries.map((entry) => {
                      const Icon =
                        entry.type === "letter"
                          ? Mail
                          : entry.type === "fund"
                          ? Wallet
                          : entry.type === "lpj"
                          ? FileText
                          : Calendar;

                      const iconTone =
                        entry.type === "letter"
                          ? "bg-brand-burgundy/10 text-brand-burgundy"
                          : entry.type === "fund"
                          ? "bg-emerald-50 text-emerald-700"
                          : entry.type === "lpj"
                          ? "bg-purple-50 text-purple-700"
                          : "bg-amber-50 text-amber-700";

                      const handleClick = () => {
                        if (entry.letterRef) setSelectedLetter(entry.letterRef);
                        else if (entry.fundRef) setSelectedFund(entry.fundRef);
                        else if (entry.calendarRef) setSelectedAnnouncement(entry.calendarRef);
                        else if (entry.href) router.push(entry.href);
                      };

                      return (
                        <div
                          key={entry.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FAF6F3] hover:bg-[#F5EFEA] border border-[#E7DDD5] transition-all text-xs"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${iconTone}`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <strong className="text-wine-950 font-semibold leading-snug">
                                  {entry.title}
                                </strong>
                                {entry.badge && (
                                  <span
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                      entry.badgeTone ||
                                      "bg-white text-wine-950 border-[#E2D7D0]"
                                    }`}
                                  >
                                    {entry.badge}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-dark truncate">
                                {entry.subtitle}
                              </p>
                              <span className="text-[10px] font-mono text-[#6B6260] block">
                                {entry.timeLabel} WIB
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={handleClick}
                            className="min-h-[40px] px-4 py-1.5 rounded-full border border-brand-burgundy/35 bg-white text-brand-burgundy hover:bg-brand-burgundy hover:text-white font-semibold transition-colors shrink-0 self-start sm:self-center"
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
            <div className="p-10 text-center text-xs text-neutral-dark">
              Tidak ada tindakan atau jadwal yang sesuai filter timeline saat ini.
            </div>
          )}
        </div>
      </section>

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
        {selectedAnnouncement && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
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
        )}
      </EditorialModal>
    </div>
  );
}
