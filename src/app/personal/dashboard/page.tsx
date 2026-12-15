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
    <div className="space-y-6 sm:space-y-8 pb-10">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Editorial Welcome Hero Card */}
      <section className="p-5 sm:p-7 rounded-3xl bg-gradient-to-br from-[#3D0F16] via-[#5A1722] to-[#340C12] text-white shadow-[0_18px_46px_rgba(61,15,22,0.18)] border border-[#E8B577]/30 relative overflow-hidden">
        {/* Subtle decorative circles matching public hero */}
        <div
          className="absolute -right-14 -top-14 w-56 h-56 rounded-full border border-[#E8B577]/20 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute right-8 -bottom-20 w-64 h-64 rounded-full bg-[#E8B577]/12 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <UserAvatar
              src={currentUser.avatar_url}
              name={currentUser.name}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl"
              textClassName="text-2xl sm:text-3xl font-serif"
            />

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase tracking-wider bg-[#E8B577]/20 text-[#F5D6A8] border border-[#E8B577]/35">
                  {formatRoleLabel(currentUser.base_role)}
                </span>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full font-medium bg-white/10 text-white/90 border border-white/15">
                  {formatCadreStatus(currentUser.cadre_status)}
                </span>
              </div>

              <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-snug">
                Selamat Datang, {currentUser.name}
              </h1>

              <p className="text-sm text-white/80 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>
                  NIM: <strong className="font-mono text-white/95">{currentUser.nim || "-"}</strong>
                </span>
                <span className="opacity-50">•</span>
                <span>{userFaculty?.name || "Universitas Telkom"}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/personal/profil"
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-sm font-semibold text-white inline-flex items-center transition-colors"
            >
              Profil Saya
            </Link>

            {isCadre ? (
              <button
                type="button"
                onClick={() => setKtaOpen(true)}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#E8B577] hover:bg-[#D4A76A] text-[#3D0F16] text-sm font-bold transition-colors flex items-center gap-2 shadow-md cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>Tampilkan e-KTA</span>
              </button>
            ) : (
              <Link
                href="/aktivitas/agenda"
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#E8B577] hover:bg-[#D4A76A] text-[#3D0F16] text-sm font-bold transition-colors flex items-center gap-2 shadow-md"
              >
                <Compass className="w-4 h-4" />
                <span>Jelajahi Agenda</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Auto-Layout Hierarchical Stats Grid: 2 cols on mobile, 4 cols on desktop */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Stat 1: Tiket Aktif (All users) */}
        <Link
          href="/personal/aktivitas?tab=tiket"
          className="p-4 sm:p-5 rounded-2xl bg-[#FBF2F4] border border-[#E6CCD3] border-t-[3px] border-t-[#5A1722] shadow-[0_4px_16px_rgba(90,23,34,0.06)] hover:border-brand-burgundy hover:-translate-y-0.5 transition-all group flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-2 pb-2.5">
            <span className="text-brand-burgundy text-[10px] font-mono uppercase font-bold tracking-wider leading-tight">
              Tiket Aktif
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#F2DCE1] text-brand-burgundy flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Ticket className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 leading-none">
              {activeTickets.length}
            </div>
            <span className="text-[11px] text-[#5C5350] mt-1.5 block truncate">
              {activeTickets.length > 0 ? "Siap untuk check-in" : "Belum ada tiket aktif"}
            </span>
          </div>
        </Link>

        {/* Stat 2: Role-specific (Kader -> Proker | Mahasiswa Biasa -> Agenda Publik) */}
        {isCadre ? (
          <Link
            href="/personal/aktivitas?tab=proker"
            className="p-4 sm:p-5 rounded-2xl bg-[#FDF7EE] border border-[#EAD5B7] border-t-[3px] border-t-[#B8734E] shadow-[0_4px_16px_rgba(184,115,78,0.06)] hover:border-[#B8734E] hover:-translate-y-0.5 transition-all group flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2 pb-2.5">
              <span className="text-[#7E4725] text-[10px] font-mono uppercase font-bold tracking-wider leading-tight">
                Proker Diikuti
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#F6E4CC] text-[#8C4D27] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <FolderKanban className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 leading-none">
                {userRosters.length}
              </div>
              <span className="text-[11px] text-[#6E4932] mt-1.5 block truncate">
                Rekor keikutsertaan
              </span>
            </div>
          </Link>
        ) : (
          <Link
            href="/aktivitas/agenda"
            className="p-4 sm:p-5 rounded-2xl bg-[#FDF7EE] border border-[#EAD5B7] border-t-[3px] border-t-[#B8734E] shadow-[0_4px_16px_rgba(184,115,78,0.06)] hover:border-[#B8734E] hover:-translate-y-0.5 transition-all group flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2 pb-2.5">
              <span className="text-[#7E4725] text-[10px] font-mono uppercase font-bold tracking-wider leading-tight">
                Agenda Terbuka
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#F6E4CC] text-[#8C4D27] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 leading-none">
                {publicEvents.length}
              </div>
              <span className="text-[11px] text-[#6E4932] mt-1.5 block truncate">
                Terbuka untuk mahasiswa
              </span>
            </div>
          </Link>
        )}

        {/* Stat 3: Riwayat Hadir & Sertifikat (All users) */}
        <Link
          href="/personal/aktivitas?tab=kehadiran"
          className="p-4 sm:p-5 rounded-2xl bg-[#F2F9F5] border border-[#C6E2D3] border-t-[3px] border-t-[#2F7A59] shadow-[0_4px_16px_rgba(47,122,89,0.06)] hover:border-[#2F7A59] hover:-translate-y-0.5 transition-all group flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-2 pb-2.5">
            <span className="text-[#225E44] text-[10px] font-mono uppercase font-bold tracking-wider leading-tight">
              Hadir &amp; Sertifikat
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#DCF0E4] text-[#225E44] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="font-serif text-2xl sm:text-3xl font-bold text-[#153B2A] leading-none">
              {attendedTickets.length}
            </div>
            <span className="text-[11px] text-[#35634E] mt-1.5 block truncate">
              Presensi terverifikasi
            </span>
          </div>
        </Link>

        {/* Stat 4: Role-specific (Kader -> Bisnis Saya | Mahasiswa Biasa -> Notifikasi) */}
        {isCadre ? (
          <Link
            href="/personal/keanggotaan?tab=bisnis"
            className="p-4 sm:p-5 rounded-2xl bg-[#FAF6F3] border border-[#DFD2C8] border-t-[3px] border-t-[#3D0F16] shadow-[0_4px_16px_rgba(61,15,22,0.05)] hover:border-wine-950 hover:-translate-y-0.5 transition-all group flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2 pb-2.5">
              <span className="text-wine-950 text-[10px] font-mono uppercase font-bold tracking-wider leading-tight">
                Usaha / Bisnis Saya
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#EFE5DE] text-wine-950 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Briefcase className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-2xl sm:text-3xl font-bold text-brand-burgundy leading-none">
                {userBusinesses.length}
              </div>
              <span className="text-[11px] text-[#5C5350] mt-1.5 block truncate">
                {userBusinesses.length > 0 ? "Tercatat di katalog" : "Belum mendaftar usaha"}
              </span>
            </div>
          </Link>
        ) : (
          <Link
            href="/personal/notifikasi"
            className="p-4 sm:p-5 rounded-2xl bg-[#FAF6F3] border border-[#DFD2C8] border-t-[3px] border-t-[#3D0F16] shadow-[0_4px_16px_rgba(61,15,22,0.05)] hover:border-wine-950 hover:-translate-y-0.5 transition-all group flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2 pb-2.5">
              <span className="text-wine-950 text-[10px] font-mono uppercase font-bold tracking-wider leading-tight">
                Pemberitahuan
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#EFE5DE] text-wine-950 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Bell className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="font-serif text-2xl sm:text-3xl font-bold text-brand-burgundy leading-none">
                {unreadNotifications.length}
              </div>
              <span className="text-[11px] text-[#5C5350] mt-1.5 block truncate">
                {unreadNotifications.length > 0 ? "Belum dibaca" : "Semua sudah terbaca"}
              </span>
            </div>
          </Link>
        )}
      </section>

      {/* Main Two-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8">
        {/* Left Column (8 cols on xl) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Role-Accurate Feed: Cadre Internal Info vs Public Upcoming Events */}
          {isCadre ? (
            <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E7DDD5]">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#8C563E]" />
                  <h2 className="font-serif text-lg sm:text-xl font-bold text-wine-950">
                    Informasi Internal Kader
                  </h2>
                </div>
                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy font-bold">
                  Kabinet Arthakarsa
                </span>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-2.5">
                <strong className="text-base text-wine-950 block font-serif leading-snug">
                  Pemutakhiran Data Kader &amp; Kurasi Katalog Bisnis Semester Ganjil 2026/2027
                </strong>
                <p className="text-sm text-neutral-dark leading-relaxed">
                  Seluruh kader resmi HIPMI PT Universitas Telkom dipersilakan melengkapi data profil akademik dan mendaftarkan profil usaha melalui menu Keanggotaan agar masuk dalam katalog resmi direktori bisnis kampus.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C5350] pt-1 font-mono">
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
            <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E7DDD5]">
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {publicEvents.slice(0, 2).map((evt) => (
                    <Link
                      key={evt.id}
                      href={`/aktivitas/agenda/${evt.id}`}
                      className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] hover:border-brand-burgundy/40 transition-all space-y-2 group"
                    >
                      <span className="inline-block text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                        {evt.category === "gratis" ? "Gratis" : "Berbayar"}
                      </span>
                      <strong className="font-serif text-sm text-wine-950 block line-clamp-2 group-hover:text-brand-burgundy transition-colors">
                        {evt.title}
                      </strong>
                      <div className="space-y-1 text-[11px] text-neutral-dark">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3 h-3 text-brand-burgundy shrink-0" />
                          {new Date(evt.schedule_start).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                        <span className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3 h-3 text-[#AF7D66] shrink-0" />
                          <span className="truncate">{evt.location}</span>
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-[#FCF8F6] text-center text-xs text-neutral-dark">
                  Belum ada agenda publik terbuka dalam waktu dekat.
                </div>
              )}
            </div>
          )}

          {/* Active Tickets Quick Access (Opens QR Modal directly!) */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E7DDD5]">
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
              <div className="space-y-3">
                {activeTickets.slice(0, 3).map((t) => {
                  const evt = store.events.find((e) => e.id === t.event_id);
                  return (
                    <div
                      key={t.id}
                      className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-brand-burgundy/35 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono font-bold text-brand-burgundy bg-[#F8EFF1] border border-[#EBD8DD] px-2 py-0.5 rounded-md">
                            {t.ticket_token}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Siap Check-In
                          </span>
                        </div>
                        <strong className="font-serif text-sm text-wine-950 block truncate">
                          {evt?.title || "Agenda HIPMI"}
                        </strong>
                        <span className="text-[11px] text-neutral-dark flex items-center gap-1.5">
                          <MapPin className="w-3 h-3 text-[#8C563E] shrink-0" />
                          <span className="truncate">{evt?.location || "Telkom University"}</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedTicket(t)}
                        className="min-h-[42px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shrink-0 inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Buka E-Tiket</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-[#FAF6F3] border border-dashed border-[#D8CAC1] text-center space-y-2.5 text-xs text-neutral-dark">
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
        <div className="lg:col-span-5 space-y-6">
          {isCadre ? (
            <>
              {/* Digital e-KTA Mini Preview (Opens KtaModal) */}
              <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-base font-bold text-wine-950 flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#8C563E]" />
                    <span>e-KTA Anggota Resmi</span>
                  </h2>
                  <Link
                    href="/personal/keanggotaan"
                    className="text-xs font-semibold text-brand-burgundy hover:underline"
                  >
                    Detail Keanggotaan
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setKtaOpen(true)}
                  className="w-full text-left p-5 rounded-2xl bg-gradient-to-br from-[#2B090F] via-[#5A1722] to-[#3D0F16] text-white shadow-lg space-y-3.5 border border-[#E8B577]/40 hover:scale-[1.01] transition-transform group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-mono uppercase tracking-[0.16em] text-[#E8B577] font-bold">
                      KARTU TANDA ANGGOTA
                    </span>
                    <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-[#E8B577]/20 text-[#F5D6A8]">
                      Kader Tk. {cadreLevel.level}
                    </span>
                  </div>

                  <div className="space-y-0.5">
                    <strong className="font-serif text-lg font-bold tracking-tight block">
                      {currentUser.name}
                    </strong>
                    <span className="text-xs font-mono text-[#E8B577] block">
                      NIM: {currentUser.nim || "-"}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-white/15 flex items-center justify-between text-[10px] text-white/80">
                    <span>Klik untuk perbesar &amp; QR</span>
                    <span className="font-mono text-[#E8B577] group-hover:translate-x-0.5 transition-transform">
                      ARTHAKARSA 26/27 →
                    </span>
                  </div>
                </button>
              </div>

              {/* Cadre Business Summary (Opens BusinessFormModal directly!) */}
              <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
                <div className="flex items-center justify-between">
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
                  <div className="space-y-2.5">
                    {userBusinesses.slice(0, 2).map((biz) => {
                      const revInfo =
                        BUSINESS_REVIEW_LABELS[biz.review_status] || BUSINESS_REVIEW_LABELS.draft;
                      return (
                        <div
                          key={biz.id}
                          className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-1.5"
                        >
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
                          <p className="text-[11px] text-neutral-dark line-clamp-2">
                            {biz.description}
                          </p>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setBizModalOpen(true)}
                      className="w-full py-2 rounded-xl border border-dashed border-brand-burgundy/35 text-brand-burgundy hover:bg-brand-burgundy/5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Daftarkan Usaha Baru</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-5 rounded-2xl bg-[#FCF8F6] border border-dashed border-[#E9E1DC] text-center space-y-2.5 text-xs">
                    <p className="text-neutral-dark">
                      Belum ada usaha yang didaftarkan ke Direktori Bisnis Kader.
                    </p>
                    <button
                      type="button"
                      onClick={() => setBizModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold transition-colors"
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
            <div className="p-5 sm:p-6 rounded-3xl bg-white/90 backdrop-blur-sm border border-[#E9E1DC] shadow-[0_8px_28px_rgba(61,15,22,0.05)] space-y-3">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-brand-burgundy" />
                <h2 className="font-serif text-base font-bold text-wine-950">
                  Eksplorasi Karya Kader
                </h2>
              </div>
              <p className="text-xs text-neutral-dark leading-relaxed">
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
