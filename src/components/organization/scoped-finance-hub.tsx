"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { UnitActivityFinancePanel } from "@/components/organization/unit-activity-finance-panel";
import { EditorialModal } from "@/components/ui/editorial-modal";
import type {
  Compartment,
  Field,
  FinanceTransaction,
  Project,
} from "@/types/domain";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  Filter,
  Image as ImageIcon,
  Layers,
  Pencil,
  Search,
  Ticket,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

type SourceScopeFilter =
  | "all"
  | "field_only"
  | "compartment_only"
  | "compartments"
  | "projects";

export interface ScopedFinanceHubProps {
  mode: "admin_unit" | "workspace_subordinates";
  field?: Field | null;
  compartment?: Compartment | null;
  compartments?: Compartment[];
  projects: Project[];
  canWriteUnit?: boolean;
  canWriteProject?: boolean;
}

function formatRp(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

export function ScopedFinanceHub({
  mode,
  field = null,
  compartment = null,
  compartments = [],
  projects,
  canWriteUnit = false,
  canWriteProject = false,
}: ScopedFinanceHubProps) {
  const { store } = useAppData();

  const isFieldContext = Boolean(field);
  const isWorkspaceSubordinates = mode === "workspace_subordinates";

  const [sourceFilter, setSourceFilter] = useState<SourceScopeFilter>(() =>
    !isFieldContext && isWorkspaceSubordinates ? "projects" : "all",
  );
  const [selectedCompId, setSelectedCompId] = useState<string>("all");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofTitle, setProofTitle] = useState("");
  const [proofError, setProofError] = useState<string | null>(null);

  const compById = useMemo(() => {
    const map = new Map<string, Compartment>();
    for (const c of compartments) map.set(c.id, c);
    for (const c of store.compartments) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    return map;
  }, [compartments, store.compartments]);

  const projectById = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const compIdSet = useMemo(() => new Set(compartments.map((c) => c.id)), [compartments]);
  const projectIdSet = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);

  const filteredProjectOptions = useMemo(() => {
    if (!isFieldContext || selectedCompId === "all") return projects;
    return projects.filter((p) => p.compartment_id === selectedCompId);
  }, [isFieldContext, projects, selectedCompId]);

  // All transactions belonging to this scoped hierarchy (wallet_scope === "unit", non-rejected)
  const scopedTransactions = useMemo(() => {
    return (store.finance_transactions || [])
      .filter((tx) => {
        if ((tx.wallet_scope ?? "cabinet") !== "unit") return false;
        if (tx.status === "rejected") return false;

        if (isFieldContext && field) {
          const isFieldDirect =
            !tx.project_id &&
            !tx.compartment_id &&
            (tx.field_id === field.id || tx.unit_id === field.id);
          const isSubCompDirect =
            !tx.project_id &&
            Boolean(tx.compartment_id && compIdSet.has(tx.compartment_id));
          const isSubProject = Boolean(tx.project_id && projectIdSet.has(tx.project_id));

          if (isWorkspaceSubordinates) {
            return isSubCompDirect || isSubProject;
          }
          return isFieldDirect || isSubCompDirect || isSubProject;
        }

        if (compartment) {
          const isCompDirect =
            !tx.project_id &&
            (tx.compartment_id === compartment.id || tx.unit_id === compartment.id);
          const isSubProject = Boolean(tx.project_id && projectIdSet.has(tx.project_id));

          if (isWorkspaceSubordinates) {
            return isSubProject;
          }
          return isCompDirect || isSubProject;
        }

        return false;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [
    store.finance_transactions,
    isFieldContext,
    field,
    compartment,
    compIdSet,
    projectIdSet,
    isWorkspaceSubordinates,
  ]);

  const classifyTx = (tx: FinanceTransaction) => {
    if (tx.project_id) {
      const proj = projectById.get(tx.project_id);
      const comp = proj?.compartment_id ? compById.get(proj.compartment_id) : null;
      return {
        level: "project" as const,
        projectId: tx.project_id,
        compartmentId: proj?.compartment_id ?? tx.compartment_id ?? null,
        originTitle: proj ? `Proker: ${proj.name}` : "Program Kerja",
        originSub: comp ? comp.name : field?.name || compartment?.name || "",
        badgeClass: "bg-[#F8EFF1] text-brand-burgundy border-[#EBD8DD]",
        href: `/workspace/projects/${tx.project_id}?tab=finance`,
      };
    }
    if (tx.compartment_id) {
      const comp = compById.get(tx.compartment_id);
      return {
        level: "compartment" as const,
        projectId: null,
        compartmentId: tx.compartment_id,
        originTitle: comp?.name || "Kompartemen",
        originSub: isFieldContext ? "Kas Kompartemen" : "Kas Unit Kompartemen",
        badgeClass: "bg-sky-50 text-sky-900 border-sky-200",
        href: `/workspace/${tx.compartment_id}`,
      };
    }
    return {
      level: "field" as const,
      projectId: null,
      compartmentId: null,
      originTitle: field?.name || "Bidang",
      originSub: "Kas Khusus Bidang",
      badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
      href: null,
    };
  };

  // Detect whether a single specific unit/project panel should be rendered directly
  const singlePanelTarget = useMemo(() => {
    if (!isWorkspaceSubordinates && sourceFilter === "field_only" && field) {
      return {
        kind: "field" as const,
        unitLabel: field.name,
        cabinetId: field.cabinet_id,
        fieldId: field.id,
        compartmentId: null,
        projectId: null,
        canWrite: canWriteUnit,
        readOnlyNotice: undefined,
        workspaceHref: null,
      };
    }
    if (!isWorkspaceSubordinates && sourceFilter === "compartment_only" && compartment) {
      return {
        kind: "compartment" as const,
        unitLabel: compartment.name,
        cabinetId: compartment.cabinet_id,
        fieldId: null,
        compartmentId: compartment.id,
        projectId: null,
        canWrite: canWriteUnit,
        readOnlyNotice: undefined,
        workspaceHref: null,
      };
    }
    if (
      isFieldContext &&
      sourceFilter === "compartments" &&
      selectedCompId !== "all"
    ) {
      const comp = compById.get(selectedCompId);
      if (comp) {
        return {
          kind: "compartment" as const,
          unitLabel: comp.name,
          cabinetId: comp.cabinet_id,
          fieldId: null,
          compartmentId: comp.id,
          projectId: null,
          canWrite: false,
          readOnlyNotice:
            "Mode pantau Kepala Bidang (view-only) untuk kas kompartemen ini.",
          workspaceHref: `/workspace/${comp.id}`,
        };
      }
    }
    if (
      (sourceFilter === "projects" || (!isFieldContext && isWorkspaceSubordinates)) &&
      selectedProjectId !== "all"
    ) {
      const proj = projectById.get(selectedProjectId);
      if (proj) {
        return {
          kind: "project" as const,
          unitLabel: proj.name,
          cabinetId: proj.cabinet_id,
          fieldId: null,
          compartmentId: null,
          projectId: proj.id,
          canWrite: canWriteProject,
          readOnlyNotice: canWriteProject
            ? undefined
            : "Mode pantau Kepala Bidang (view-only) untuk kas program kerja ini.",
          workspaceHref: `/workspace/projects/${proj.id}?tab=finance`,
        };
      }
    }
    return null;
  }, [
    isWorkspaceSubordinates,
    sourceFilter,
    field,
    compartment,
    canWriteUnit,
    canWriteProject,
    isFieldContext,
    selectedCompId,
    selectedProjectId,
    compById,
    projectById,
  ]);

  const filteredTransactions = useMemo(() => {
    return scopedTransactions.filter((tx) => {
      const meta = classifyTx(tx);

      if (sourceFilter === "field_only" && meta.level !== "field") return false;
      if (sourceFilter === "compartment_only" && meta.level !== "compartment") return false;
      if (sourceFilter === "compartments" && meta.level !== "compartment") return false;
      if (sourceFilter === "projects" && meta.level !== "project") return false;

      if (isFieldContext && selectedCompId !== "all" && meta.compartmentId !== selectedCompId) {
        return false;
      }
      if (selectedProjectId !== "all" && meta.projectId !== selectedProjectId) {
        return false;
      }
      if (typeFilter !== "all" && tx.type !== typeFilter) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hit =
          (tx.activity_name || "").toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          (tx.description || "").toLowerCase().includes(q) ||
          meta.originTitle.toLowerCase().includes(q) ||
          meta.originSub.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scopedTransactions,
    sourceFilter,
    isFieldContext,
    selectedCompId,
    selectedProjectId,
    typeFilter,
    searchTerm,
  ]);

  const totalIncome = useMemo(
    () =>
      filteredTransactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions],
  );
  const totalExpense = useMemo(
    () =>
      filteredTransactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions],
  );
  const totalBalance = totalIncome - totalExpense;

  const handleOpenProof = async (tx: FinanceTransaction) => {
    if (!tx.proof_object_key) return;
    setProofError(null);
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(tx.proof_object_key)}`,
      );
      setProofTitle(`${tx.category} (${tx.date})`);
      setProofPreviewUrl(res.downloadUrl);
    } catch (err) {
      setProofError(
        err instanceof Error ? err.message : "Gagal membuka bukti transaksi.",
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Filter Bar */}
      <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-wine-950">
            <Filter className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Filter Sumber Keuangan</span>
          </div>

          {!isWorkspaceSubordinates &&
            canWriteUnit &&
            ((isFieldContext && sourceFilter !== "field_only") ||
              (!isFieldContext && sourceFilter !== "compartment_only")) && (
              <button
                type="button"
                onClick={() => {
                  setSourceFilter(isFieldContext ? "field_only" : "compartment_only");
                  setSelectedCompId("all");
                  setSelectedProjectId("all");
                }}
                className="min-h-[34px] px-3 py-1 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Pencil className="w-3 h-3" />
                <span>
                  {isFieldContext
                    ? `Catat / Kelola Kas ${field?.name}`
                    : `Catat / Kelola Kas ${compartment?.name}`}
                </span>
              </button>
            )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Dropdown 1: Source Scope (hidden only for Kakom workspace_subordinates which is exclusively Proker) */}
          {(isFieldContext || !isWorkspaceSubordinates) && (
            <select
              aria-label="Filter sumber keuangan"
              value={sourceFilter}
              onChange={(e) => {
                const next = e.target.value as SourceScopeFilter;
                setSourceFilter(next);
                if (next === "field_only" || next === "compartment_only") {
                  setSelectedCompId("all");
                  setSelectedProjectId("all");
                } else if (next === "compartments") {
                  setSelectedProjectId("all");
                }
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#E6DCD6] text-xs bg-[#FAF6F3] focus:bg-white focus:outline-none focus:border-brand-burgundy"
            >
              {isFieldContext ? (
                <>
                  <option value="all">
                    {isWorkspaceSubordinates
                      ? "Semua Bawahan (Kompartemen & Proker)"
                      : "Semua (Bidang, Kompartemen & Proker)"}
                  </option>
                  {!isWorkspaceSubordinates && (
                    <option value="field_only">Khusus Bidang Ini ({field?.name})</option>
                  )}
                  <option value="compartments">Kompartemen Bawahan</option>
                  <option value="projects">Program Kerja</option>
                </>
              ) : (
                <>
                  <option value="all">Semua (Kompartemen &amp; Proker)</option>
                  <option value="compartment_only">
                    Khusus Kompartemen Ini ({compartment?.name})
                  </option>
                  <option value="projects">Program Kerja</option>
                </>
              )}
            </select>
          )}

          {/* Dropdown 2: Kompartemen (for Bidang) */}
          {isFieldContext && sourceFilter !== "field_only" && (
            <select
              aria-label="Filter kompartemen"
              value={selectedCompId}
              onChange={(e) => {
                setSelectedCompId(e.target.value);
                setSelectedProjectId("all");
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#E6DCD6] text-xs bg-[#FAF6F3] focus:bg-white focus:outline-none focus:border-brand-burgundy"
            >
              <option value="all">Semua Kompartemen</option>
              {compartments.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {/* Dropdown 3: Program Kerja */}
          {sourceFilter !== "field_only" &&
            sourceFilter !== "compartment_only" &&
            sourceFilter !== "compartments" && (
              <select
                aria-label="Filter program kerja"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E6DCD6] text-xs bg-[#FAF6F3] focus:bg-white focus:outline-none focus:border-brand-burgundy"
              >
                <option value="all">Semua Program Kerja</option>
                {filteredProjectOptions.map((p) => {
                  const comp = p.compartment_id ? compById.get(p.compartment_id) : null;
                  return (
                    <option key={p.id} value={p.id}>
                      {isFieldContext && comp ? `${p.name} (${comp.code})` : p.name}
                    </option>
                  );
                })}
              </select>
            )}

          {/* Search & Type filters (only shown when rendering unified aggregate ledger) */}
          {!singlePanelTarget && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-wine-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari kegiatan, pos, atau unit..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E6DCD6] text-xs bg-[#FAF6F3] focus:bg-white focus:outline-none focus:border-brand-burgundy"
                />
              </div>

              <select
                aria-label="Filter jenis transaksi"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as "all" | "income" | "expense")
                }
                className="w-full px-3 py-2 rounded-xl border border-[#E6DCD6] text-xs bg-[#FAF6F3] focus:bg-white focus:outline-none focus:border-brand-burgundy"
              >
                <option value="all">Semua Jenis (Masuk &amp; Keluar)</option>
                <option value="income">Hanya Pemasukan</option>
                <option value="expense">Hanya Pengeluaran</option>
              </select>
            </>
          )}
        </div>
      </div>

      {proofError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
          {proofError}
        </div>
      )}

      {/* Either Single Unit/Project Interactive Panel OR Unified Filtered Ledger */}
      {singlePanelTarget ? (
        <div className="space-y-3">
          {singlePanelTarget.workspaceHref && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FAF6F3] border border-[#E6DCD6]">
              <span className="text-xs font-medium text-wine-950 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-brand-burgundy" />
                <span>
                  Menampilkan rincian kas{" "}
                  <strong>{singlePanelTarget.unitLabel}</strong>
                </span>
              </span>
              <Link
                href={singlePanelTarget.workspaceHref}
                className="text-[11px] font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <span>Buka Halaman {singlePanelTarget.kind === "project" ? "Proker" : "Kompartemen"}</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          )}

          <UnitActivityFinancePanel
            unitLabel={singlePanelTarget.unitLabel}
            cabinetId={singlePanelTarget.cabinetId}
            fieldId={singlePanelTarget.fieldId}
            compartmentId={singlePanelTarget.compartmentId}
            projectId={singlePanelTarget.projectId}
            canWrite={singlePanelTarget.canWrite}
            readOnlyNotice={singlePanelTarget.readOnlyNotice}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* 3 Compact KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-[0.12em] font-bold text-[#225E44] flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Total Pemasukan</span>
              </span>
              <strong className="font-serif text-lg sm:text-xl font-bold text-[#153B2A] block tabular-nums">
                +{formatRp(totalIncome)}
              </strong>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-[0.12em] font-bold text-[#8E3535] flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5" />
                <span>Total Pengeluaran</span>
              </span>
              <strong className="font-serif text-lg sm:text-xl font-bold text-[#6E1F1F] block tabular-nums">
                -{formatRp(totalExpense)}
              </strong>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-[#260D12] text-white space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-[0.12em] font-bold text-white/75 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                <span>Saldo Terfilter</span>
              </span>
              <strong className="font-serif text-lg sm:text-xl font-bold text-white block tabular-nums">
                {formatRp(totalBalance)}
              </strong>
            </div>
          </div>

          {/* 1 Unified Transaction Table */}
          <div className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EDE4DF] flex items-center justify-between gap-2 bg-[#FAF6F3]">
              <span className="text-xs font-semibold text-wine-950">
                Daftar Mutasi Keuangan ({filteredTransactions.length} catatan)
              </span>
              <span className="text-[11px] text-[#5E524E]">
                Menampilkan asal unit/proker di setiap transaksi
              </span>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <Wallet className="w-8 h-8 text-wine-300 mx-auto" />
                <p className="font-serif text-sm font-bold text-wine-950">
                  Belum ada catatan transaksi yang sesuai filter
                </p>
                <p className="text-xs text-[#5E524E]">
                  Ubah filter sumber di atas atau catat transaksi baru melalui kas unit terkait.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[780px]">
                  <thead>
                    <tr className="border-b border-[#EDE4DF] bg-[#FCF8F6] text-[11px] font-mono uppercase tracking-wider text-wine-700">
                      <th className="py-2.5 px-3.5">Tanggal</th>
                      <th className="py-2.5 px-3.5">Asal Unit / Proker</th>
                      <th className="py-2.5 px-3.5">Kegiatan &amp; Pos</th>
                      <th className="py-2.5 px-3.5">Jenis</th>
                      <th className="py-2.5 px-3.5 text-right">Nominal</th>
                      <th className="py-2.5 px-3.5 text-right">Bukti &amp; Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EAE6]">
                    {filteredTransactions.map((tx) => {
                      const meta = classifyTx(tx);
                      const isIncome = tx.type === "income";
                      const isEventAuto = Boolean(tx.event_id);
                      const isDirectUnitEdit =
                        !isWorkspaceSubordinates &&
                        canWriteUnit &&
                        ((isFieldContext && meta.level === "field") ||
                          (!isFieldContext && meta.level === "compartment"));

                      return (
                        <tr key={tx.id} className="hover:bg-[#FCF8F6]/70 align-top">
                          <td className="py-3 px-3.5 font-mono text-[11px] text-wine-800 whitespace-nowrap tabular-nums">
                            {tx.date}
                          </td>
                          <td className="py-3 px-3.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                            >
                              {meta.originTitle}
                            </span>
                            {meta.originSub && (
                              <span className="block text-[10px] text-[#5E524E] mt-0.5">
                                {meta.originSub}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 max-w-[260px]">
                            <strong className="text-wine-950 font-semibold block">
                              {tx.activity_name ? `${tx.activity_name} — ` : ""}
                              {tx.category}
                            </strong>
                            {tx.description && (
                              <span className="text-[11px] text-[#5E524E] block line-clamp-2 mt-0.5">
                                {tx.description}
                              </span>
                            )}
                            {isEventAuto && (
                              <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-[10px] font-semibold">
                                <Ticket className="w-2.5 h-2.5" />
                                <span>Otomatis Event</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                isIncome
                                  ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                                  : "bg-rose-50 text-rose-900 border-rose-200"
                              }`}
                            >
                              {isIncome ? (
                                <ArrowDownLeft className="w-3 h-3" />
                              ) : (
                                <ArrowUpRight className="w-3 h-3" />
                              )}
                              <span>{isIncome ? "Pemasukan" : "Pengeluaran"}</span>
                            </span>
                          </td>
                          <td
                            className={`py-3 px-3.5 text-right font-mono font-bold whitespace-nowrap tabular-nums ${
                              isIncome ? "text-[#1D6B48]" : "text-[#8E3535]"
                            }`}
                          >
                            {isIncome ? "+" : "-"}
                            {formatRp(tx.amount)}
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {tx.proof_object_key && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenProof(tx)}
                                  className="px-2.5 py-1 rounded-full bg-[#FAF6F3] hover:bg-white border border-[#E6DCD6] text-wine-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <ImageIcon className="w-3 h-3" />
                                  <span>Foto</span>
                                </button>
                              )}
                              {tx.proof_external_url && (
                                <a
                                  href={tx.proof_external_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-full bg-[#FAF6F3] hover:bg-white border border-[#E6DCD6] text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Link</span>
                                </a>
                              )}
                              {isDirectUnitEdit && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSourceFilter(
                                      isFieldContext ? "field_only" : "compartment_only",
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-full bg-white hover:border-brand-burgundy/50 border border-[#E6DCD6] text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Kelola</span>
                                </button>
                              )}
                              {meta.level === "project" && meta.projectId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSourceFilter("projects");
                                    setSelectedProjectId(meta.projectId!);
                                  }}
                                  className="px-2.5 py-1 rounded-full bg-white hover:border-brand-burgundy/50 border border-[#E6DCD6] text-wine-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <span>Rincian</span>
                                </button>
                              )}
                              {meta.level === "compartment" &&
                                meta.compartmentId &&
                                isFieldContext && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSourceFilter("compartments");
                                      setSelectedCompId(meta.compartmentId!);
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-white hover:border-brand-burgundy/50 border border-[#E6DCD6] text-wine-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>Rincian</span>
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <EditorialModal
        isOpen={Boolean(proofPreviewUrl)}
        onClose={() => setProofPreviewUrl(null)}
        maxWidth="lg"
        title={`Bukti Transaksi — ${proofTitle}`}
      >
        {proofPreviewUrl && (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={proofPreviewUrl}
              alt={proofTitle}
              className="w-full max-h-[65vh] object-contain rounded-xl border border-[#E6DCD6] bg-[#FAF6F3]"
            />
          </div>
        )}
      </EditorialModal>
    </div>
  );
}
