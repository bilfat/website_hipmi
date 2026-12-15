"use client";

import { useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  formatRoleLabel,
  formatCadreStatus,
  getCadreLevel,
  BUSINESS_REVIEW_LABELS,
} from "@/lib/personal/labels";
import { IssuedTicket } from "@/types/domain";
import { TicketQrModal } from "@/components/personal/ticket-qr-modal";
import { KtaModal } from "@/components/personal/kta-modal";
import { BusinessFormModal } from "@/components/personal/business-form-modal";
import {
  Ticket,
  CalendarCheck,
  FolderKanban,
  Award,
  Bell,
  ArrowRight,
  Sparkles,
  Briefcase,
  Calendar,
  MapPin,
  Store,
  Plus,
  QrCode,
  CheckCircle2,
  Compass,
} from "lucide-react";

export default function PersonalDashboardPage() {
  const { store, currentUser, uiPermissions: permissions, activeCabinet } = useAppData();
  const isCadre = permissions.canAccessKeanggotaan;

  const [selectedTicket, setSelectedTicket] = useState<IssuedTicket | null>(null);
  const [ktaOpen, setKtaOpen] = useState(false);
  const [bizModalOpen, setBizModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  if (!currentUser) {
    return <BrandLoader message="Memuat dashboard pribadi..." />;
  }

  const userFaculty = store.faculties.find((f) => f.id === currentUser.faculty_id);
  const userStudyProgram = userFaculty?.study_programs?.find(
    (sp: { id: string; name: string }) => sp.id === currentUser.study_program_id
  );

  // User tickets
  const userTickets = store.tickets.filter(
    (t) => t.participant_nim === currentUser.nim || t.participant_email === currentUser.email
  );
  const activeTickets = userTickets.filter((t) => !t.is_checked_in);
  const attendedTickets = userTickets.filter((t) => t.is_checked_in);

  // Public upcoming events (safe for Mahasiswa Biasa)
  const publicEvents = store.events.filter(
    (e) => e.visibility === "public" && e.status !== "cancelled" && e.status !== "archived"
  );

  // Proker participation (only meaningful for cadres / roster members)
  const userRosters = store.roster.filter((r) => r.user_id === currentUser.id);

  // Notifications
  const unreadNotifications = store.notifications.filter(
    (n) => (!n.user_id || n.user_id === currentUser.id) && !n.read
  );

  // Cadre businesses
  const userBusinesses = store.businesses.filter((b) => b.owner_user_id === currentUser.id);

  const cadreLevel = getCadreLevel(currentUser.base_role, currentUser.cadre_status);

  const selectedTicketEvent = selectedTicket
    ? store.events.find((e) => e.id === selectedTicket.event_id)
    : undefined;
  const selectedTicketType = selectedTicket
    ? store.ticket_types.find((tt) => tt.id === selectedTicket.ticket_type_id)
    : undefined;

  return (
    <div className="space-y-4 sm:space-y-6 pb-8">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Editorial Welcome Hero Card */}
      <section className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#3D0F16] via-[#5A1722] to-[#340C12] text-white shadow-sm border border-[#E8B577]/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <UserAvatar
              src={currentUser.avatar_url}
              name={currentUser.name}
              className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl shrink-0"
              textClassName="text-lg sm:text-2xl font-serif"
            />

            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase tracking-wider bg-[#E8B577]/20 text-[#F5D6A8] border border-[#E8B577]/35">
                  {formatRoleLabel(currentUser.base_role)}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-white/10 text-white/90 border border-white/15">
                  {formatCadreStatus(currentUser.cadre_status)}
                </span>
              </div>

              <h1 className="font-serif text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight leading-snug truncate">
                Selamat Datang, {currentUser.name}
              </h1>

              <p className="text-xs sm:text-sm text-white/85 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>
                  NIM: <strong className="font-mono text-white">{currentUser.nim || "-"}</strong>
                </span>
                <span className="opacity-50">•</span>
                <span className="truncate">{userFaculty?.name || "Universitas Telkom"}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/personal/profil"
              className="min-h-[40px] px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-xs sm:text-sm font-semibold text-white inline-flex items-center transition-colors"
            >
              Profil Saya
            </Link>

            {isCadre ? (
              <button
                type="button"
                onClick={() => setKtaOpen(true)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#E8B577] hover:bg-[#D4A76A] text-[#3D0F16] text-xs sm:text-sm font-bold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>Tampilkan e-KTA</span>
              </button>
            ) : (
              <Link
                href="/aktivitas/agenda"
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#E8B577] hover:bg-[#D4A76A] text-[#3D0F16] text-xs sm:text-sm font-bold transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <Compass className="w-4 h-4" />
                <span>Jelajahi Agenda</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Auto-Layout Hierarchical Stats Grid: 2 cols on mobile, 4 cols on desktop */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Stat 1: Tiket Aktif */}
        <Link
          href="/personal/aktivitas?tab=tiket"
          className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45 transition-colors group flex flex-col justify-between gap-2"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[#5E524E] text-[11px] font-semibold leading-tight">
              Tiket Aktif
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#F8EFF1] text-brand-burgundy flex items-center justify-center shrink-0">
              <Ticket className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div>
            <div className="font-serif text-xl sm:text-2xl font-bold text-wine-950 leading-none tabular-nums">
              {activeTickets.length}
            </div>
            <span className="text-[11px] text-[#5E524E] mt-1 block truncate">
              {activeTickets.length > 0 ? "Siap untuk check-in" : "Belum ada tiket aktif"}
            </span>
          </div>
        </Link>

        {/* Stat 2 */}
        {isCadre ? (
          <Link
            href="/personal/aktivitas?tab=proker"
            className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45 transition-colors group flex flex-col justify-between gap-2"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#5E524E] text-[11px] font-semibold leading-tight">
                Proker Diikuti
              </span>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FDF7EE] text-[#8C4D27] flex items-center justify-center shrink-0">
                <FolderKanban className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-xl sm:text-2xl font-bold text-wine-950 leading-none tabular-nums">
                {userRosters.length}
              </div>
              <span className="text-[11px] text-[#5E524E] mt-1 block truncate">
                Rekor keikutsertaan
              </span>
            </div>
          </Link>
        ) : (
          <Link
            href="/aktivitas/agenda"
            className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45 transition-colors group flex flex-col justify-between gap-2"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#5E524E] text-[11px] font-semibold leading-tight">
                Agenda Terbuka
              </span>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FDF7EE] text-[#8C4D27] flex items-center justify-center shrink-0">
                <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-xl sm:text-2xl font-bold text-wine-950 leading-none tabular-nums">
                {publicEvents.length}
              </div>
              <span className="text-[11px] text-[#5E524E] mt-1 block truncate">
                Terbuka untuk mahasiswa
              </span>
            </div>
          </Link>
        )}

        {/* Stat 3 */}
        <Link
          href="/personal/aktivitas?tab=kehadiran"
          className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45 transition-colors group flex flex-col justify-between gap-2"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[#5E524E] text-[11px] font-semibold leading-tight">
              Hadir &amp; Sertifikat
            </span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#EAF5EE] text-[#225E44] flex items-center justify-center shrink-0">
              <CalendarCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div>
            <div className="font-serif text-xl sm:text-2xl font-bold text-wine-950 leading-none tabular-nums">
              {attendedTickets.length}
            </div>
            <span className="text-[11px] text-[#5E524E] mt-1 block truncate">
              Presensi terverifikasi
            </span>
          </div>
        </Link>

        {/* Stat 4 */}
        {isCadre ? (
          <Link
            href="/personal/keanggotaan?tab=bisnis"
            className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45 transition-colors group flex flex-col justify-between gap-2"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#5E524E] text-[11px] font-semibold leading-tight">
                Usaha / Bisnis Saya
              </span>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FAF6F3] text-wine-950 flex items-center justify-center shrink-0">
                <Briefcase className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-xl sm:text-2xl font-bold text-brand-burgundy leading-none tabular-nums">
                {userBusinesses.length}
              </div>
              <span className="text-[11px] text-[#5E524E] mt-1 block truncate">
                {userBusinesses.length > 0 ? "Tercatat di katalog" : "Belum mendaftar usaha"}
              </span>
            </div>
          </Link>
        ) : (
          <Link
            href="/personal/notifikasi"
            className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/45 transition-colors group flex flex-col justify-between gap-2"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#5E524E] text-[11px] font-semibold leading-tight">
                Pemberitahuan
              </span>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FAF6F3] text-wine-950 flex items-center justify-center shrink-0">
                <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-xl sm:text-2xl font-bold text-brand-burgundy leading-none tabular-nums">
                {unreadNotifications.length}
              </div>
              <span className="text-[11px] text-[#5E524E] mt-1 block truncate">
                {unreadNotifications.length > 0 ? "Belum dibaca" : "Semua sudah terbaca"}
              </span>
            </div>
          </Link>
        )}
      </section>

      {/* Main Two-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Left Column */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4 sm:space-y-5">
          {isCadre ? (
            <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EDE4DF]">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-[#8C563E] shrink-0" />
                  <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950 truncate">
                    Informasi Internal Kader
                  </h2>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy font-semibold shrink-0">
                  Arthakarsa
                </span>
              </div>

              <div className="space-y-1.5">
                <strong className="text-sm sm:text-base text-wine-950 block font-serif leading-snug">
                  Pemutakhiran Data Kader &amp; Kurasi Katalog Bisnis Semester Ganjil 2026/2027
                </strong>
                <p className="text-xs sm:text-sm text-[#4A4240] leading-relaxed">
                  Seluruh kader resmi HIPMI PT Universitas Telkom dipersilakan melengkapi data profil akademik dan mendaftarkan profil usaha melalui menu Keanggotaan agar masuk dalam katalog resmi direktori bisnis kampus.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5E524E] pt-1 font-mono">
                  <span>Tingkatan Anda: Kader Tk. {cadreLevel.level}</span>
                  <span>•</span>
                  <Link
                    href="/personal/keanggotaan?tab=bisnis"
                    className="text-brand-burgundy font-sans font-semibold hover:underline"
                  >
                    Kelola Bisnis →
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#EDE4DF]">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-brand-burgundy" />
                  <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950">
                    Agenda Publik Mendatang
                  </h2>
                </div>
                <Link
                  href="/aktivitas/agenda"
                  className="text-xs font-semibold text-brand-burgundy hover:underline flex items-center gap-1"
                >
                  <span>Lihat Semua</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {publicEvents.length > 0 ? (
                <div className="divide-y divide-[#EDE4DF]">
                  {publicEvents.slice(0, 2).map((evt) => (
                    <Link
                      key={evt.id}
                      href={`/aktivitas/agenda/${evt.id}`}
                      className="py-2.5 first:pt-0 last:pb-0 block hover:bg-[#FCF8F6] rounded-lg px-2 -mx-2 transition-colors space-y-1 group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-serif text-sm text-wine-950 truncate group-hover:text-brand-burgundy transition-colors">
                          {evt.title}
                        </strong>
                        <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy shrink-0">
                          {evt.category === "gratis" ? "Gratis" : "Berbayar"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#5E524E]">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-brand-burgundy shrink-0" />
                          {new Date(evt.schedule_start).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                        <span className="flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 text-[#8C563E] shrink-0" />
                          <span className="truncate">{evt.location}</span>
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="py-5 text-center text-xs text-[#5E524E]">
                  Belum ada agenda publik terbuka dalam waktu dekat.
                </div>
              )}
            </div>
          )}

          {/* Active Tickets Quick Access */}
          <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#EDE4DF]">
              <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950 flex items-center gap-2">
                <Ticket className="w-4 h-4 text-brand-burgundy" />
                <span>Tiket Kegiatan Aktif</span>
              </h2>
              <Link
                href="/personal/aktivitas?tab=tiket"
                className="text-xs font-semibold text-brand-burgundy hover:underline flex items-center gap-1"
              >
                <span>Semua Tiket</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {activeTickets.length > 0 ? (
              <div className="divide-y divide-[#EDE4DF]">
                {activeTickets.slice(0, 3).map((t) => {
                  const evt = store.events.find((e) => e.id === t.event_id);
                  return (
                    <div
                      key={t.id}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-mono font-bold text-brand-burgundy bg-[#F8EFF1] px-2 py-0.5 rounded-xs">
                            {t.ticket_token}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Siap Check-In
                          </span>
                        </div>
                        <strong className="font-serif text-sm text-wine-950 block truncate">
                          {evt?.title || "Agenda HIPMI"}
                        </strong>
                        <span className="text-[11px] text-[#5E524E] flex items-center gap-1.5">
                          <MapPin className="w-3 h-3 text-[#8C563E] shrink-0" />
                          <span className="truncate">{evt?.location || "Telkom University"}</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedTicket(t)}
                        className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors self-start sm:self-center"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Buka E-Tiket</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-5 text-center space-y-2.5 text-xs text-[#5E524E]">
                <p>Anda belum memiliki tiket aktif untuk agenda mendatang.</p>
                <Link
                  href="/aktivitas/agenda"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy text-white font-semibold hover:bg-brand-darkWine transition-colors"
                >
                  <span>Jelajahi Agenda Kegiatan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (5 cols) */}
        <div className="lg:col-span-5 space-y-4 sm:space-y-5">
          {isCadre ? (
            <>
              {/* Digital e-KTA Mini Preview */}
              <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-base font-bold text-wine-950 flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#8C563E]" />
                    <span>e-KTA Anggota Resmi</span>
                  </h2>
                  <Link
                    href="/personal/keanggotaan"
                    className="text-xs font-semibold text-brand-burgundy hover:underline"
                  >
                    Detail
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setKtaOpen(true)}
                  className="w-full text-left p-4 rounded-xl bg-gradient-to-br from-[#2B090F] via-[#5A1722] to-[#3D0F16] text-white space-y-3 border border-[#E8B577]/40 hover:opacity-95 transition-opacity group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#E8B577] font-bold">
                      KARTU TANDA ANGGOTA
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#E8B577]/20 text-[#F5D6A8]">
                      Kader Tk. {cadreLevel.level}
                    </span>
                  </div>

                  <div className="space-y-0.5">
                    <strong className="font-serif text-base sm:text-lg font-bold tracking-tight block">
                      {currentUser.name}
                    </strong>
                    <span className="text-xs font-mono text-[#E8B577] block">
                      NIM: {currentUser.nim || "-"}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-white/15 flex items-center justify-between text-[11px] text-white/85">
                    <span>Klik untuk perbesar &amp; QR</span>
                    <span className="font-mono text-[#E8B577]">
                      ARTHAKARSA →
                    </span>
                  </div>
                </button>
              </div>

              {/* Cadre Business Summary */}
              <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#EDE4DF]">
                  <h2 className="font-serif text-base font-bold text-wine-950 flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-brand-burgundy" />
                    <span>Bisnis Saya</span>
                  </h2>
                  <Link
                    href="/personal/keanggotaan?tab=bisnis"
                    className="text-xs font-semibold text-brand-burgundy hover:underline"
                  >
                    Kelola Semua
                  </Link>
                </div>

                {userBusinesses.length > 0 ? (
                  <div className="space-y-3">
                    <div className="divide-y divide-[#EDE4DF]">
                      {userBusinesses.slice(0, 2).map((biz) => {
                        const revInfo =
                          BUSINESS_REVIEW_LABELS[biz.review_status] || BUSINESS_REVIEW_LABELS.draft;
                        return (
                          <div key={biz.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-xs text-wine-950 font-serif truncate">
                                {biz.name}
                              </strong>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold shrink-0 ${revInfo.tone}`}
                              >
                                {biz.publication_status === "published"
                                  ? "Tayang Publik"
                                  : revInfo.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5E524E] line-clamp-2">
                              {biz.description}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => setBizModalOpen(true)}
                      className="w-full min-h-[40px] py-2 rounded-lg border border-dashed border-brand-burgundy/35 text-brand-burgundy hover:bg-brand-burgundy/5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Daftarkan Usaha Baru</span>
                    </button>
                  </div>
                ) : (
                  <div className="py-4 text-center space-y-2.5 text-xs">
                    <p className="text-[#5E524E]">
                      Belum ada usaha yang didaftarkan ke Direktori Bisnis Kader.
                    </p>
                    <button
                      type="button"
                      onClick={() => setBizModalOpen(true)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Daftarkan Usaha Anda</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Public Business Directory Quick Link for General Students */
            <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-2.5">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-brand-burgundy" />
                <h2 className="font-serif text-base font-bold text-wine-950">
                  Eksplorasi Karya Kader
                </h2>
              </div>
              <p className="text-xs text-[#4A4240] leading-relaxed">
                Temukan produk, layanan, dan kolaborasi bisnis dari wirausaha muda mahasiswa Telkom University di Direktori Bisnis HIPMI.
              </p>
              <Link
                href="/karya-kader/bisnis"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-burgundy hover:underline"
              >
                <span>Buka Direktori Bisnis Publik</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <TicketQrModal
        ticket={selectedTicket}
        event={selectedTicketEvent}
        ticketType={selectedTicketType}
        cabinetName={activeCabinet?.name}
        onClose={() => setSelectedTicket(null)}
      />

      {isCadre && (
        <>
          <KtaModal
            isOpen={ktaOpen}
            onClose={() => setKtaOpen(false)}
            currentUser={currentUser}
            faculty={userFaculty}
            studyProgramName={userStudyProgram?.name}
            cabinetName={activeCabinet?.name}
            cabinetPeriod={activeCabinet?.period}
          />

          <BusinessFormModal
            isOpen={bizModalOpen}
            onClose={() => setBizModalOpen(false)}
            currentUser={currentUser}
            onSuccess={(msg) => setToastMsg(msg)}
          />
        </>
      )}
    </div>
  );
}
