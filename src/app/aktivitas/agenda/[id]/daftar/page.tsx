"use client";

import { use, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import { useTicketEventDetail } from "@/lib/client/ticket-event";
import { getEventPublicAvailability } from "@/lib/event-sales-window";
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Ticket,
  UserCheck,
} from "lucide-react";

export default function TicketRegistrationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<BrandLoader message="Memuat formulir pendaftaran..." />}>
      <TicketRegistrationGate params={params} />
    </Suspense>
  );
}

function TicketRegistrationGate({ params }: { params: Promise<{ id: string }> }) {
  return <TicketRegistrationContent params={params} />;
}

function TicketRegistrationContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const ticketTypeId = searchParams.get("ticket_type_id");
  const inviteToken = searchParams.get("invite");
  const router = useRouter();
  const { store, currentUser, permissions } = useAppData();

  const { event: evt, loading: eventLoading, error: eventError } = useTicketEventDetail(
    id,
    inviteToken,
  );
  const ticketTypes = evt?.event_ticket_types ?? [];
  const selectedTicket =
    ticketTypes.find((tt) => tt.id === ticketTypeId) ||
    ticketTypes.find((tt) => getEventPublicAvailability(evt, tt).isOpen) ||
    ticketTypes[0];

  // Map faculty & study program from currentUser if available
  const userFacultyObj = store.faculties.find((f) => f.id === currentUser?.faculty_id) || store.faculties[0];

  // 6 Identity fields state (never prefill NIM/phone/consent defaults for guests)
  const [name, setName] = useState(currentUser?.name || "");
  const [nim, setNim] = useState(currentUser?.nim || "");
  const [email, setEmail] = useState(currentUser?.email || "");
  const [phone, setPhone] = useState(currentUser?.phone || "");
  const [faculty, setFaculty] = useState(userFacultyObj?.name || "");
  const [studyProgram, setStudyProgram] = useState(currentUser?.study_program || "");

  const [agreedConsent, setAgreedConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!faculty && userFacultyObj?.name) {
      setFaculty(userFacultyObj.name);
    }
    if (!studyProgram && currentUser?.study_program) {
      setStudyProgram(currentUser.study_program);
    }
  }, [faculty, studyProgram, userFacultyObj?.name, currentUser?.study_program]);

  if (!evt) {
    if (eventLoading) return <BrandLoader message="Memuat acara..." />;
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <Ticket className="w-12 h-12 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">Acara Tidak Ditemukan</h1>
          <p className="text-xs text-neutral-dark">{eventError || "Agenda acara yang Anda cari tidak tersedia atau belum dipublikasikan."}</p>
          <Link href="/aktivitas/agenda" className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors">
            Kembali ke Daftar Agenda
          </Link>
        </div>
      </PublicShell>
    );
  }

  const handleFacultyChange = (newFaculty: string) => {
    setFaculty(newFaculty);
  };

  const availability = getEventPublicAvailability(evt, selectedTicket);
  if (!availability.isOpen) {
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <Ticket className="w-12 h-12 text-brand-burgundy mx-auto" />
          <span
            className={`inline-block px-3 py-1 rounded-full text-xs font-ui font-bold ${
              availability.isComingSoon
                ? "bg-amber-100 text-amber-900"
                : availability.isClosed
                  ? "bg-neutral-200 text-neutral-dark"
                  : "bg-status-error-surface text-status-error"
            }`}
          >
            {availability.statusPillLabel}
          </span>
          <h1 className="font-display text-2xl font-bold text-wine-950">
            {availability.isComingSoon
              ? "Penjualan Tiket Belum Dibuka"
              : availability.isClosed
                ? "Penjualan Tiket & Event Sudah Tutup"
                : "Kuota Tiket Sudah Habis"}
          </h1>
          <p className="text-xs text-neutral-dark leading-relaxed">
            {availability.isComingSoon
              ? `Pendaftaran untuk "${evt.title}" belum dibuka saat ini. Silakan pantau kembali halaman agenda.`
              : availability.isClosed
                ? `Periode pendaftaran untuk "${evt.title}" telah ditutup.`
                : `Seluruh kuota tiket untuk "${evt.title}" telah terpenuhi.`}
          </p>
          <Link
            href={
              inviteToken
                ? `/invite/${encodeURIComponent(inviteToken)}`
                : `/aktivitas/agenda/${evt.id}`
            }
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            Kembali ke Detail Agenda
          </Link>
        </div>
      </PublicShell>
    );
  }

  const handlePrefillCurrentUser = () => {
    if (currentUser) {
      setName(currentUser.name);
      setNim(currentUser.nim || "");
      setEmail(currentUser.email);
      setPhone(currentUser.phone || "");
      const f = store.faculties.find((item) => item.id === currentUser.faculty_id);
      if (f) {
        setFaculty(f.name);
        const sp = f.study_programs?.find((item: { id: string; name: string }) => item.id === currentUser.study_program_id);
        if (sp) {
          setStudyProgram(sp.name);
        } else if (currentUser.study_program) {
          setStudyProgram(currentUser.study_program);
        }
      } else if (currentUser.study_program) {
        setStudyProgram(currentUser.study_program);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!name.trim() || !nim.trim() || !email.trim() || !phone.trim() || !faculty || !studyProgram) {
      setErrorMsg("Mohon lengkapi seluruh 6 kolom identitas yang wajib diisi.");
      return;
    }

    if (!agreedConsent) {
      setErrorMsg("Anda harus menyetujui syarat & ketentuan sebelum melanjutkan.");
      return;
    }

    if (!selectedTicket?.id) {
      setErrorMsg("Jenis tiket belum tersedia.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch<{
        reservation: { reservation_id?: string; id?: string; status?: string };
      }>("/api/v1/ticketing/reservations", {
        method: "POST",
        body: {
          event_id: evt.id,
          ticket_type_id: selectedTicket.id,
          participant_name: name.trim(),
          participant_nim: nim.trim(),
          participant_email: email.trim(),
          participant_phone: phone.trim(),
          participant_faculty: faculty,
          participant_study_program: studyProgram,
          ...(inviteToken ? { invite_token: inviteToken } : {}),
        },
      });
      const reservationId = res.reservation.reservation_id || res.reservation.id || "";
      const isPaid = selectedTicket.price > 0;
      if (isPaid) {
        router.push(`/pendaftaran/${reservationId}/bayar`);
      } else {
        router.push(`/pendaftaran/${reservationId}/status`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mendaftar tiket.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const backTargetHref =
    ticketTypes.length > 1
      ? `/aktivitas/agenda/${evt.id}/tiket${inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ""}`
      : inviteToken
        ? `/invite/${encodeURIComponent(inviteToken)}`
        : `/aktivitas/agenda/${evt.id}`;
  const backTargetLabel =
    ticketTypes.length > 1 ? "Kembali ke Pilih Tiket" : "Kembali ke Detail Agenda";

  return (
    <PublicShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-6 lg:-mt-4">
        {/* Top Utility Bar */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <Link
            href={backTargetHref}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-neutral-dark hover:text-brand-burgundy transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backTargetLabel}</span>
          </Link>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full font-ui tabular-nums font-bold uppercase bg-surface-warm-white border border-neutral-border text-neutral-muted">
            Langkah 2 dari 3
          </span>
        </div>

        {/* Desktop 2-Column Split (Summary Rail + Compact Form) / Compact Mobile Stack */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Left Summary Rail */}
          <div className="lg:col-span-4 space-y-3">
            <div className="space-y-1">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-wine-950 leading-snug tracking-tight">
                Formulir Data Diri Peserta
              </h1>
              <p className="text-xs text-neutral-muted leading-relaxed">
                Lengkapi 6 data berikut untuk penerbitan e-tiket dan presensi acara.
              </p>
            </div>

            {/* Ticket Summary Card */}
            <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border flex sm:flex-col items-center sm:items-stretch justify-between gap-2.5">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  <Ticket className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                  <span className="text-[11px] font-ui font-bold uppercase text-brand-burgundy truncate">
                    {selectedTicket?.name || "Kategori Tiket"}
                  </span>
                </div>
                <h2 className="font-display text-sm sm:text-base font-bold text-wine-950 leading-snug line-clamp-2">
                  {evt.title}
                </h2>
                <p className="text-[11px] sm:text-xs text-neutral-muted truncate">
                  {evt.location}
                </p>
              </div>

              <div className="text-right sm:text-left shrink-0 sm:pt-2.5 sm:border-t border-neutral-border">
                <span className="text-[11px] text-neutral-muted block uppercase font-ui">
                  Total Biaya
                </span>
                <span className="font-display text-base sm:text-xl font-bold text-brand-burgundy tabular-nums">
                  {selectedTicket?.price === 0
                    ? "GRATIS"
                    : `Rp ${selectedTicket?.price.toLocaleString("id-ID")}`}
                </span>
              </div>
            </div>

            {/* Logged-in User Autofill Hint */}
            {currentUser && (
              <div className="p-3 rounded-xl bg-gold-50 border border-brand-antique-gold/40 flex items-center justify-between gap-2 text-[11px] text-wine-950">
                <div className="flex items-center gap-1.5 min-w-0">
                  <UserCheck className="w-3.5 h-3.5 text-brand-muted-copper shrink-0" />
                  <span className="truncate">
                    Akun: <strong>{currentUser.name}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handlePrefillCurrentUser}
                  className="shrink-0 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 text-wine-950 font-semibold transition-colors text-[11px] cursor-pointer"
                >
                  Isi Otomatis
                </button>
              </div>
            )}
          </div>

          {/* Right Form Card */}
          <form onSubmit={handleSubmit} className="lg:col-span-8">
            <div className="p-4 sm:p-6 rounded-xl bg-surface-white border border-neutral-border space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-neutral-stroke-soft">
                <h2 className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-wine-950/80 font-ui">
                  Identitas Peserta
                </h2>
                <span className="text-[11px] text-neutral-muted">Wajib diisi semua (*)</span>
              </div>

              {errorMsg && (
                <div role="alert" className="p-3 rounded-lg bg-status-error-surface border border-status-error/25 text-xs text-status-error">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Field 1: Nama Lengkap */}
                <div className="space-y-1">
                  <label htmlFor="daftar-name" className="text-xs font-semibold text-wine-950 block">
                    1. Nama Lengkap (KTP/KTM) <span className="text-status-error">*</span>
                  </label>
                  <input
                    id="daftar-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Muhammad Bintang Al-Fath"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                  />
                </div>

                {/* Field 2: NIM */}
                <div className="space-y-1">
                  <label htmlFor="daftar-nim" className="text-xs font-semibold text-wine-950 block">
                    2. NIM <span className="text-status-error">*</span>
                  </label>
                  <input
                    id="daftar-nim"
                    type="text"
                    required
                    value={nim}
                    onChange={(e) => setNim(e.target.value)}
                    placeholder="Contoh: 1301213001"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-base sm:text-sm text-wine-950 font-ui tabular-nums placeholder:text-neutral-muted/90"
                  />
                </div>

                {/* Field 3: WhatsApp */}
                <div className="space-y-1">
                  <label htmlFor="daftar-phone" className="text-xs font-semibold text-wine-950 block">
                    3. Nomor WhatsApp Aktif <span className="text-status-error">*</span>
                  </label>
                  <input
                    id="daftar-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-base sm:text-sm text-wine-950 tabular-nums placeholder:text-neutral-muted/90"
                  />
                </div>

                {/* Field 4: Email */}
                <div className="space-y-1">
                  <label htmlFor="daftar-email" className="text-xs font-semibold text-wine-950 block">
                    4. Alamat Email Aktif <span className="text-status-error">*</span>
                  </label>
                  <input
                    id="daftar-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="E-tiket dikirim ke email ini"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                  />
                </div>

                {/* Field 5: Fakultas */}
                <div className="space-y-1">
                  <label htmlFor="daftar-faculty" className="text-xs font-semibold text-wine-950 block">
                    5. Fakultas <span className="text-status-error">*</span>
                  </label>
                  <select
                    id="daftar-faculty"
                    value={faculty}
                    onChange={(e) => handleFacultyChange(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-base sm:text-sm text-wine-950"
                  >
                    {store.faculties.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                    <option value="Umum / Eksternal">Umum / Eksternal</option>
                  </select>
                </div>

                {/* Field 6: Program Studi */}
                <div className="space-y-1">
                  <label htmlFor="daftar-prodi" className="text-xs font-semibold text-wine-950 block">
                    6. Program Studi / Instansi <span className="text-status-error">*</span>
                  </label>
                  <input
                    id="daftar-prodi"
                    type="text"
                    required
                    value={studyProgram}
                    onChange={(e) => setStudyProgram(e.target.value)}
                    placeholder="Contoh: S1 Manajemen / Instansi"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                  />
                </div>
              </div>

              {/* Consent Checkbox */}
              <div className="pt-2.5 border-t border-neutral-stroke-soft">
                <label htmlFor="daftar-consent" className="flex items-start gap-2.5 cursor-pointer py-1.5 text-[11px] sm:text-xs text-neutral-muted">
                  <input
                    id="daftar-consent"
                    type="checkbox"
                    checked={agreedConsent}
                    onChange={(e) => setAgreedConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-neutral-border text-brand-burgundy focus:ring-brand-burgundy/30 shrink-0"
                  />
                  <span className="leading-snug">
                    Data yang saya masukkan benar &amp; saya menyetujui tata tertib serta verifikasi kehadiran acara HIPMI CENTRAL.
                  </span>
                </label>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-neutral-stroke-soft flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 sm:gap-3">
                <Link
                  href={backTargetHref}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-full border border-neutral-border text-xs font-semibold text-wine-950 hover:bg-surface-warm-white transition-colors"
                >
                  {ticketTypes.length > 1 ? "Ubah Tiket" : "Kembali"}
                </Link>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white font-semibold text-xs sm:text-[13px] transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <span>Memproses Data...</span>
                  ) : selectedTicket?.price > 0 ? (
                    <>
                      <span>Lanjut Bayar QRIS (5 Menit)</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>Konfirmasi &amp; Terbitkan E-Tiket</span>
                      <ShieldCheck className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </PublicShell>
  );
}
