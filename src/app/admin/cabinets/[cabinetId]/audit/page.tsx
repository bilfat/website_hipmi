"use client";

import { use, useMemo, useState } from "react";
import { useMockStore } from "@/lib/mock/store";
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
  const { store } = useMockStore();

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
    const headers = [
      "ID Audit",
      "Waktu",
      "Aktor",
      "Tindakan",
      "Entitas",
      "ID Entitas",
      "Sebelum",
      "Sesudah",
    ];
    const escapeCell = (val?: string) => {
      const str = (val || "").replace(/"/g, '""');
      return `"${str}"`;
    };
    const rows = filteredLogs.map((log) =>
      [
        escapeCell(log.id),
        escapeCell(new Date(log.timestamp).toLocaleString("id-ID")),
        escapeCell(log.actor_name),
        escapeCell(log.action),
        escapeCell(log.resource_type),
        escapeCell(log.resource_id),
        escapeCell(log.before_state || "-"),
        escapeCell(log.after_state || "-"),
      ].join(",")
    );

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `log-audit-${cab?.id || "hipmi"}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Rekam Jejak Keamanan • {cab?.name}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Log Audit Sistem
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Catatan kronologis permanen untuk setiap perubahan struktur kabinet, verifikasi kader, koreksi NIM, distribusi 7 layanan, hak akses admin, serta transaksi organisasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <span className="px-3 py-2 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-[11px] font-semibold text-neutral-dark inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Permanen • Read-Only</span>
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV (Excel)</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama aktor, kode tindakan, entitas, atau isi perubahan..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs text-wine-950"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Filter className="w-3.5 h-3.5 text-neutral-light absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              className="w-full sm:w-auto pl-8 pr-4 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
            >
              <option value="all">Semua Entitas ({store.audit_events.length})</option>
              {resourceTypes.map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
              ))}
            </select>
          </div>
          <span className="px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-[11px] font-mono text-neutral-dark whitespace-nowrap">
            {filteredLogs.length} catatan
          </span>
        </div>
      </div>

      {/* Audit Table */}
      <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-hidden">
        {filteredLogs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-neutral-light font-mono uppercase text-[10px]">
                  <th className="py-3.5 px-4 whitespace-nowrap">Waktu Kejadian</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Aktor Pelaksana</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Tindakan</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Entitas</th>
                  <th className="py-3.5 px-4 min-w-[240px]">Ringkasan Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E1DC]/60">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FCF8F6]/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-[11px] text-neutral-dark whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-[#AF7D66]" />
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
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy font-mono text-[10px] font-bold">
                        <ShieldCheck className="w-3 h-3" />
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-wine-950">{log.resource_type}</span>
                      <span className="text-[10px] font-mono text-neutral-light block">
                        #{log.resource_id.slice(-10)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {log.before_state || log.after_state ? (
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          {log.before_state && (
                            <span className="px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-600">
                              {log.before_state}
                            </span>
                          )}
                          {log.before_state && log.after_state && (
                            <ArrowRight className="w-3 h-3 text-neutral-light shrink-0" />
                          )}
                          {log.after_state && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                              {log.after_state}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-neutral-light font-mono text-[10px]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center text-xs text-neutral-dark">
            Tidak ada catatan audit yang sesuai dengan filter atau pencarian Anda.
          </div>
        )}
      </div>
    </div>
  );
}
