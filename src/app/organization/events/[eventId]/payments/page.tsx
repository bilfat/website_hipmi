"use client";

import { use, useState } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFinanceTxFromApi,
  patchEntityInSlice,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import {
  CreditCard,
  ChevronLeft,
  CheckCircle2,
  XCircle,
  Eye,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Clock,
  QrCode
} from "lucide-react";

export default function EventPaymentsVerificationPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = use(params);
  const { store, patchPayload } = useAppData();

  const event = store.events.find((e) => e.id === eventId);
  const reservations = store.reservations.filter((r) => r.event_id === eventId);

  const pendingPayments = reservations.filter(
    (r) => r.payment_status === "pending_verification"
  );
  const approvedPayments = reservations.filter((r) => r.payment_status === "paid");

  const [selectedProof, setSelectedProof] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  if (!event) return null;

  const handleApprovePayment = async (reservationId: string) => {
    const targetRes = reservations.find((r) => r.id === reservationId);
    try {
      const res = await apiFetch<{
        ticket: { id?: string; ticket_token: string };
        email_delivery: { status: string } | null;
        synced_transaction?: Record<string, unknown> | null;
      }>(
        `/api/v1/events/${encodeURIComponent(eventId)}/payments/${encodeURIComponent(reservationId)}/verify`,
        { method: "POST", skipGlobalMutationEvent: true, body: { decision: "approve" } }
      );
      patchPayload(
        (prev) => ({
          ...prev,
          transactions: res.synced_transaction
            ? upsertEntityInSlice(
                prev.transactions,
                normalizeFinanceTxFromApi(res.synced_transaction),
                "prepend",
              )
            : prev.transactions,
          reservations: patchEntityInSlice(prev.reservations, reservationId, {
            payment_status: "paid",
            registration_status: "issued",
          }),
          issuedTickets:
            res.ticket?.id && targetRes
              ? upsertEntityInSlice(prev.issuedTickets, {
                  id: res.ticket.id,
                  reservation_id: reservationId,
                  event_id: eventId,
                  ticket_type_id: targetRes.ticket_type_id,
                  ticket_token: res.ticket.ticket_token,
                  participant_name: targetRes.participant_name,
                  participant_nim: targetRes.participant_nim,
                  participant_email: targetRes.participant_email,
                  issued_at: new Date().toISOString(),
                  is_checked_in: false,
                })
              : prev.issuedTickets,
          ticketTypes: targetRes
            ? patchEntityInSlice(prev.ticketTypes, targetRes.ticket_type_id, (tt) => ({
                ...tt,
                quota_reserved: Math.max(0, tt.quota_reserved - 1),
                quota_sold: tt.quota_sold + 1,
              }))
            : prev.ticketTypes,
        }),
        { touchesPublicSlice: true },
      );
      setActionNotice(
        `Pembayaran disetujui! E-Tiket ${res.ticket.ticket_token} diterbitkan (Email: ${res.email_delivery?.status === "pending" ? "sedang dikirim" : res.email_delivery?.status ?? "sudah diproses"}).`
      );
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Gagal memverifikasi pembayaran.");
    }
  };

  const handleRejectPayment = async (reservationId: string) => {
    if (!rejectReason) {
      alert("Alasan penolakan bukti transfer wajib disertakan.");
      return;
    }

    const targetRes = reservations.find((r) => r.id === reservationId);
    try {
      await apiFetch(
        `/api/v1/events/${encodeURIComponent(eventId)}/payments/${encodeURIComponent(reservationId)}/verify`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: { decision: "reject", rejection_reason: rejectReason },
        }
      );
      patchPayload(
        (prev) => ({
          ...prev,
          reservations: removeEntityFromSlice(prev.reservations, reservationId),
          ticketTypes: targetRes
            ? patchEntityInSlice(prev.ticketTypes, targetRes.ticket_type_id, (tt) => ({
                ...tt,
                quota_reserved: Math.max(0, tt.quota_reserved - 1),
              }))
            : prev.ticketTypes,
        }),
        { touchesPublicSlice: true },
      );
      setRejectId(null);
      setRejectReason("");
      setActionNotice("Pembayaran ditolak. Bukti transfer & reservasi dihapus, kuota telah dikembalikan.");
      setTimeout(() => setActionNotice(null), 3000);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Gagal menolak pembayaran.");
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
              Payment Verification Desk
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Pemeriksaan bukti transfer QRIS pendaftar. Verifikator pembayaran adalah panitia pelaksana agenda (bukan Bendum).
            </p>
          </div>

          <div className="p-3 rounded-xl bg-surface-base border border-wine-100 flex items-center gap-2 text-xs">
            <ShieldCheck className="w-4 h-4 text-brand-burgundy" />
            <span className="text-wine-700 font-medium">Organizer Verification Role</span>
          </div>
        </div>

        {actionNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Pending Payments Queue */}
        <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-wine-950 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              Bukti Bayar Menunggu Verifikasi ({pendingPayments.length})
            </h3>
            <span className="text-xs text-wine-500">Persetujuan menerbitkan e-tiket secara otomatis</span>
          </div>

          {pendingPayments.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-surface-base border border-wine-100 text-wine-500 text-xs">
              Tidak ada pembayaran pending. Seluruh transaksi telah diperiksa.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-wine-100">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead className="bg-[#FCF8F6] border-b border-wine-100">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-wine-700">
                    <th className="py-3 px-4 font-semibold">Peserta</th>
                    <th className="py-3 px-4 font-semibold">NIM &amp; Kontak</th>
                    <th className="py-3 px-4 font-semibold">Nominal</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 text-right font-semibold">Aksi Verifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-wine-100 text-xs bg-white">
                  {pendingPayments.map((res) => (
                    <tr key={res.id} className="hover:bg-[#FCF8F6]/60 transition-colors">
                      <td className="py-3.5 px-4 max-w-[200px]">
                        <p className="font-bold text-wine-900 font-display text-sm truncate">{res.participant_name}</p>
                        <p className="text-[11px] text-wine-500 truncate">{res.participant_email}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono font-semibold text-brand-burgundy block">{res.participant_nim}</span>
                        <span className="text-[11px] text-wine-600">{res.participant_phone}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono font-bold text-brand-burgundy">
                        Rp {res.amount.toLocaleString("id-ID")}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                          {res.payment_status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!res.proof_file_name) {
                                setSelectedProof("UNAVAILABLE");
                                return;
                              }
                              if (res.proof_file_name.startsWith("http")) {
                                setSelectedProof(res.proof_file_name);
                                return;
                              }
                              try {
                                const signed = await apiFetch<{ downloadUrl: string }>(
                                  `/api/v1/events/${encodeURIComponent(eventId)}/payments/${encodeURIComponent(res.id)}/proof`
                                );
                                setSelectedProof(signed.downloadUrl);
                              } catch {
                                setSelectedProof("UNAVAILABLE");
                              }
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-wine-200 hover:bg-wine-50 text-wine-800 font-semibold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" /> Bukti
                          </button>

                          <button
                            type="button"
                            onClick={() => setRejectId(res.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 font-semibold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Tolak
                          </button>

                          <button
                            type="button"
                            onClick={() => handleApprovePayment(res.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 shadow-2xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Setujui
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Rejection Modal */}
        {rejectId && (
          <ModalPortal isOpen={Boolean(rejectId)} onClose={() => setRejectId(null)}>
            <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]" onClick={() => setRejectId(null)}>
              <div
                role="dialog"
                aria-modal="true"
                className="max-w-md w-full max-h-[90dvh] overflow-y-auto bg-white rounded-2xl p-6 border border-wine-200 shadow-xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
              <h3 className="font-display font-bold text-lg text-wine-950">
                Alasan Penolakan Bukti Pembayaran
              </h3>
              <p className="text-xs text-wine-600">
                Peserta akan menerima notifikasi status pembayaran ditolak beserta alasan penolakan ini.
              </p>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Nominal transfer kurang / bukti tidak terbaca..."
                className="w-full text-xs p-3 rounded-lg border border-wine-200 focus:outline-none focus:ring-1 focus:ring-brand-burgundy"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectId(null)}
                  className="px-3 py-1.5 rounded-lg border border-wine-200 text-xs font-medium text-wine-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => handleRejectPayment(rejectId)}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                >
                  Konfirmasi Tolak
                </button>
              </div>
            </div>
            </div>
          </ModalPortal>
        )}

        {/* Image Proof Modal Preview */}
        {selectedProof && (
          <ModalPortal isOpen={Boolean(selectedProof)} onClose={() => setSelectedProof(null)}>
            <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]" onClick={() => setSelectedProof(null)}>
              <div
                role="dialog"
                aria-modal="true"
                className="max-w-lg w-full max-h-[90dvh] flex flex-col bg-white rounded-2xl p-6 border border-wine-200 shadow-2xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-wine-950 text-sm">
                  Pratinjau Bukti Pembayaran QRIS
                </h4>
                <button
                  type="button"
                  onClick={() => setSelectedProof(null)}
                  className="text-xs font-semibold text-wine-600 hover:text-wine-950"
                >
                  Tutup [×]
                </button>
              </div>

              <div className="w-full h-80 rounded-xl bg-slate-900 overflow-hidden flex flex-col items-center justify-center relative">
                {selectedProof.startsWith("http") || selectedProof.startsWith("/") ? (
                  selectedProof.split("?")[0].toLowerCase().endsWith(".pdf") ? (
                    <iframe
                      src={selectedProof}
                      title="Pratinjau PDF Bukti Pembayaran"
                      className="w-full h-full bg-white"
                    />
                  ) : (
                    <img
                      src={selectedProof}
                      alt="Bukti Transfer"
                      className="w-full h-full object-contain"
                    />
                  )
                ) : (
                  <p className="text-xs text-white/75 px-6 text-center">
                    Bukti pembayaran belum diunggah atau tidak tersedia untuk pratinjau.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                {(selectedProof.startsWith("http") || selectedProof.startsWith("/")) ? (
                  <a
                    href={selectedProof}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-brand-burgundy underline"
                  >
                    Buka Bukti di Tab Baru
                  </a>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => setSelectedProof(null)}
                  className="px-4 py-1.5 rounded-lg bg-brand-burgundy text-white text-xs font-semibold"
                >
                  Tutup Pratinjau
                </button>
              </div>
            </div>
            </div>
          </ModalPortal>
        )}
      </div>
    </OrganizationShell>
  );
}
