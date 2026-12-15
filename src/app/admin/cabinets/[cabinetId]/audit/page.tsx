"use client";

import { use, useMemo, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import {
  Search,
  Download,
  Lock,
  ArrowRight,
  ShieldCheck,
  Clock,
  Filter,
} from "lucide-react";

export default function AdminAuditLogPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store } = useAppData();

  const cab = store.cabinets.find((c) => c.id === cabinetId) || store.cabinets[0];

  const [search, setSearch] = useState("");
  const [resourceFilter, setResourceFilter] = useState("all");

  const resourceTypes = useMemo(() => {
    const unique = new Set<string>();
    store.audit_events.forEach((a) => {
      if (a.resource_type) unique.add(a.resource_type);
    });
    return Array.from(unique).sort();
  }, [store.audit_events]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.audit_events.filter((a) => {
      if (resourceFilter !== "all" && a.resource_type !== resourceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.action.toLowerCase().includes(q) ||
        a.actor_name.toLowerCase().includes(q) ||
        a.resource_type.toLowerCase().includes(q) ||
        a.resource_id.toLowerCase().includes(q) ||
        (a.before_state || "").toLowerCase().includes(q) ||
        (a.after_state || "").toLowerCase().includes(q)
      );
    });
  }, [store.audit_events, search, resourceFilter]);

  const handleExportCsv = () => {
    const params = new URLSearchParams({ format: "csv" });
    if (resourceFilter !== "all") params.set("resource_type", resourceFilter);
    if (search.trim()) params.set("q", search.trim());
    window.location.href = `/api/v1/admin/audit?${params.toString()}`;
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
            Rekam Jejak Keamanan • {cab?.name}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Log Audit Sistem
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Catatan kronologis permanen untuk setiap perubahan struktur kabinet, verifikasi kader, koreksi NIM, distribusi 7 layanan, hak akses admin, serta transaksi organisasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <span className="min-h-[42px] px-3.5 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] text-[11px] font-semibold text-neutral-dark inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Permanen • Read-Only</span>
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[42px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-initial transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV (Excel)</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 rounded-2xl bg-white border border-[#E2D7D0] shadow-[0_4px_16px_rgba(61,15,22,0.04)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B6260] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama aktor, kode tindakan, entitas, atau isi perubahan..."
            className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs text-wine-950"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Filter className="w-3.5 h-3.5 text-[#6B6260] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[42px] pl-8 pr-4 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-xs text-wine-950 font-medium"
            >
              <option value="all">Semua Entitas ({store.audit_events.length})</option>
              {resourceTypes.map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
              ))}
            </select>
          </div>
          <span className="min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-[11px] font-mono font-semibold text-wine-950 whitespace-nowrap inline-flex items-center">
            {filteredLogs.length} catatan
          </span>
        </div>
      </div>

      {/* Audit Log List (Mobile Cards + Desktop Table) */}
      <div className="rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] overflow-hidden">
        {filteredLogs.length > 0 ? (
          <>
            {/* Mobile Timeline Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E7DDD5] text-xs">
              {filteredLogs.map((log) => (
                <div key={log.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy font-mono text-[10px] font-bold max-w-full break-all">
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span className="break-all">{log.action}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[#6B6260] inline-flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3 text-[#8C563E]" />
                      {new Date(log.timestamp).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-wine-950">{log.actor_name}</span>
                    <span className="font-mono text-[#5C5350]">
                      {log.resource_type} #{log.resource_id.slice(-8)}
                    </span>
                  </div>

                  {(log.before_state || log.after_state) && (
                    <div className="p-2.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] flex flex-wrap items-center gap-1.5 font-mono text-[11px] min-w-0">
                      {log.before_state && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2D7D0] text-neutral-dark max-w-full break-words [overflow-wrap:anywhere]">
                          {log.before_state}
                        </span>
                      )}
                      {log.before_state && log.after_state && (
                        <ArrowRight className="w-3 h-3 text-[#6B6260] shrink-0" />
                      )}
                      {log.after_state && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold max-w-full break-words [overflow-wrap:anywhere]">
                          {log.after_state}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-[#FAF6F3] border-b border-[#E2D7D0] text-[#5C5350] font-mono uppercase text-[10px] font-bold">
                    <th className="py-3.5 px-4 whitespace-nowrap">Waktu Kejadian</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Aktor Pelaksana</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Tindakan</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Entitas</th>
                    <th className="py-3.5 px-4 min-w-[240px]">Ringkasan Perubahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7DDD5]">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF6F3]/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-[11px] text-neutral-dark whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3 h-3 text-[#8C563E]" />
                          {new Date(log.timestamp).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-wine-950 whitespace-nowrap">
                        {log.actor_name}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy font-mono text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-wine-950">{log.resource_type}</span>
                        <span className="text-[10px] font-mono text-[#6B6260] block">
                          #{log.resource_id.slice(-10)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {log.before_state || log.after_state ? (
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                            {log.before_state && (
                              <span className="px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 text-stone-700">
                                {log.before_state}
                              </span>
                            )}
                            {log.before_state && log.after_state && (
                              <ArrowRight className="w-3 h-3 text-[#6B6260] shrink-0" />
                            )}
                            {log.after_state && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                                {log.after_state}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#6B6260] font-mono text-[10px]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="p-12 text-center text-xs text-neutral-dark">
            Tidak ada catatan audit yang sesuai dengan filter atau pencarian Anda.
          </div>
        )}
      </div>
    </div>
  );
}
