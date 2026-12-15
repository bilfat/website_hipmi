"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import {
  Building2,
  ChevronLeft,
  FolderKanban,
  Layers,
  Search,
  Wallet,
} from "lucide-react";

function formatRp(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

export default function MonitorUnitFinancesPage() {
  const { store, permissions } = useAppData();
  const [unitTab, setUnitTab] = useState<"projects" | "compartments" | "fields">("projects");
  const [searchTerm, setSearchTerm] = useState("");

  const unitTransactions = useMemo(
    () =>
      (store.finance_transactions || []).filter(
        (t) => (t.wallet_scope ?? "cabinet") === "unit" && t.status !== "rejected",
      ),
    [store.finance_transactions],
  );

  const summarize = (predicate: (tx: (typeof unitTransactions)[number]) => boolean) => {
    const rows = unitTransactions.filter(predicate);
    const income = rows.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0);
    const expense = rows.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0);
    return { count: rows.length, income, expense, balance: income - expense };
  };

  const totalUnitBalance = useMemo(() => {
    const inc = unitTransactions
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const exp = unitTransactions
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);
    return inc - exp;
  }, [unitTransactions]);

  const q = searchTerm.trim().toLowerCase();

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/organization/finance"
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Buku Kas Kabinet</span>
          </Link>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold block">
            {permissions?.isTopManagement
              ? "Pemantauan Pimpinan Kabinet (Read-Only)"
              : permissions?.isSekum
                ? "Pemantauan Sekretaris Umum (Read-Only)"
                : "Pemantauan Bendahara Umum (Read-Only)"}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Pantau Keuangan Proker, Kompartemen &amp; Bidang
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Lihat rincian kegiatan, pemasukan, pengeluaran, serta bukti transaksi pada masing-masing dompet mandiri unit &amp; program kerja.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#26090E] text-white border border-[#E8B577]/40 shadow-sm shrink-0">
          <span className="text-[10px] font-mono uppercase text-[#E8B577] flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> Total Saldo Seluruh Unit
          </span>
          <strong className="font-serif text-xl font-bold block mt-0.5">
            {formatRp(totalUnitBalance)}
          </strong>
        </div>
      </div>

      {/* Filter & Tabs */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="inline-flex p-1.5 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs gap-1.5">
          {[
            { id: "projects", label: `Program Kerja (${store.projects.length})`, icon: FolderKanban },
            { id: "compartments", label: `Kompartemen (${store.compartments.length})`, icon: Layers },
            { id: "fields", label: `Bidang (${store.fields.length})`, icon: Building2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = unitTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setUnitTab(tab.id as typeof unitTab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                  active
                    ? "bg-brand-burgundy text-white shadow-sm"
                    : "text-neutral-dark hover:text-wine-950 hover:bg-[#FCF8F6]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama proker atau unit..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
          />
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {unitTab === "projects" &&
          store.projects
            .filter((p) => !q || p.name.toLowerCase().includes(q))
            .map((proj) => {
              const comp = store.compartments.find((c) => c.id === proj.compartment_id);
              const stats = summarize((t) => t.project_id === proj.id);
              return (
                <Link
                  key={proj.id}
                  href={`/organization/finance/units/${proj.id}`}
                  className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 space-y-2.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy font-bold uppercase">
                      Proker
                    </span>
                    <span className="text-neutral-dark">{stats.count} catatan</span>
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-bold text-wine-950 line-clamp-1">
                      {proj.name}
                    </h3>
                    <span className="text-[11px] text-neutral-dark block">
                      {comp?.name || "Program Kerja"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EFE7E2] text-[11px]">
                    <div>
                      <span className="text-neutral-light block">Masuk</span>
                      <strong className="font-mono text-emerald-700">{formatRp(stats.income)}</strong>
                    </div>
                    <div>
                      <span className="text-neutral-light block">Keluar</span>
                      <strong className="font-mono text-rose-700">{formatRp(stats.expense)}</strong>
                    </div>
                    <div>
                      <span className="text-neutral-light block">Saldo</span>
                      <strong className="font-mono text-wine-950">{formatRp(stats.balance)}</strong>
                    </div>
                  </div>
                </Link>
              );
            })}

        {unitTab === "compartments" &&
          store.compartments
            .filter((c) => !q || c.name.toLowerCase().includes(q))
            .map((comp) => {
              const field = store.fields.find((f) => f.id === comp.field_id);
              const stats = summarize(
                (t) =>
                  !t.project_id && (t.compartment_id === comp.id || t.unit_id === comp.id),
              );
              return (
                <Link
                  key={comp.id}
                  href={`/organization/finance/units/${comp.id}`}
                  className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 space-y-2.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded-full bg-gold-100 text-gold-900 font-bold uppercase">
                      Kompartemen
                    </span>
                    <span className="text-neutral-dark">{stats.count} catatan</span>
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-bold text-wine-950 line-clamp-1">
                      {comp.name}
                    </h3>
                    <span className="text-[11px] text-neutral-dark block">
                      {field?.name || "Kabinet"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EFE7E2] text-[11px]">
                    <div>
                      <span className="text-neutral-light block">Masuk</span>
                      <strong className="font-mono text-emerald-700">{formatRp(stats.income)}</strong>
                    </div>
                    <div>
                      <span className="text-neutral-light block">Keluar</span>
                      <strong className="font-mono text-rose-700">{formatRp(stats.expense)}</strong>
                    </div>
                    <div>
                      <span className="text-neutral-light block">Saldo</span>
                      <strong className="font-mono text-wine-950">{formatRp(stats.balance)}</strong>
                    </div>
                  </div>
                </Link>
              );
            })}

        {unitTab === "fields" &&
          store.fields
            .filter((f) => !q || f.name.toLowerCase().includes(q))
            .map((field) => {
              const stats = summarize(
                (t) =>
                  !t.project_id &&
                  !t.compartment_id &&
                  (t.field_id === field.id || t.unit_id === field.id),
              );
              return (
                <Link
                  key={field.id}
                  href={`/organization/finance/units/${field.id}`}
                  className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 space-y-2.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold uppercase">
                      {field.code}
                    </span>
                    <span className="text-neutral-dark">{stats.count} catatan</span>
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-bold text-wine-950 line-clamp-1">
                      {field.name}
                    </h3>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EFE7E2] text-[11px]">
                    <div>
                      <span className="text-neutral-light block">Masuk</span>
                      <strong className="font-mono text-emerald-700">{formatRp(stats.income)}</strong>
                    </div>
                    <div>
                      <span className="text-neutral-light block">Keluar</span>
                      <strong className="font-mono text-rose-700">{formatRp(stats.expense)}</strong>
                    </div>
                    <div>
                      <span className="text-neutral-light block">Saldo</span>
                      <strong className="font-mono text-wine-950">{formatRp(stats.balance)}</strong>
                    </div>
                  </div>
                </Link>
              );
            })}
      </div>
    </div>
  );
}
