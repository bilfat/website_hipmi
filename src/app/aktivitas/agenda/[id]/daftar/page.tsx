"use client";

import { use, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import { TicketWaitingGate } from "@/components/ticketing/ticket-waiting-gate";
import { useTicketEventDetail } from "@/lib/client/ticket-event";
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  Ticket,
  Clock,
  Sparkles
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
  const { id } = use(params);
  return (
    <TicketWaitingGate key={id} eventId={id}>
      <TicketRegistrationContent params={params} />
    </TicketWaitingGate>
  );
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
    ticketTypes.find((tt) => tt.id === ticketTypeId) || ticketTypes[0];

  // Map faculty & study program from currentUser if available
  const userFacultyObj = store.faculties.find((f) => f.id === currentUser?.faculty_id) || store.faculties[0];
  const userStudyProgramObj = userFacultyObj?.study_programs?.find((sp: { id: string; name: string }) => sp.id === currentUser?.study_program_id) || userFacultyObj?.study_programs?.[0];

  // 6 Identity fields state (never prefill NIM/phone/consent defaults for guests)
  const [name, setName] = useState(currentUser?.name || "");
  const [nim, setNim] = useState(currentUser?.nim || "");
  const [email, setEmail] = useState(currentUser?.email || "");
  const [phone, setPhone] = useState(currentUser?.phone || "");
  const [faculty, setFaculty] = useState(userFacultyObj?.name || "");

  const currentFacultyObj = store.faculties.find((f) => f.name === faculty) || store.faculties[0];
  const [studyProgram, setStudyProgram] = useState(
    currentUser?.study_program || userStudyProgramObj?.name || "",
  );

  const [agreedConsent, setAgreedConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!faculty && userFacultyObj?.name) {
      setFaculty(userFacultyObj.name);
    }
    if (!studyProgram && (currentUser?.study_program || userStudyProgramObj?.name)) {
      setStudyProgram(currentUser?.study_program || userStudyProgramObj?.name || "");
    }
  }, [faculty, studyProgram, userFacultyObj?.name, userStudyProgramObj?.name, currentUser?.study_program]);

  if (!evt) {
    if (eventLoading) return <BrandLoader message="Memuat acara..." />;
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
          <Ticket className="w-12 h-12 text-amber-600 mx-auto" />
          <h1 className="font-serif text-2xl font-bold text-wine-950">Acara Tidak Ditemukan</h1>
          <p className="text-xs text-neutral-dark">{eventError || "Agenda acara yang Anda cari tidak tersedia atau belum dipublikasikan."}</p>
          <Link href="/aktivitas/agenda" className="inline-block px-6 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold">
            Kembali ke Daftar Agenda
          </Link>
        </div>
      </PublicShell>
    );
  }

  const handleFacultyChange = (newFaculty: string) => {
    setFaculty(newFaculty);
    const fObj = store.faculties.find((f) => f.name === newFaculty);
    if (fObj && fObj.study_programs && fObj.study_programs.length > 0) {
      setStudyProgram(fObj.study_programs[0].name);
    } else if (newFaculty === "Umum / Eksternal") {
      setStudyProgram("Umum / Eksternal Universitas Telkom");
    } else {
      setStudyProgram("");
    }
  };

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

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-6 space-y-8 pb-16">
        {/* Navigation Breadcrumb */}
        <Link
          href={`/aktivitas/agenda/${evt.id}/tiket`}
          className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Pemilihan Tiket</span>
        </Link>

        {/* Header Section */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-wine-950/5 text-neutral-light">
              Langkah 2 dari 3
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-wine-950">
            Formulir Data Diri Peserta
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark">
            Pastikan data diri Anda akurat untuk penerbitan e-tiket resmi dan verifikasi kehadiran.
          </p>
        </div>

        {/* Ticket Summary Capsule */}
        <div className="p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-surface-card border border-wine-950/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Ticket className="w-4 h-4 text-brand-burgundy" />
              <span className="text-xs font-mono font-bold uppercase text-brand-burgundy">
                {selectedTicket?.name || "Kategori Tiket"}
              </span>
            </div>
            <h3 className="font-serif text-lg font-bold text-wine-950">
              {evt.title}
            </h3>
            <p className="text-xs text-neutral-muted">
              Venue: {evt.location}
            </p>
          </div>

          <div className="sm:text-right shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-wine-950/10">
            <span className="text-[11px] text-neutral-muted block uppercase font-mono">
              Total Biaya
            </span>
            <span className="font-serif text-xl sm:text-2xl font-bold text-brand-burgundy">
              {selectedTicket?.price === 0
                ? "GRATIS"
                : `Rp ${selectedTicket?.price.toLocaleString("id-ID")}`}
            </span>
          </div>
        </div>

        {/* Logged-in User Autofill Hint */}
        {currentUser && (
          <div className="p-3.5 rounded-xl bg-gold-400/10 border border-gold-400/20 flex flex-wrap items-center justify-between gap-2 text-xs text-wine-950">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-gold-600 shrink-0" />
              <span>
                Sedang login sebagai <strong>{currentUser.name}</strong>?
              </span>
            </div>
            <button
              type="button"
              onClick={handlePrefillCurrentUser}
              className="min-h-[38px] sm:min-h-0 px-3 py-1.5 sm:py-1 rounded-lg bg-white border border-gold-500/30 text-wine-950 font-medium hover:bg-gold-50 transition-colors text-[11px]"
            >
              Gunakan Data Akun Ini
            </button>
          </div>
        )}

        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="p-4 sm:p-8 rounded-xl sm:rounded-3xl bg-surface-card border border-wine-950/10 shadow-lg space-y-5 sm:space-y-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-wine-950/80 font-mono">
              6 Kolom Identitas Peserta
            </h2>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Field 1: Nama Lengkap */}
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-semibold text-wine-950">
                  1. Nama Lengkap (Sesuai KTP / KTM) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Muhammad Bintang Al-Fath"
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
                />
              </div>

              {/* Field 2: NIM */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-wine-950">
                  2. Nomor Induk Mahasiswa (NIM) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nim}
                  onChange={(e) => setNim(e.target.value)}
                  placeholder="Contoh: 1301213001"
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950 font-mono"
                />
              </div>

              {/* Field 3: WhatsApp */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-wine-950">
                  3. Nomor WhatsApp Aktif <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
                />
              </div>

              {/* Field 4: Email */}
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-semibold text-wine-950">
                  4. Alamat Email Aktif <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Contoh: bintang@telkomuniversity.ac.id"
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
                />
                <span className="text-[11px] text-neutral-muted block">
                  E-tiket dan konfirmasi pemesanan akan dikirimkan ke alamat email ini.
                </span>
              </div>

              {/* Field 5: Fakultas */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-wine-950">
                  5. Fakultas <span className="text-red-500">*</span>
                </label>
                <select
                  value={faculty}
                  onChange={(e) => handleFacultyChange(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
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
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-wine-950">
                  6. Program Studi / Instansi <span className="text-red-500">*</span>
                </label>
                {faculty !== "Umum / Eksternal" &&
                currentFacultyObj?.study_programs &&
                currentFacultyObj.study_programs.length > 0 ? (
                  <select
                    value={studyProgram}
                    onChange={(e) => setStudyProgram(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
                  >
                    {currentFacultyObj.study_programs.map((sp: { id: string; name: string }) => (
                      <option key={sp.id} value={sp.name}>
                        {sp.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={studyProgram}
                    onChange={(e) => setStudyProgram(e.target.value)}
                    placeholder="Contoh: Umum / S1 Manajemen / Nama Instansi"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
                  />
                )}
              </div>
            </div>

            {/* Consent Checkbox */}
            <div className="pt-4 border-t border-wine-950/10">
              <label className="flex items-start gap-3 cursor-pointer text-xs text-neutral-dark">
                <input
                  type="checkbox"
                  checked={agreedConsent}
                  onChange={(e) => setAgreedConsent(e.target.checked)}
                  className="mt-0.5 rounded border-wine-950/20 text-brand-burgundy focus:ring-brand-burgundy/30"
                />
                <span className="leading-relaxed">
                  Saya menyatakan bahwa data yang saya masukkan adalah sah dan benar. Saya menyetujui seluruh ketentuan tata tertib acara HIPMI CENTRAL serta penggunaan data pribadi untuk keperluan verifikasi kehadiran acara ini.
                </span>
              </label>
            </div>
          </div>

          {/* Action Button */}
          <div className="flex flex-wrap items-center justify-end gap-3 sm:gap-4">
            <Link
              href={`/aktivitas/agenda/${evt.id}/tiket`}
              className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full border border-wine-950/20 text-xs font-medium text-wine-950 hover:bg-wine-950/5 transition-colors"
            >
              Ubah Tiket
            </Link>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-8 py-3 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-medium text-xs sm:text-sm shadow-xl transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Memproses Data...</span>
              ) : selectedTicket?.price > 0 ? (
                <>
                  <span>Lanjut ke Pembayaran QRIS (5 Menit)</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <span>Konfirmasi & Terbitkan E-Tiket Gratis</span>
                  <ShieldCheck className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </PublicShell>
  );
}
