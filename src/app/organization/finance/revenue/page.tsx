"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import type {
  AuditUnitType,
  EventAuditGroup,
  EventAuditLevelTotals,
} from "@/app/api/v1/finance/revenue-summary/route";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Layers,
  Search,
  Ticket,
  TrendingUp,
} from "lucide-react";

const UNIT_BADGE_MAP: Record<AuditUnitType, { label: string; cls: string }> = {
  proker: {
    label: "PROKER",
    cls: "bg-brand-burgundy/10 text-brand-burgundy border-brand-burgundy/25",
  },
  kompartemen: {
    label: "KOMPARTEMEN",
    cls: "bg-[#E8B577]/20 text-[#6F4112] border-[#E8B577]/60",
  },
  bidang: {
    label: "BIDANG",
    cls: "bg-emerald-50 text-emerald-900 border-emerald-200",
  },
  kabinet: {
    label: "KABINET",
    cls: "bg-stone-100 text-stone-800 border-stone-200",
  },
};

const LEVEL_FILTER_TABS: Array<{ id: "all" | AuditUnitType; label: string }> = [
  { id: "all", label: "Semua Unit" },
  { id: "proker", label: "Program Kerja" },
  { id: "kompartemen", label: "Kompartemen" },
  { id: "bidang", label: "Bidang" },
  { id: "kabinet", label: "Kabinet / Umum" },
];

function csvCell(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

/**
 * Audit Event Bendum (Halaman Khusus Event).
 * Menampilkan rekap pendapatan tiket event per Proker, Kompartemen, dan Bidang
 * menggunakan model kartu accordion ringkas tanpa mencampur Media Partner maupun PII pembeli.
 */
export default function FinanceEventAuditPage() {
  const router = useRouter();
  const { store } = useAppData();

  const [unitFilter, setUnitFilter] = useState<"all" | AuditUnitType>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [hasUserToggled, setHasUserToggled] = useState(false);

  const [serverRevenue, setServerRevenue] = useState<{
    ticket_revenue_aggregate: number;
    ticket_sold_aggregate: number;
    event_audit_groups: EventAuditGroup[];
    event_audit_level_totals?: EventAuditLevelTotals;
    grand_total_sold: number;
    grand_total_revenue: number;
  } | null>(null);
  const [loadingServer, setLoadingServer] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (requested === "medpart") {
      router.replace("/organization/finance/medpart");
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{
          ticket_revenue_aggregate: number;
          ticket_sold_aggregate?: number;
          event_audit_groups?: EventAuditGroup[];
          event_audit_level_totals?: EventAuditLevelTotals;
          grand_total_sold?: number;
          grand_total_revenue?: number;
        }>("/api/v1/finance/revenue-summary");
        if (active) {
          setServerRevenue({
            ticket_revenue_aggregate: res.ticket_revenue_aggregate || 0,
            ticket_sold_aggregate: res.ticket_sold_aggregate || 0,
            event_audit_groups: res.event_audit_groups || [],
            event_audit_level_totals: res.event_audit_level_totals,
            grand_total_sold: res.grand_total_sold || 0,
            grand_total_revenue: res.grand_total_revenue || 0,
          });
        }
      } catch {
        // Fallback keeps empty-safe state
      } finally {
        if (active) setLoadingServer(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [store.events.length, store.ticket_types.length]);

  const rawGroups = useMemo(
    () => serverRevenue?.event_audit_groups ?? [],
    [serverRevenue?.event_audit_groups],
  );

  const levelTotals = useMemo<EventAuditLevelTotals>(() => {
    if (serverRevenue?.event_audit_level_totals) {
      return serverRevenue.event_audit_level_totals;
    }
    const totals: EventAuditLevelTotals = {
      proker: { units: 0, events: 0, sold: 0, revenue: 0 },
      kompartemen: { units: 0, events: 0, sold: 0, revenue: 0 },
      bidang: { units: 0, events: 0, sold: 0, revenue: 0 },
      kabinet: { units: 0, events: 0, sold: 0, revenue: 0 },
    };
    for (const grp of rawGroups) {
      const b = totals[grp.unit_type];
      b.units += 1;
      b.events += grp.events.length;
      b.sold += grp.subtotal_sold;
      b.revenue += grp.subtotal_revenue;
    }
    return totals;
  }, [rawGroups, serverRevenue?.event_audit_level_totals]);

  const auditGroups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rawGroups
      .filter((g) => unitFilter === "all" || g.unit_type === unitFilter)
      .map((g) => {
        if (!q) return g;
        const unitMatched =
          g.unit_name.toLowerCase().includes(q) ||
          (g.parent_label || "").toLowerCase().includes(q);
        const matchingEvents = unitMatched
          ? g.events
          : g.events.filter(
              (ev) =>
                ev.event_title.toLowerCase().includes(q) ||
                ev.ticket_name.toLowerCase().includes(q),
            );
        if (matchingEvents.length === 0) return null;
        return {
          ...g,
          events: matchingEvents,
          subtotal_sold: matchingEvents.reduce((s, e) => s + e.sold_count, 0),
          subtotal_revenue: matchingEvents.reduce((s, e) => s + e.total_revenue, 0),
        };
      })
      .filter((g): g is EventAuditGroup => Boolean(g));
  }, [rawGroups, unitFilter, searchTerm]);

  // Expand up to first 5 groups by default so page stays scannable even with dozens of Proker
  useEffect(() => {
    if (hasUserToggled || auditGroups.length === 0) return;
    const initial: Record<string, boolean> = {};
    const autoExpandCount = auditGroups.length <= 5 ? auditGroups.length : 3;
    auditGroups.slice(0, autoExpandCount).forEach((g) => {
      initial[g.unit_key] = true;
    });
    setExpandedKeys(initial);
  }, [auditGroups, hasUserToggled]);

  const toggleGroup = (key: string) => {
    setHasUserToggled(true);
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllExpanded = (expanded: boolean) => {
    setHasUserToggled(true);
    const next: Record<string, boolean> = {};
    for (const g of auditGroups) {
      next[g.unit_key] = expanded;
    }
    setExpandedKeys(next);
  };

  const filteredGrandSold = auditGroups.reduce((sum, g) => sum + g.subtotal_sold, 0);
  const filteredGrandRevenue = auditGroups.reduce(
    (sum, g) => sum + g.subtotal_revenue,
    0,
  );
  const filteredEventsCount = auditGroups.reduce(
    (sum, g) => sum + g.events.length,
    0,
  );
  const totalOnlineSold = auditGroups.reduce(
    (sum, g) => sum + g.events.reduce((es, ev) => es + ev.online_sold, 0),
    0,
  );
  const totalWalkinSold = auditGroups.reduce(
    (sum, g) => sum + g.events.reduce((es, ev) => es + ev.walkin_sold, 0),
    0,
  );

  const handleExportAuditCsv = () => {
    const headers = [
      "Tipe Unit",
      "Nama Unit / Proker",
      "Induk Unit",
      "Nama Event",
      "Jenis Tiket",
      "Harga Satuan (Rp)",
      "Tiket Terjual",
      "Terjual Online",
      "Terjual Walk-In",
      "Total Pendapatan (Rp)",
    ];
    const rows: string[] = [];
    for (const grp of auditGroups) {
      for (const ev of grp.events) {
        rows.push(
          [
            grp.unit_type.toUpperCase(),
            grp.unit_name,
            grp.parent_label || "-",
            ev.event_title,
            ev.ticket_name,
            ev.ticket_price,
            ev.sold_count,
            ev.online_sold,
            ev.walkin_sold,
            ev.total_revenue,
          ]
            .map(csvCell)
            .join(","),
        );
      }
      rows.push(
        [
          grp.unit_type.toUpperCase(),
          `SUBTOTAL ${grp.unit_name}`,
          grp.parent_label || "-",
          `${grp.events.length} Event`,
          "-",
          "-",
          grp.subtotal_sold,
          "-",
          "-",
          grp.subtotal_revenue,
        ]
          .map(csvCell)
          .join(","),
      );
    }
    rows.push(
      [
        "TOTAL",
        "GABUNGAN SEMUA EVENT",
        "-",
        `${filteredEventsCount} Event`,
        "-",
        "-",
        filteredGrandSold,
        totalOnlineSold,
        totalWalkinSold,
        filteredGrandRevenue,
      ]
        .map(csvCell)
        .join(","),
    );
    const csv = `\uFEFF${[headers.map(csvCell).join(","), ...rows].join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Audit-Tiket-Event-Bendum.csv";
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
            Audit Tiket Event
          </h1>
          <p className="text-xs sm:text-sm text-[#5E524E] max-w-2xl leading-relaxed">
            Ringkasan total uang penjualan tiket per Proker, Kompartemen, dan Bidang tanpa menampilkan data pribadi (PII) pembeli.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAuditCsv}
          disabled={auditGroups.length === 0}
          className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 disabled:opacity-50 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-brand-burgundy" />
          <span>Export Audit Event CSV</span>
        </button>
      </div>

      {/* Policy Info */}
      <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E8B577]/50 text-xs text-wine-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-[#7A4B18] shrink-0 mt-0.5" />
        <span>
          Pendapatan tiket event merupakan kas unit/proker penyelenggara kecuali jika sudah disetor ke Bendum melalui{" "}
          <Link href="/organization/finance" className="font-semibold text-brand-burgundy underline">
            Buku Kas Kabinet
          </Link>
          . Pemasukan Media Partner dipantau terpisah di{" "}
          <Link href="/organization/finance/medpart" className="font-semibold text-brand-burgundy underline">
            Audit Medpart
          </Link>
          .
        </span>
      </div>

      {/* 3 Pure-Event KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
        <div className="col-span-2 md:col-span-1 p-3.5 sm:p-4 rounded-xl bg-[#26090E] text-white border border-[#E8B577]/40 space-y-1">
          <div className="flex items-center justify-between text-[#E8B577]">
            <span className="text-[11px] font-semibold">Total Pendapatan Event</span>
            <TrendingUp className="w-4 h-4 shrink-0" />
          </div>
          <strong className="font-serif text-lg sm:text-2xl font-bold tabular-nums block">
            Rp {(serverRevenue?.grand_total_revenue ?? filteredGrandRevenue).toLocaleString("id-ID")}
          </strong>
          <span className="text-[11px] text-white/80 block">
            Akumulasi {rawGroups.reduce((s, g) => s + g.events.length, 0)} event di {rawGroups.length} unit
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold truncate">Total Tiket Terjual</span>
            <Ticket className="w-4 h-4 text-brand-burgundy shrink-0" />
          </div>
          <strong className="font-serif text-base sm:text-xl font-bold text-wine-950 tabular-nums block">
            {(serverRevenue?.grand_total_sold ?? filteredGrandSold).toLocaleString("id-ID")} Tiket
          </strong>
          <span className="text-[11px] text-[#5E524E] tabular-nums block">
            Online {totalOnlineSold.toLocaleString("id-ID")} • OTS {totalWalkinSold.toLocaleString("id-ID")}
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1.5">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold truncate">Per Kelompok Unit</span>
            <Layers className="w-4 h-4 text-[#7A4B18] shrink-0" />
          </div>
          <div className="space-y-0.5 text-[11px] tabular-nums">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#5E524E] truncate">Proker ({levelTotals.proker.units})</span>
              <strong className="font-mono text-wine-950 shrink-0">
                Rp {levelTotals.proker.revenue.toLocaleString("id-ID")}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#5E524E] truncate">Komp. ({levelTotals.kompartemen.units})</span>
              <strong className="font-mono text-wine-950 shrink-0">
                Rp {levelTotals.kompartemen.revenue.toLocaleString("id-ID")}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#5E524E] truncate">Bidang ({levelTotals.bidang.units})</span>
              <strong className="font-mono text-wine-950 shrink-0">
                Rp {levelTotals.bidang.revenue.toLocaleString("id-ID")}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar + Quick Level Tabs */}
      <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {LEVEL_FILTER_TABS.map((tab) => {
              const count =
                tab.id === "all" ? rawGroups.length : levelTotals[tab.id].units;
              const isActive = unitFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setUnitFilter(tab.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-brand-burgundy text-white"
                      : "bg-[#FCF8F6] text-wine-950 hover:bg-[#F5EBE5]"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          {auditGroups.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setAllExpanded(true)}
                className="px-3 py-1.5 rounded-full bg-[#FCF8F6] hover:bg-[#F5EBE5] text-wine-950 font-semibold cursor-pointer"
              >
                Buka Semua
              </button>
              <button
                type="button"
                onClick={() => setAllExpanded(false)}
                className="px-3 py-1.5 rounded-full bg-[#FCF8F6] hover:bg-[#F5EBE5] text-[#5E524E] font-semibold cursor-pointer"
              >
                Tutup Semua
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#5E524E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama Proker, Kompartemen, Bidang, nama Event, atau jenis tiket..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30"
          />
        </div>
      </div>

      {/* Unit Accordion List */}
      {loadingServer && rawGroups.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-[#E9E1DC] text-center text-xs text-[#5E524E]">
          Memuat rekap pendapatan event per unit...
        </div>
      ) : auditGroups.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-[#E9E1DC] text-center text-xs text-[#5E524E]">
          Belum ada data event yang sesuai dengan filter saat ini.
        </div>
      ) : (
        <div className="space-y-3">
          {auditGroups.map((group) => {
            const badge = UNIT_BADGE_MAP[group.unit_type];
            const isExpanded = Boolean(expandedKeys[group.unit_key]);
            return (
              <section
                key={group.unit_key}
                className="rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleGroup(group.unit_key)}
                  className="w-full px-5 py-4 bg-[#FAF4F0] hover:bg-[#F6EDE7] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span className="mt-0.5 sm:mt-0 text-[#5E524E] shrink-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-brand-burgundy" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <h2 className="font-serif text-base font-bold text-wine-950 truncate">
                          {group.unit_name}
                        </h2>
                        {group.parent_label && (
                          <span className="text-xs text-[#5E524E]">
                            ({group.parent_label})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5E524E] tabular-nums">
                        {group.events.length} Event • {group.subtotal_sold.toLocaleString("id-ID")} tiket terjual
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pl-7 sm:pl-0 shrink-0">
                    <div className="sm:text-right">
                      <span className="text-[11px] text-[#5E524E] block">
                        Total Unit
                      </span>
                      <strong className="font-mono text-base font-bold text-brand-burgundy tabular-nums">
                        Rp {group.subtotal_revenue.toLocaleString("id-ID")}
                      </strong>
                    </div>
                  </div>
                </button>

                {isExpanded && (
                  <div className="overflow-x-auto border-t border-[#E9E1DC]">
                    <table className="w-full text-left border-collapse min-w-[680px]">
                      <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[11px] font-mono uppercase tracking-wider text-[#5E524E]">
                        <tr>
                          <th className="py-3 px-5 font-semibold">Nama Event</th>
                          <th className="py-3 px-4 font-semibold">Jenis Tiket</th>
                          <th className="py-3 px-4 font-semibold text-right">Harga Satuan</th>
                          <th className="py-3 px-4 font-semibold text-right">Terjual</th>
                          <th className="py-3 px-5 font-semibold text-right">Total Pendapatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                        {group.events.map((ev) => (
                          <tr key={ev.event_id} className="hover:bg-[#FCF8F6]/70">
                            <td className="py-3 px-5 font-medium text-wine-950">
                              {ev.event_title}
                            </td>
                            <td className="py-3 px-4">
                              <span className="px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/20 text-brand-burgundy font-semibold text-[11px]">
                                {ev.ticket_name}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-wine-950">
                              {ev.category === "gratis" || ev.ticket_price === 0
                                ? "Gratis"
                                : `Rp ${ev.ticket_price.toLocaleString("id-ID")}`}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              <strong className="text-wine-950 block">
                                {ev.sold_count.toLocaleString("id-ID")} tiket
                              </strong>
                              {(ev.online_sold > 0 || ev.walkin_sold > 0) && (
                                <span className="text-[11px] text-[#5E524E]">
                                  Online {ev.online_sold} • OTS {ev.walkin_sold}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-5 text-right font-mono font-bold tabular-nums text-emerald-800">
                              Rp {ev.total_revenue.toLocaleString("id-ID")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}

          {/* Grand Total Footer Card */}
          <div className="p-5 rounded-2xl bg-[#26090E] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <strong className="font-serif text-base font-bold text-[#E8B577] block">
                TOTAL GABUNGAN EVENT ({auditGroups.length} Unit • {filteredEventsCount} Event)
              </strong>
              <span className="text-xs text-white/80 tabular-nums">
                Total {filteredGrandSold.toLocaleString("id-ID")} tiket terjual (Online {totalOnlineSold} • OTS {totalWalkinSold})
              </span>
            </div>
            <strong className="font-mono text-xl font-bold text-[#E8B577] tabular-nums">
              Rp {filteredGrandRevenue.toLocaleString("id-ID")}
            </strong>
          </div>
        </div>
      )}
    </div>
  );
}
