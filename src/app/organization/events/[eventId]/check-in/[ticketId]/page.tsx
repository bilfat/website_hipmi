"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { patchEntityInSlice } from "@/lib/client/app-data-patchers";
import {
  UserCheck,
  ChevronLeft,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Building,
  User,
  Ticket
} from "lucide-react";

export default function ManualCheckInDetailPage({
  params,
}: {
  params: Promise<{ eventId: string; ticketId: string }>;
}) {
  const { eventId, ticketId } = use(params);
  const router = useRouter();
  const { store, currentUser, permissions, patchPayload } = useAppData();

  const event = store.events.find((e) => e.id === eventId);
  const ticket = store.tickets.find((t) => t.id === ticketId || t.ticket_token === ticketId);

  const [operatorNotes, setOperatorNotes] = useState("");
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  if (!event || !ticket) {
    return (
      <OrganizationShell>
        <div className="p-12 text-center rounded-2xl bg-white border border-wine-100 space-y-4">
          <AlertTriangle className="w-10 h-10 text-brand-burgundy mx-auto" />
          <h2 className="text-xl font-bold font-display text-wine-950">Tiket Tidak Ditemukan</h2>
          <p className="text-sm text-wine-600">ID "{ticketId}" tidak terdaftar.</p>
          <Link
            href={`/organization/events/${eventId}/attendance`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-burgundy text-white text-xs font-semibold"
          >
            <ChevronLeft className="w-4 h-4" /> Kembali ke Daftar Kehadiran
          </Link>
        </div>
      </OrganizationShell>
    );
  }

  const handleToggleCheckIn = async () => {
    if (ticket.is_checked_in) {
      setActionNotice("Tiket sudah tercatat HADIR di sistem.");
      return;
    }
    try {
      await apiFetch(`/api/v1/events/${encodeURIComponent(eventId)}/check-in`, {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          ticket_token: ticket.ticket_token,
          method: "manual_token",
          notes: operatorNotes.trim() || undefined,
        },
      });
      patchPayload((prev) => ({
        ...prev,
        issuedTickets: patchEntityInSlice(prev.issuedTickets, ticket.id, {
          is_checked_in: true,
          checked_in_at: new Date().toISOString(),
          check_in_operator_id: currentUser?.id ?? null,
        }),
      }));
      setActionNotice(
        `Status peserta "${ticket.participant_name}" berhasil diubah menjadi HADIR (Manual).`
      );
      setTimeout(() => setActionNotice(null), 3000);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Gagal melakukan check-in manual.");
    }
  };

  return (
    <OrganizationShell>
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex items-center justify-between border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href={`/organization/events/${eventId}/attendance`}
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Log Presensi
              </Link>
            </div>
            <h1 className="text-2xl font-display font-bold text-wine-950">
              Detail / Manual Check-in
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Pemeriksaan identitas fisik peserta dan override check-in manual oleh petugas registrasi.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-surface-base border border-wine-100 flex items-center gap-2 text-xs">
            <ShieldCheck className="w-4 h-4 text-brand-burgundy" />
            <span className="text-wine-700 font-medium">Petugas Resmi Meja Registrasi</span>
          </div>
        </div>

        {actionNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Ticket & Participant Card */}
        <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-wine-100 pb-4">
            <div>
              <span className="text-xs text-wine-500 font-medium">Token E-Tiket:</span>
              <p className="font-mono font-bold text-xl text-brand-burgundy">{ticket.ticket_token}</p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                ticket.is_checked_in
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {ticket.is_checked_in ? "Sudah Hadir" : "Belum Hadir"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-surface-base border border-wine-100 space-y-1">
              <span className="text-wine-500 font-medium">Nama Peserta:</span>
              <p className="font-bold text-wine-900 text-sm">{ticket.participant_name}</p>
              <p className="text-wine-600 font-mono">NIM Telkom: {ticket.participant_nim}</p>
            </div>

            <div className="p-3 rounded-xl bg-surface-base border border-wine-100 space-y-1">
              <span className="text-wine-500 font-medium">Kontak Terdaftar:</span>
              <p className="font-mono text-wine-800">{ticket.participant_email}</p>
              <p className="text-wine-500">Agenda: {event.title}</p>
            </div>
          </div>

          {ticket.is_checked_in && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <span className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Waktu Check-in Tercatat:
              </span>
              <p className="font-mono">
                {ticket.checked_in_at ? new Date(ticket.checked_in_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", hour12: false }) : "-"} WIB
              </p>
              <p className="text-[11px] text-emerald-700">Operator ID: {ticket.check_in_operator_id || "Petugas Presensi"}</p>
            </div>
          )}

          <div className="space-y-1.5 text-xs">
            <label className="font-bold text-wine-900 uppercase">Catatan Petugas Meja (Opsional)</label>
            <input
              type="text"
              placeholder="Contoh: Identitas diverifikasi via KTM Telkom fisik / KTP"
              value={operatorNotes}
              onChange={(e) => setOperatorNotes(e.target.value)}
              className="w-full text-xs p-2.5 rounded-xl border border-wine-200 focus:outline-none focus:ring-1 focus:ring-brand-burgundy text-wine-900"
            />
          </div>

          <div className="pt-4 border-t border-wine-100 flex items-center justify-between">
            <Link
              href={`/tiket/${ticket.ticket_token}`}
              target="_blank"
              className="text-xs font-semibold text-brand-burgundy hover:underline"
            >
              Lihat E-Tiket Digital Peserta
            </Link>

            <button
              type="button"
              disabled={ticket.is_checked_in}
              onClick={handleToggleCheckIn}
              className={`px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 shadow-xs transition-all ${
                ticket.is_checked_in
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-not-allowed opacity-80"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>{ticket.is_checked_in ? "Sudah Check-in" : "Tandai Hadir Manual"}</span>
            </button>
          </div>
        </div>
      </div>
    </OrganizationShell>
  );
}
