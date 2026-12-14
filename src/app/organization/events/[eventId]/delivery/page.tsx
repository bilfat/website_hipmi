"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  ChevronLeft,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  ShieldCheck
} from "lucide-react";

interface DeliveryLogRow {
  id: string;
  ticket_id: string;
  recipient_email: string;
  status: "sent" | "failed";
  attempts: number;
  last_error: string | null;
  sent_at: string;
}

export default function TicketDeliveryHistoryPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = use(params);
  const { store } = useAppData();

  const event = store.events.find((e) => e.id === eventId);
  const tickets = store.tickets.filter((t) => t.event_id === eventId);

  const [logsByTicket, setLogsByTicket] = useState<Record<string, { status: string; attempts: number; lastError?: string | null; sentAt?: string }>>({});
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const loadDeliveryLogs = useCallback(async () => {
    try {
      const res = await apiFetch<{ logs: DeliveryLogRow[] }>(
        `/api/v1/events/${encodeURIComponent(eventId)}/delivery`,
      );
      const map: Record<string, { status: string; attempts: number; lastError?: string | null; sentAt?: string }> = {};
      for (const log of res.logs) {
        const existing = map[log.ticket_id];
        if (!existing) {
          map[log.ticket_id] = {
            status: log.status,
            attempts: log.attempts,
            lastError: log.last_error,
            sentAt: log.sent_at,
          };
        } else {
          existing.attempts = Math.max(existing.attempts, log.attempts);
        }
      }
      setLogsByTicket(map);
    } catch {
      // ignore initial log fetch errors
    }
  }, [eventId]);

  useEffect(() => {
    void loadDeliveryLogs();
  }, [loadDeliveryLogs]);

  if (!event) return null;

  const handleResend = async (ticketId: string, ticketToken: string, email: string) => {
    setResendingId(ticketId);
    setNotice(null);
    try {
      const res = await apiFetch<{ resent: boolean; attempts: number }>(
        `/api/v1/events/${encodeURIComponent(eventId)}/tickets/${encodeURIComponent(ticketId)}/resend`,
        { method: "POST" },
      );
      await loadDeliveryLogs();
      setNotice({
        ok: true,
        text: `E-tiket ${ticketToken} berhasil dikirim ulang ke ${email} (Percobaan #${res.attempts}). Token tiket tetap sama sesuai aturan integritas ID.`,
      });
    } catch (err) {
      await loadDeliveryLogs();
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal mengirim ulang e-tiket melalui Brevo.",
      });
    } finally {
      setResendingId(null);
    }
  };

  return (
    <OrganizationShell>
      <div className="space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href={`/organization/events/${eventId}`}
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> {event.title}
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950">
              Ticket Delivery & Email History
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Log pengiriman e-tiket digital ke email peserta. Fitur resend menjaga integritas nomor tiket tanpa menerbitkan token baru.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-surface-base border border-wine-100 flex items-center gap-2 text-xs">
            <ShieldCheck className="w-4 h-4 text-brand-burgundy" />
            <span className="text-wine-700 font-medium">Idempotent Resend Enforced</span>
          </div>
        </div>

        {notice && (
          <div
            className={`p-4 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              notice.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {notice.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Delivery Log Table */}
        <div className="bg-white rounded-2xl border border-wine-100 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-wine-50/50 text-wine-700 font-semibold border-b border-wine-100">
                <tr>
                  <th className="py-3.5 px-4">Token Tiket</th>
                  <th className="py-3.5 px-4">Nama Peserta & NIM</th>
                  <th className="py-3.5 px-4">Alamat Email Tujuan</th>
                  <th className="py-3.5 px-4">Status Pengiriman</th>
                  <th className="py-3.5 px-4 text-center">Percobaan</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-wine-50 text-wine-800">
                {tickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-wine-500">
                      Belum ada e-tiket yang diterbitkan untuk agenda ini.
                    </td>
                  </tr>
                ) : (
                  tickets.map((tkt) => {
                    const delivery = logsByTicket[tkt.id];
                    const isFailed = delivery?.status === "failed";
                    const isSent = delivery?.status === "sent";
                    return (
                      <tr key={tkt.id} className="hover:bg-surface-base">
                        <td className="py-3.5 px-4 font-mono font-bold text-brand-burgundy">
                          <Link href={`/tiket/${encodeURIComponent(tkt.ticket_token)}`} target="_blank" className="hover:underline">
                            {tkt.ticket_token}
                          </Link>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-wine-950 font-display text-sm">
                            {tkt.participant_name}
                          </span>
                          <p className="text-[11px] text-wine-500 font-mono">NIM {tkt.participant_nim}</p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-wine-700">
                          {tkt.participant_email}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isFailed
                                ? "bg-rose-100 text-rose-800"
                                : isSent
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {isFailed ? "Gagal Kirim" : isSent ? "Terkirim (Brevo)" : delivery?.status === "pending" ? "Sedang Dikirim" : "Belum Ada Log"}
                          </span>
                          {delivery?.lastError && (
                            <p className="text-[10px] text-rose-700 mt-0.5 line-clamp-1">
                              {delivery.lastError}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-bold text-wine-900">
                          {delivery?.attempts ?? 0}x
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={resendingId === tkt.id}
                            onClick={() => void handleResend(tkt.id, tkt.ticket_token, tkt.participant_email)}
                            className="px-3 py-1.5 rounded-lg border border-wine-200 hover:bg-wine-50 disabled:opacity-50 text-wine-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
                          >
                            <RotateCw className={`w-3 h-3 text-brand-burgundy ${resendingId === tkt.id ? "animate-spin" : ""}`} />
                            {resendingId === tkt.id ? "Mengirim..." : "Kirim Ulang"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </OrganizationShell>
  );
}
