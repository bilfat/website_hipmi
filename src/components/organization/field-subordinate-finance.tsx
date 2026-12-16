"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { UnitActivityFinancePanel } from "@/components/organization/unit-activity-finance-panel";
import type { Field } from "@/types/domain";
import {
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Layers,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

function formatRp(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

interface FieldSubordinateFinanceOverviewProps {
  field: Field;
  showProjectsSummary?: boolean;
}

export function FieldSubordinateFinanceOverview({
  field,
  showProjectsSummary = true,
}: FieldSubordinateFinanceOverviewProps) {
  const { store } = useAppData();
  const [expandedCompIds, setExpandedCompIds] = useState<Record<string, boolean>>({});

  const subComps = useMemo(
    () => store.compartments.filter((c) => c.field_id === field.id),
    [store.compartments, field.id],
  );
  const subProjects = useMemo(
    () => store.projects.filter((p) => p.field_id === field.id),
    [store.projects, field.id],
  );

  const compSummaries = useMemo(() => {
    return subComps.map((comp) => {
      const txs = (store.finance_transactions || []).filter(
        (t) =>
          (t.wallet_scope ?? "cabinet") === "unit" &&
          t.status !== "rejected" &&
          !t.project_id &&
          (t.compartment_id === comp.id || t.unit_id === comp.id),
      );
      const income = txs
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amount, 0);
      const expense = txs
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);
      return {
        comp,
        txCount: txs.length,
        income,
        expense,
        balance: income - expense,
      };
    });
  }, [subComps, store.finance_transactions]);

  const aggregate = useMemo(() => {
    const income = compSummaries.reduce((s, c) => s + c.income, 0);
    const expense = compSummaries.reduce((s, c) => s + c.expense, 0);
    return {
      income,
      expense,
      balance: income - expense,
      txCount: compSummaries.reduce((s, c) => s + c.txCount, 0),
    };
  }, [compSummaries]);

  const toggleComp = (id: string) => {
    setExpandedCompIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#EDE4DF]">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#AF7D66] font-bold flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Pantauan Keuangan Kompartemen (View-Only)</span>
            </span>
            <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950 mt-0.5">
              Keuangan Kompartemen di Bawah {field.name} ({subComps.length})
            </h2>
            <p className="text-xs text-[#5E524E]">
              Ringkasan pemasukan (penghasilan), pengeluaran, saldo, dan detail transaksi kas setiap kompartemen di bawah bidang Anda.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#FAF6F3] border border-[#EDE4DF] text-wine-950 self-start sm:self-center shrink-0">
            {aggregate.txCount} Catatan Kompartemen
          </span>
        </div>

        {/* Gabungan Kedua/Semua Kompartemen */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#FAF6F3] border border-[#EDE4DF]">
            <span className="text-[11px] font-mono uppercase text-[#225E44] font-bold flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              Total Pemasukan Kompartemen
            </span>
            <strong className="font-serif text-base sm:text-lg font-bold text-[#225E44] block mt-0.5 tabular-nums">
              {formatRp(aggregate.income)}
            </strong>
          </div>

          <div className="p-3 sm:p-3.5 rounded-xl bg-[#FAF6F3] border border-[#EDE4DF]">
            <span className="text-[11px] font-mono uppercase text-rose-800 font-bold flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" />
              Total Pengeluaran Kompartemen
            </span>
            <strong className="font-serif text-base sm:text-lg font-bold text-rose-800 block mt-0.5 tabular-nums">
              {formatRp(aggregate.expense)}
            </strong>
          </div>

          <div className="p-3 sm:p-3.5 rounded-xl bg-[#26090E] text-white border border-[#E8B577]/40">
            <span className="text-[11px] font-mono uppercase text-[#E8B577] font-bold flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" />
              Total Saldo Kompartemen
            </span>
            <strong className="font-serif text-base sm:text-lg font-bold text-white block mt-0.5 tabular-nums">
              {formatRp(aggregate.balance)}
            </strong>
          </div>
        </div>

        {/* Kartu per Kompartemen */}
        {compSummaries.length === 0 ? (
          <p className="text-xs text-[#5E524E] p-4 rounded-lg bg-[#FAF6F3] text-center">
            Belum ada kompartemen terdaftar di bawah bidang ini.
          </p>
        ) : (
          <div className="space-y-3">
            {compSummaries.map(({ comp, txCount, income, expense, balance }) => {
              const isOpen = Boolean(expandedCompIds[comp.id]);
              return (
                <div
                  key={comp.id}
                  className="rounded-xl border border-[#E6DCD6] bg-[#FCF8F6]/60 overflow-hidden"
                >
                  <div className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-md bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                          {comp.code}
                        </span>
                        <span className="text-[11px] font-mono text-[#5E524E]">
                          {txCount} transaksi
                        </span>
                      </div>
                      <h3 className="font-serif font-bold text-base text-wine-950">
                        {comp.name}
                      </h3>
                      <p className="text-[11px] text-[#5E524E]">
                        Kakom: {comp.leader_name || "Belum ditempatkan"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-5">
                      <div className="text-xs">
                        <span className="text-[10px] font-mono uppercase text-[#225E44] block">
                          Pemasukan
                        </span>
                        <strong className="font-mono text-sm text-[#225E44] tabular-nums">
                          {formatRp(income)}
                        </strong>
                      </div>
                      <div className="text-xs">
                        <span className="text-[10px] font-mono uppercase text-rose-800 block">
                          Pengeluaran
                        </span>
                        <strong className="font-mono text-sm text-rose-800 tabular-nums">
                          {formatRp(expense)}
                        </strong>
                      </div>
                      <div className="text-xs">
                        <span className="text-[10px] font-mono uppercase text-brand-burgundy block">
                          Saldo Kas
                        </span>
                        <strong className="font-mono text-sm text-wine-950 tabular-nums">
                          {formatRp(balance)}
                        </strong>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleComp(comp.id)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-xs font-semibold text-brand-burgundy inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <span>{isOpen ? "Tutup Rincian" : "Lihat Catatan Kas"}</span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="p-3.5 sm:p-4 bg-white border-t border-[#EDE4DF]">
                      <UnitActivityFinancePanel
                        unitLabel={comp.name}
                        cabinetId={comp.cabinet_id}
                        compartmentId={comp.id}
                        canWrite={false}
                        readOnlyNotice={`Mode pantau Kepala Bidang (${field.name}) — catatan pemasukan, pengeluaran, dan bukti kas ${comp.name} bersifat view-only.`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showProjectsSummary && (
        <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3.5">
          <div className="pb-2.5 border-b border-[#EDE4DF]">
            <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950 flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-brand-burgundy" />
              <span>Ringkasan Saldo Program Kerja di {field.name} ({subProjects.length})</span>
            </h2>
            <p className="text-xs text-[#5E524E]">
              Klik program kerja untuk memantau detail catatan kegiatan keuangan proker tersebut secara view-only.
            </p>
          </div>
          {subProjects.length > 0 ? (
            <div className="divide-y divide-[#EDE4DF] text-xs">
              {subProjects.map((p) => {
                const pTx = (store.finance_transactions || []).filter(
                  (t) =>
                    (t.wallet_scope ?? "cabinet") === "unit" &&
                    t.project_id === p.id &&
                    t.status !== "rejected",
                );
                const pInc = pTx
                  .filter((t) => t.type === "income")
                  .reduce((s, t) => s + t.amount, 0);
                const pExp = pTx
                  .filter((t) => t.type === "expense")
                  .reduce((s, t) => s + t.amount, 0);
                const pBal = pInc - pExp;
                return (
                  <Link
                    key={p.id}
                    href={`/workspace/projects/${p.id}?tab=finance`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:text-brand-burgundy"
                  >
                    <div className="min-w-0">
                      <strong className="font-serif text-sm text-wine-950 block truncate">
                        {p.name}
                      </strong>
                      <span className="text-[11px] text-[#5E524E]">
                        {pTx.length} transaksi • Masuk {formatRp(pInc)} • Keluar {formatRp(pExp)}
                      </span>
                    </div>
                    <strong className="font-mono text-sm text-brand-burgundy shrink-0 tabular-nums">
                      {formatRp(pBal)}
                    </strong>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#5E524E] p-4 rounded-lg bg-[#FAF6F3] text-center">
              Belum ada program kerja di bawah bidang ini.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
