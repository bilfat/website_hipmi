"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { RecordTransactionModal } from "@/components/organization/finance-modals";
import {
  ChevronLeft,
  Ticket,
  Megaphone,
  TrendingUp,
  ShieldCheck,
  Info,
  Banknote,
  CheckCircle2,
} from "lucide-react";

/**
 * FIN-09 Revenue Monitoring (Decision #6):
 * - Ticket (paid) and Paid Medpart (payment_verified/approved/published) are aggregated here & in LPJ Bab 5.
 * - They do NOT auto-post into central finance_transactions until physically deposited to Bendum via
 *   "Catat Setoran Internal (income)" + transfer proof for reconciliation.
 */
export default function FinanceRevenueMonitoringPage() {
  const { store, currentUser, permissions } = useAppData();

  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [serverRevenue, setServerRevenue] = useState<{
    ticket_revenue_aggregate: number;
    medpart_revenue_aggregate: number;
  } | null>(null);

  useEffect(() => {
    if (!permissions?.isBendum && !permissions?.isTopManagement && !permissions?.isSekum) {
      return;
    }
    let cancelled = false;
    apiFetch<{
      ticket_revenue_aggregate: number;
      medpart_revenue_aggregate: number;
    }>("/api/v1/finance/revenue-summary")
      .then((res) => {
        if (!cancelled) setServerRevenue(res);
      })
      .catch(() => {
        // fallback to client store if endpoint unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [permissions?.isBendum, permissions?.isTopManagement, permissions?.isSekum]);

  // Aggregate ticket revenue (per event — zero participant PII exposed to Bendum!)
  const eventRevenueRows = store.events.map((evt) => {
    const paidReservations = store.reservations.filter(
      (r) => r.event_id === evt.id && r.payment_status === "paid"
    );
    const revenue = paidReservations.reduce((sum, r) => sum + (r.amount || 0), 0);
    return {
      id: evt.id,
      title: evt.title,
      unit: evt.organizer_unit,
      ticketCount: paidReservations.length,
      revenue,
    };
  });

  const ticketRevenue =
    serverRevenue?.ticket_revenue_aggregate ??
    eventRevenueRows.reduce((sum, r) => sum + r.revenue, 0);
  const medpartPaid = store.medpart_submissions.filter(
    (m) =>
      m.package_type === "Berbayar" &&
      ["payment_verified", "approved", "published"].includes(m.status)
  );
  const medpartRevenue =
    serverRevenue?.medpart_revenue_aggregate ??
    medpartPaid.reduce((sum, m) => sum + m.amount, 0);
  const grandTotalRevenue = ticketRevenue + medpartRevenue;

  const depositedIncomeTotal = (store.finance_transactions || [])
    .filter(
      (tx) =>
        tx.type === "income" &&
        tx.status === "posted" &&
        (tx.category.toLowerCase().includes("setoran") ||
          tx.category.toLowerCase().includes("tiket") ||
          tx.category.toLowerCase().includes("medpart"))
    )
    .reduce((sum, tx) => sum + tx.amount, 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              href="/organization/finance"
              className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Keuangan Sentral</span>
            </Link>
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
              • Rekap Pendapatan Agregat
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Monitoring Pendapatan Tiket &amp; Medpart
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Agregasi pendapatan dari penjualan tiket event dan paket Media Partner berbayar terverifikasi tanpa menampilkan data pribadi (PII) peserta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {permissions?.isBendum && (
            <button
              type="button"
              onClick={() => setDepositModalOpen(true)}
              className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5"
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>Catat Setoran Internal ke Kas</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950 shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Privasi PII Terproteksi</span>
          </span>
        </div>
      </div>

      {/* Reconciliation Rule Banner */}
      <div className="p-4 rounded-2xl bg-amber-50/85 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <span>
          <strong>Aturan Rekonsiliasi Kas Pusat:</strong> Pembayaran tiket (<code>paid</code>) dan Medpart berbayar (<code>payment_verified</code>) dihitung otomatis sebagai agregat di halaman ini &amp; Bab 5 LPJ, namun <strong>tidak otomatis menambah saldo Buku Kas Pusat</strong>. Saldo kas baru bertambah setelah unit menyetorkan dana fisik/transfer ke Bendum melalui tombol <em>Catat Setoran Internal ke Kas</em> (dengan bukti transfer). Total setoran tercatat saat ini: <strong className="font-mono">Rp {depositedIncomeTotal.toLocaleString("id-ID")}</strong>.
        </span>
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
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-neutral-light">
            <span className="text-[10px] font-mono uppercase font-bold">Total Agregat Pendapatan</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <strong className="font-mono text-2xl font-bold text-emerald-700 block">
            Rp {grandTotalRevenue.toLocaleString("id-ID")}
          </strong>
          <span className="text-[11px] text-neutral-dark">Gabungan tiket &amp; medpart terverifikasi</span>
        </div>

        <div className="p-5 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-neutral-light">
            <span className="text-[10px] font-mono uppercase font-bold">Pendapatan Tiket Event</span>
            <Ticket className="w-4 h-4 text-brand-burgundy" />
          </div>
          <strong className="font-mono text-2xl font-bold text-brand-burgundy block">
            Rp {ticketRevenue.toLocaleString("id-ID")}
          </strong>
          <span className="text-[11px] text-neutral-dark">{store.tickets.length} tiket diterbitkan</span>
        </div>

        <div className="p-5 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-neutral-light">
            <span className="text-[10px] font-mono uppercase font-bold">Pendapatan Media Partner</span>
            <Megaphone className="w-4 h-4 text-[#AF7D66]" />
          </div>
          <strong className="font-mono text-2xl font-bold text-wine-950 block">
            Rp {medpartRevenue.toLocaleString("id-ID")}
          </strong>
          <span className="text-[11px] text-neutral-dark">{medpartPaid.length} paket berbayar terverifikasi</span>
        </div>
      </div>

      {/* Breakdown per Event */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-4">
        <h2 className="font-serif text-lg font-bold text-wine-950">
          Rekap Agregat per Agenda &amp; Event
        </h2>
        <div className="space-y-2.5 text-xs">
          {eventRevenueRows.map((row) => (
            <div
              key={row.id}
              className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <strong className="font-serif text-sm text-wine-950 block">{row.title}</strong>
                <span className="text-[11px] text-neutral-dark">
                  {row.unit} • {row.ticketCount} e-tiket terbit
                </span>
              </div>
              <strong className="font-mono text-sm text-emerald-700">
                Rp {row.revenue.toLocaleString("id-ID")}
              </strong>
            </div>
          ))}
        </div>
      </section>

      {permissions?.isBendum && (
        <RecordTransactionModal
          isOpen={depositModalOpen}
          onClose={() => setDepositModalOpen(false)}
          store={store}
          currentUser={currentUser}
          sourceAccountLabel="Setoran Internal (Tiket / Medpart) ke Kas Utama"
          onSuccess={(msg) => setFeedback(msg)}
        />
      )}
    </div>
  );
}
