"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { ModalPortal } from "@/components/ui/modal-portal";
import type {
  MedpartAuditItem,
  MedpartAuditPackageSummary,
} from "@/app/api/v1/finance/revenue-summary/route";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Download,
  ExternalLink,
  Eye,
  Info,
  Megaphone,
  Package,
  Search,
  X,
} from "lucide-react";

function csvCell(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

function formatDateTimeId(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTimeId(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/**
 * Audit Media Partner Berbayar (Halaman Khusus Bendum).
 * Menampilkan keseluruhan transaksi paket berbayar yang status pembayarannya sudah ACC,
 * beserta tanggal pengajuan dan preview bukti bayar, serta terpisah dari Saldo Kas Kabinet.
 */
export default function FinanceMedpartAuditPage() {
  const { store } = useAppData();

  const [searchTerm, setSearchTerm] = useState("");
  const [packageFilter, setPackageFilter] = useState("all");
  const [proofError, setProofError] = useState<string | null>(null);
  const [proofLoadingId, setProofLoadingId] = useState<string | null>(null);
  const [proofModal, setProofModal] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);

  const [serverMedpart, setServerMedpart] = useState<{
    medpart_revenue_aggregate: number;
    medpart_approved_count: number;
    medpart_audit_packages: MedpartAuditPackageSummary[];
    medpart_audit_items: MedpartAuditItem[];
  } | null>(null);
  const [loadingServer, setLoadingServer] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{
          medpart_revenue_aggregate: number;
          medpart_approved_count?: number;
          medpart_audit_packages?: MedpartAuditPackageSummary[];
          medpart_audit_items?: MedpartAuditItem[];
        }>("/api/v1/finance/revenue-summary");
        if (active) {
          setServerMedpart({
            medpart_revenue_aggregate: res.medpart_revenue_aggregate || 0,
            medpart_approved_count: res.medpart_approved_count || 0,
            medpart_audit_packages: res.medpart_audit_packages || [],
            medpart_audit_items: res.medpart_audit_items || [],
          });
        }
      } catch {
        // Fallback to store submissions below
      } finally {
        if (active) setLoadingServer(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [store.medpart_submissions.length]);

  useEffect(() => {
    if (!proofModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProofModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [proofModal]);

  const fallbackApprovedItems = useMemo<MedpartAuditItem[]>(() => {
    return (store.medpart_submissions || [])
      .filter((m) => m.package_type === "Berbayar" && m.payment_status === "approved")
      .map((m) => ({
        id: m.id,
        tracking_code: m.tracking_code,
        applicant_name: m.applicant_name || "-",
        event_name: m.event_name,
        organization: m.organization,
        package_name: m.package_name,
        amount: Number(m.amount || 0),
        requested_publish_date: m.requested_publish_date,
        payment_proof_key: m.payment_proof_url ?? null,
        payment_status: m.payment_status ?? "approved",
        document_status: m.document_status ?? "pending",
        status: m.status,
        created_at: m.created_at,
      }));
  }, [store.medpart_submissions]);

  const allItems = useMemo<MedpartAuditItem[]>(() => {
    if (serverMedpart?.medpart_audit_items) {
      return serverMedpart.medpart_audit_items;
    }
    return fallbackApprovedItems;
  }, [serverMedpart?.medpart_audit_items, fallbackApprovedItems]);

  const packageOptions = useMemo(() => {
    const names = new Set<string>();
    for (const item of allItems) {
      if (item.package_name) names.add(item.package_name);
    }
    return Array.from(names);
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allItems.filter((item) => {
      if (packageFilter !== "all" && item.package_name !== packageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.tracking_code.toLowerCase().includes(q) ||
        item.applicant_name.toLowerCase().includes(q) ||
        item.organization.toLowerCase().includes(q) ||
        item.event_name.toLowerCase().includes(q) ||
        item.package_name.toLowerCase().includes(q)
      );
    });
  }, [allItems, packageFilter, searchTerm]);

  const packageBreakdown = useMemo<MedpartAuditPackageSummary[]>(() => {
    if (serverMedpart?.medpart_audit_packages && packageFilter === "all" && !searchTerm.trim()) {
      return serverMedpart.medpart_audit_packages;
    }
    const pkgMap = new Map<string, MedpartAuditPackageSummary>();
    for (const item of filteredItems) {
      const curr = pkgMap.get(item.package_name) ?? {
        package_id: null,
        package_name: item.package_name,
        unit_price: item.amount,
        approved_count: 0,
        subtotal_revenue: 0,
      };
      curr.approved_count += 1;
      curr.subtotal_revenue += item.amount;
      pkgMap.set(item.package_name, curr);
    }
    return Array.from(pkgMap.values()).sort((a, b) => b.subtotal_revenue - a.subtotal_revenue);
  }, [filteredItems, packageFilter, searchTerm, serverMedpart?.medpart_audit_packages]);

  const totalApprovedRevenue =
    serverMedpart?.medpart_revenue_aggregate ??
    allItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const filteredTotalRevenue = filteredItems.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0,
  );

  const handleViewProof = async (item: MedpartAuditItem) => {
    const rawKey = item.payment_proof_key?.trim();
    if (!rawKey) {
      setProofError(`Bukti pembayaran untuk ${item.tracking_code} tidak tersedia.`);
      return;
    }
    setProofError(null);
    if (rawKey.startsWith("http://") || rawKey.startsWith("https://")) {
      setProofModal({
        title: `Bukti Bayar ${item.tracking_code}`,
        subtitle: `${item.applicant_name} (${item.organization}) • Rp ${item.amount.toLocaleString("id-ID")}`,
        url: rawKey,
      });
      return;
    }
    setProofLoadingId(item.id);
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(rawKey)}`,
      );
      setProofModal({
        title: `Bukti Bayar ${item.tracking_code}`,
        subtitle: `${item.applicant_name} (${item.organization}) • Rp ${item.amount.toLocaleString("id-ID")}`,
        url: res.downloadUrl,
      });
    } catch (err) {
      setProofError(
        err instanceof Error ? err.message : "Gagal memuat preview bukti pembayaran.",
      );
    } finally {
      setProofLoadingId(null);
    }
  };

  const handleExportMedpartCsv = () => {
    const headers = [
      "ID Pengajuan",
      "Tanggal Pengajuan",
      "Nama Pengaju",
      "Instansi / Organisasi",
      "Nama Event",
      "Jadwal Event",
      "Paket Berbayar",
      "Status Pembayaran",
      "Nominal (Rp)",
    ];
    const rows = filteredItems.map((m) =>
      [
        m.tracking_code,
        m.created_at,
        m.applicant_name,
        m.organization,
        m.event_name,
        m.requested_publish_date,
        m.package_name,
        "ACC Pembayaran",
        m.amount,
      ]
        .map(csvCell)
        .join(","),
    );
    rows.push(
      [
        "TOTAL",
        "-",
        "-",
        "-",
        `${filteredItems.length} Transaksi ACC`,
        "-",
        "-",
        "Tidak Masuk Kas Kabinet",
        filteredTotalRevenue,
      ]
        .map(csvCell)
        .join(","),
    );
    const csv = `\uFEFF${[headers.map(csvCell).join(","), ...rows].join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Audit-Media-Partner-Berbayar-Bendum.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/organization/finance"
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Buku Kas Kabinet</span>
          </Link>
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            Audit Media Partner Berbayar
          </h1>
          <p className="text-xs sm:text-sm text-[#5E524E] max-w-2xl leading-relaxed">
            Daftar seluruh transaksi Media Partner berbayar yang pembayarannya sudah di-ACC, lengkap dengan tanggal pengajuan dan bukti transfer.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportMedpartCsv}
          disabled={filteredItems.length === 0}
          className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 disabled:opacity-50 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-brand-burgundy" />
          <span>Export Audit Medpart CSV</span>
        </button>
      </div>

      {/* Explicit Policy Banner: Non-Cabinet Cash */}
      <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E8B577]/50 text-xs text-wine-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-[#7A4B18] shrink-0 mt-0.5" />
        <span>
          <strong>Dana Terpisah dari Kas Kabinet:</strong> Total pemasukan di halaman ini hanya menampilkan catatan transparansi transaksi Media Partner berbayar yang sudah di-ACC pembayarannya dan <strong>tidak otomatis masuk ke Saldo Kas Kabinet</strong>.
        </span>
      </div>

      {proofError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            <span>{proofError}</span>
          </div>
          <button
            type="button"
            onClick={() => setProofError(null)}
            className="text-xs font-semibold text-rose-800 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 3 Top Medpart KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
        <div className="col-span-2 md:col-span-1 p-3.5 sm:p-4 rounded-xl bg-[#26090E] text-white border border-[#E8B577]/40 space-y-1">
          <div className="flex items-center justify-between text-[#E8B577]">
            <span className="text-[11px] font-semibold">Total Pemasukan Medpart (ACC)</span>
            <Megaphone className="w-4 h-4 shrink-0" />
          </div>
          <strong className="font-serif text-lg sm:text-2xl font-bold tabular-nums block">
            Rp {totalApprovedRevenue.toLocaleString("id-ID")}
          </strong>
          <span className="text-[11px] text-white/80 block">
            Rekap audit terpisah • Tidak masuk Kas Kabinet
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold truncate">Transaksi ACC</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <strong className="font-serif text-base sm:text-xl font-bold text-wine-950 tabular-nums block">
            {allItems.length.toLocaleString("id-ID")} Transaksi
          </strong>
          <span className="text-xs text-[#5E524E] block">
            Sudah diverifikasi tim pengelola Media Partner
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#E9E1DC] space-y-1.5">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-xs font-semibold">Varian Paket Berbayar</span>
            <Package className="w-4 h-4 text-[#7A4B18]" />
          </div>
          <strong className="font-serif text-2xl font-bold text-wine-950 tabular-nums block">
            {packageOptions.length} Paket
          </strong>
          <span className="text-xs text-[#5E524E] block">
            Dengan minimal 1 transaksi ACC pembayaran
          </span>
        </div>
      </div>

      {/* Breakdown per Paket Berbayar */}
      <section className="rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden">
        <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC]">
          <h2 className="font-serif text-base font-bold text-wine-950">
            Rekap per Paket Berbayar
          </h2>
          <p className="text-xs text-[#5E524E]">
            Subtotal transaksi yang pembayarannya sudah di-ACC berdasarkan paket Media Partner.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[580px]">
            <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[11px] font-mono uppercase tracking-wider text-[#5E524E]">
              <tr>
                <th className="py-3 px-5">Nama Paket Berbayar</th>
                <th className="py-3 px-4 text-right">Harga Paket</th>
                <th className="py-3 px-4 text-right">Transaksi ACC</th>
                <th className="py-3 px-5 text-right">Subtotal Pemasukan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
              {packageBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#5E524E]">
                    Belum ada transaksi paket berbayar yang di-ACC pembayarannya.
                  </td>
                </tr>
              ) : (
                packageBreakdown.map((pkg, idx) => (
                  <tr key={`${pkg.package_name}-${idx}`} className="hover:bg-[#FCF8F6]/70">
                    <td className="py-3.5 px-5 font-serif font-bold text-sm text-wine-950">
                      {pkg.package_name}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-wine-950">
                      Rp {pkg.unit_price.toLocaleString("id-ID")}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-wine-950">
                      {pkg.approved_count} transaksi
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-emerald-800">
                      Rp {pkg.subtotal_revenue.toLocaleString("id-ID")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filter + Full Transactions Table */}
      <section className="rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden">
        <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-base font-bold text-wine-950">
              Keseluruhan Transaksi Medpart Berbayar (ACC)
            </h2>
            <p className="text-xs text-[#5E524E]">
              Menampilkan tanggal pengajuan, pengaju, event, bukti bayar ACC, dan nominal.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5E524E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari ID, pengaju, instansi, event..."
                className="w-full sm:w-64 pl-8 pr-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30"
              />
            </div>
            <select
              value={packageFilter}
              onChange={(e) => setPackageFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
            >
              <option value="all">Semua Paket ({allItems.length})</option>
              {packageOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[11px] font-mono uppercase tracking-wider text-[#5E524E]">
              <tr>
                <th className="py-3 px-4">Tgl Pengajuan</th>
                <th className="py-3 px-4">Pengaju &amp; Instansi</th>
                <th className="py-3 px-4">Event &amp; Jadwal</th>
                <th className="py-3 px-4">Paket</th>
                <th className="py-3 px-4 text-center">Bukti Bayar (ACC)</th>
                <th className="py-3 px-5 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
              {loadingServer && filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#5E524E]">
                    Memuat transaksi Media Partner berbayar...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#5E524E]">
                    Belum ada transaksi Media Partner berbayar dengan pembayaran ACC.
                  </td>
                </tr>
              ) : (
                filteredItems.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FCF8F6]/70">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <strong className="text-wine-950 block font-mono">
                        {formatDateTimeId(m.created_at)}
                      </strong>
                      <span className="text-[11px] text-[#5E524E] font-mono">
                        {formatTimeId(m.created_at) ? `${formatTimeId(m.created_at)} • ` : ""}
                        {m.tracking_code}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <strong className="text-wine-950 block">{m.applicant_name || "-"}</strong>
                      <span className="text-[11px] text-[#5E524E] block">{m.organization}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <strong className="text-wine-950 block">{m.event_name}</strong>
                      <span className="text-[11px] text-[#5E524E] font-mono">
                        Jadwal Event: {m.requested_publish_date}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 font-semibold text-[11px]">
                        {m.package_name}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {m.payment_proof_key ? (
                        <button
                          type="button"
                          onClick={() => void handleViewProof(m)}
                          disabled={proofLoadingId === m.id}
                          className="min-h-[32px] px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-900 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{proofLoadingId === m.id ? "Memuat..." : "Lihat Bukti"}</span>
                        </button>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                          ACC (Tanpa Lampiran)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-emerald-800 whitespace-nowrap">
                      Rp {m.amount.toLocaleString("id-ID")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="bg-[#26090E] text-white">
              <tr>
                <td colSpan={4} className="py-4 px-5 text-xs sm:text-sm font-serif font-bold text-[#E8B577]">
                  TOTAL PEMASUKAN MEDIA PARTNER BERBAYAR (NON-KAS KABINET)
                </td>
                <td className="py-4 px-4 text-center font-mono text-xs font-semibold tabular-nums">
                  {filteredItems.length} Transaksi ACC
                </td>
                <td className="py-4 px-5 text-right font-mono text-base font-bold text-[#E8B577] tabular-nums whitespace-nowrap">
                  Rp {filteredTotalRevenue.toLocaleString("id-ID")}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Proof Image Preview Modal */}
      {proofModal && (
        <ModalPortal isOpen={Boolean(proofModal)} onClose={() => setProofModal(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="medpart-proof-title"
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setProofModal(null)}
          >
            <div
              className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-start justify-between gap-3">
              <div>
                <h3 id="medpart-proof-title" className="font-serif text-base font-bold text-wine-950">
                  {proofModal.title}
                </h3>
                <p className="text-xs text-[#5E524E]">{proofModal.subtitle}</p>
              </div>
              <button
                type="button"
                aria-label="Tutup preview bukti pembayaran"
                onClick={() => setProofModal(null)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#FCF8F6] flex items-center justify-center max-h-[70vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofModal.url}
                alt={proofModal.title}
                className="max-h-[60vh] w-auto rounded-xl border border-[#E9E1DC] object-contain"
              />
            </div>
            <div className="px-5 py-3 bg-white border-t border-[#E9E1DC] flex items-center justify-between text-xs">
              <a
                href={proofModal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Gambar Penuh</span>
              </a>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="px-4 py-1.5 rounded-full bg-brand-burgundy text-white font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
