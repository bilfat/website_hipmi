"use client";

import { useMemo, useRef, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFinanceTxFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { EditorialModal } from "@/components/ui/editorial-modal";
import type { FinanceTransaction, FinanceTransferKind } from "@/types/domain";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Image as ImageIcon,
  Pencil,
  Plus,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
} from "lucide-react";

interface ParsedExcelPreviewRow {
  rowNumber: number;
  activity_name: string;
  type: "income" | "expense";
  transfer_kind: FinanceTransferKind;
  category: string;
  tx_date: string;
  amount: number;
  description: string;
  proof_external_url: string;
  issues: string[];
  warnings: string[];
}

interface UnitActivityFinancePanelProps {
  unitLabel: string;
  cabinetId?: string | null;
  projectId?: string | null;
  compartmentId?: string | null;
  fieldId?: string | null;
  canWrite?: boolean;
  readOnlyNotice?: string;
}

function formatRp(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

export function UnitActivityFinancePanel({
  unitLabel,
  cabinetId,
  projectId,
  compartmentId,
  fieldId,
  canWrite = true,
  readOnlyNotice,
}: UnitActivityFinancePanelProps) {
  const { store, patchPayload } = useAppData();

  const unitTransactions = useMemo(() => {
    return (store.finance_transactions || []).filter((tx) => {
      const scope = tx.wallet_scope ?? "cabinet";
      if (scope !== "unit") return false;
      if (projectId) return tx.project_id === projectId;
      if (compartmentId) return !tx.project_id && (tx.compartment_id === compartmentId || tx.unit_id === compartmentId);
      if (fieldId) return !tx.project_id && !tx.compartment_id && (tx.field_id === fieldId || tx.unit_id === fieldId);
      return false;
    });
  }, [store.finance_transactions, projectId, compartmentId, fieldId]);

  const activeTransactions = useMemo(
    () => unitTransactions.filter((t) => t.status !== "rejected"),
    [unitTransactions],
  );

  const totalIncome = useMemo(
    () =>
      activeTransactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0),
    [activeTransactions],
  );
  const totalExpense = useMemo(
    () =>
      activeTransactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0),
    [activeTransactions],
  );
  const unitBalance = totalIncome - totalExpense;

  // Custom added empty activities (until first transaction is saved under it)
  const [customActivities, setCustomActivities] = useState<string[]>([]);
  const [collapsedActivities, setCollapsedActivities] = useState<Record<string, boolean>>({});
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [newActivityInput, setNewActivityInput] = useState("");

  // Transaction create / edit modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [txActivityMode, setTxActivityMode] = useState<"existing" | "new">("existing");
  const [txActivityName, setTxActivityName] = useState("");
  const [txNewActivityName, setTxNewActivityName] = useState("");
  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [txTransferMode, setTxTransferMode] = useState<"standard" | "bendum_transfer">("standard");
  const [txTargetText, setTxTargetText] = useState("");
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txAmount, setTxAmount] = useState("");
  const [txDescription, setTxDescription] = useState("");
  const [txProofKey, setTxProofKey] = useState("");
  const [txProofName, setTxProofName] = useState("");
  const [txProofExternalUrl, setTxProofExternalUrl] = useState("");
  const [txSubmitting, setTxSubmitting] = useState(false);

  // Excel import modal
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [excelRows, setExcelRows] = useState<ParsedExcelPreviewRow[]>([]);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const [excelSummary, setExcelSummary] = useState<{
    totalCount: number;
    validCount: number;
    issueCount: number;
    projectedBalance: number;
  } | null>(null);

  // Proof photo preview modal
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofPreviewTitle, setProofPreviewTitle] = useState("");
  const [bannerMsg, setBannerMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const allActivityNames = useMemo(() => {
    const names = new Set<string>(customActivities);
    for (const tx of unitTransactions) {
      names.add((tx.activity_name || "").trim() || "Catatan Umum Unit");
    }
    return Array.from(names);
  }, [customActivities, unitTransactions]);

  const groupedActivities = useMemo(() => {
    const map = new Map<string, FinanceTransaction[]>();
    for (const name of customActivities) {
      if (!map.has(name)) map.set(name, []);
    }
    for (const tx of unitTransactions) {
      const act = (tx.activity_name || "").trim() || "Catatan Umum Unit";
      const arr = map.get(act) ?? [];
      arr.push(tx);
      map.set(act, arr);
    }
    return Array.from(map.entries()).map(([name, rows]) => {
      const activeRows = rows.filter((r) => r.status !== "rejected");
      const inc = activeRows.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0);
      const exp = activeRows.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0);
      return { name, rows, income: inc, expense: exp };
    });
  }, [customActivities, unitTransactions]);

  const openTxModalForActivity = (prefillActivity?: string) => {
    const fallbackActivity = prefillActivity || allActivityNames[0] || "";
    setEditingTx(null);
    setTxActivityMode(fallbackActivity ? "existing" : "new");
    setTxActivityName(fallbackActivity);
    setTxNewActivityName("");
    setTxType("expense");
    setTxTransferMode("standard");
    setTxTargetText("");
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxAmount("");
    setTxDescription("");
    setTxProofKey("");
    setTxProofName("");
    setTxProofExternalUrl("");
    setTxModalOpen(true);
  };

  const openEditTxModal = (tx: FinanceTransaction) => {
    const actName = (tx.activity_name || "").trim() || "Catatan Umum Unit";
    setEditingTx(tx);
    setTxActivityMode(allActivityNames.includes(actName) ? "existing" : "new");
    setTxActivityName(actName);
    setTxNewActivityName(actName);
    setTxType(tx.type === "income" ? "income" : "expense");
    setTxTransferMode("standard");
    setTxTargetText(tx.category || "");
    setTxDate(tx.date || new Date().toISOString().slice(0, 10));
    setTxAmount(String(tx.amount || ""));
    setTxDescription(tx.description || "");
    setTxProofKey(tx.proof_object_key || "");
    setTxProofName(tx.proof_file_name || "");
    setTxProofExternalUrl(tx.proof_external_url || "");
    setTxModalOpen(true);
  };

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newActivityInput.trim();
    if (!clean) return;
    if (!customActivities.includes(clean)) {
      setCustomActivities((prev) => [clean, ...prev]);
    }
    setNewActivityInput("");
    setActivityModalOpen(false);
    setBannerMsg({ type: "ok", text: `Kegiatan "${clean}" siap diisi pemasukan & pengeluaran.` });
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedActivity =
      txActivityMode === "new" ? txNewActivityName.trim() : txActivityName.trim();

    if (!resolvedActivity) {
      setBannerMsg({ type: "err", text: "Nama kegiatan wajib diisi atau dipilih." });
      return;
    }

    const numericAmount = Number(txAmount);
    if (!numericAmount || numericAmount <= 0) {
      setBannerMsg({ type: "err", text: "Nominal harus lebih dari 0." });
      return;
    }

    const cleanExternalUrl = txProofExternalUrl.trim();

    if (editingTx) {
      const categoryLabel = txTargetText.trim();
      if (!categoryLabel) {
        setBannerMsg({ type: "err", text: "Tujuan atau sumber dana wajib diisi." });
        return;
      }
      if (!txProofKey && !cleanExternalUrl) {
        setBannerMsg({
          type: "err",
          text: "Sertakan foto bukti atau link bukti transaksi.",
        });
        return;
      }

      setTxSubmitting(true);
      try {
        const res = await apiFetch<{ transaction: Record<string, unknown> }>(
          `/api/v1/finance/transactions/${encodeURIComponent(editingTx.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              tx_date: txDate,
              type: txType,
              activity_name: resolvedActivity,
              category: categoryLabel,
              amount: Math.round(numericAmount),
              description: txDescription.trim(),
              proof_object_key: txProofKey || null,
              proof_file_name: txProofKey ? txProofName || "bukti-transaksi.webp" : null,
              proof_external_url: cleanExternalUrl || null,
            },
          },
        );

        patchPayload((prev) => ({
          ...prev,
          transactions: upsertEntityInSlice(
            prev.transactions,
            normalizeFinanceTxFromApi(res.transaction),
          ),
        }));

        setTxModalOpen(false);
        setEditingTx(null);
        setBannerMsg({
          type: "ok",
          text: `Catatan "${categoryLabel}" pada kegiatan "${resolvedActivity}" berhasil diperbarui.`,
        });
      } catch (err) {
        setBannerMsg({
          type: "err",
          text: err instanceof Error ? err.message : "Gagal memperbarui transaksi.",
        });
      } finally {
        setTxSubmitting(false);
      }
      return;
    }

    const transferKind: FinanceTransferKind =
      txTransferMode === "bendum_transfer"
        ? txType === "income"
          ? "unit_claim_from_bendum"
          : "unit_to_bendum"
        : "standard";

    const categoryLabel =
      txTransferMode === "bendum_transfer"
        ? txType === "income"
          ? "Terima dari Bendum"
          : "Setor ke Bendum"
        : txTargetText.trim();

    if (!categoryLabel) {
      setBannerMsg({ type: "err", text: "Tujuan atau sumber dana wajib diisi." });
      return;
    }

    if (!txProofKey) {
      setBannerMsg({ type: "err", text: "Bukti foto transaksi wajib diunggah." });
      return;
    }

    setTxSubmitting(true);
    try {
      const scopeEntityId = projectId || compartmentId || fieldId || cabinetId || "unit";
      const res = await apiFetch<{
        transaction: Record<string, unknown>;
        linked_transaction?: Record<string, unknown>;
      }>("/api/v1/finance/transactions", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          cabinet_id: cabinetId || store.cabinets.find((c) => c.status === "active")?.id,
          project_id: projectId ?? null,
          compartment_id: projectId ? null : (compartmentId ?? null),
          field_id: projectId || compartmentId ? null : (fieldId ?? null),
          wallet_scope: "unit",
          transfer_kind: transferKind,
          activity_name: resolvedActivity,
          tx_date: txDate,
          type: txType,
          category: categoryLabel,
          amount: Math.round(numericAmount),
          description: txDescription.trim(),
          source_account:
            transferKind === "unit_claim_from_bendum"
              ? "Kas Pusat Kabinet (Bendum)"
              : unitLabel || `Kas ${scopeEntityId}`,
          proof_object_key: txProofKey,
          proof_file_name: txProofName || "bukti-transaksi.webp",
        },
      });

      patchPayload((prev) => {
        let nextList = upsertEntityInSlice(
          prev.transactions,
          normalizeFinanceTxFromApi(res.transaction),
          "prepend",
        );
        if (res.linked_transaction) {
          nextList = upsertEntityInSlice(
            nextList,
            normalizeFinanceTxFromApi(res.linked_transaction),
            "prepend",
          );
        }
        return { ...prev, transactions: nextList };
      });

      setTxModalOpen(false);
      setBannerMsg({
        type: "ok",
        text:
          transferKind !== "standard"
            ? "Transaksi tersimpan & otomatis tersinkronisasi ke Buku Kas Bendum."
            : `Transaksi pada "${resolvedActivity}" berhasil dicatat.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mencatat transaksi keuangan.",
      });
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleExcelFileSelected = async (file: File) => {
    setExcelBusy(true);
    setBannerMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (projectId) fd.append("project_id", projectId);
      else if (compartmentId) fd.append("compartment_id", compartmentId);
      else if (fieldId) fd.append("field_id", fieldId);

      const res = await fetch("/api/v1/finance/transactions/parse-excel", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Gagal membaca file Excel.");
      }
      setExcelRows(json.data.rows || []);
      setExcelSummary(json.data.summary || null);
      setExcelModalOpen(true);
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal memproses file Excel.",
      });
    } finally {
      setExcelBusy(false);
      if (excelInputRef.current) excelInputRef.current.value = "";
    }
  };

  const handleCommitExcelImport = async () => {
    const validRows = excelRows.filter((r) => r.issues.length === 0);
    if (validRows.length === 0) return;

    setExcelBusy(true);
    try {
      const activeCabId = cabinetId || store.cabinets.find((c) => c.status === "active")?.id;
      const res = await apiFetch<{ transactions: Array<Record<string, unknown>>; count: number }>(
        "/api/v1/finance/transactions",
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            cabinet_id: activeCabId,
            project_id: projectId ?? null,
            compartment_id: projectId ? null : (compartmentId ?? null),
            field_id: projectId || compartmentId ? null : (fieldId ?? null),
            entries: validRows.map((r) => ({
              wallet_scope: "unit",
              transfer_kind: r.transfer_kind,
              activity_name: r.activity_name,
              tx_date: r.tx_date,
              type: r.type,
              category: r.category,
              amount: r.amount,
              description: r.description,
              source_account:
                r.transfer_kind === "unit_claim_from_bendum"
                  ? "Kas Pusat Kabinet (Bendum)"
                  : unitLabel,
              proof_external_url: r.proof_external_url || null,
            })),
          },
        },
      );

      patchPayload((prev) => {
        let nextList = prev.transactions;
        for (const rawTx of res.transactions || []) {
          nextList = upsertEntityInSlice(nextList, normalizeFinanceTxFromApi(rawTx), "prepend");
        }
        return { ...prev, transactions: nextList };
      });

      setExcelModalOpen(false);
      setExcelRows([]);
      setBannerMsg({
        type: "ok",
        text: `${res.count} transaksi dari Excel berhasil diimpor dan saldo unit diperbarui.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengimpor baris Excel.",
      });
    } finally {
      setExcelBusy(false);
    }
  };

  const handleOpenProofPhoto = async (tx: FinanceTransaction) => {
    if (!tx.proof_object_key) return;
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(tx.proof_object_key)}`,
      );
      setProofPreviewTitle(`${tx.category} (${tx.date})`);
      setProofPreviewUrl(res.downloadUrl);
    } catch (err) {
      setBannerMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal membuka foto bukti.",
      });
    }
  };

  const proofEntityId = projectId || compartmentId || fieldId || cabinetId || "unit-finance";

  return (
    <div className="space-y-5">
      {readOnlyNotice && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{readOnlyNotice}</span>
        </div>
      )}

      {bannerMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            bannerMsg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {bannerMsg.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{bannerMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-[11px] font-semibold hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 3 Wallet Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs space-y-1">
          <span className="text-[10px] font-mono uppercase text-neutral-dark flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> Pemasukan ({unitLabel})
          </span>
          <strong className="font-serif text-xl font-bold text-emerald-700 block">
            +{formatRp(totalIncome)}
          </strong>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs space-y-1">
          <span className="text-[10px] font-mono uppercase text-neutral-dark flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-rose-600" /> Pengeluaran ({unitLabel})
          </span>
          <strong className="font-serif text-xl font-bold text-rose-700 block">
            -{formatRp(totalExpense)}
          </strong>
        </div>

        <div className="p-4 rounded-2xl bg-[#26090E] text-white border border-[#E8B577]/40 shadow-2xs space-y-1">
          <span className="text-[10px] font-mono uppercase text-[#E8B577] flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> Saldo Kas Saat Ini
          </span>
          <strong className="font-serif text-xl font-bold text-white block">
            {formatRp(unitBalance)}
          </strong>
        </div>
      </div>

      {/* Action Toolbar */}
      {canWrite && (
        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openTxModalForActivity()}
              className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat Pemasukan / Pengeluaran</span>
            </button>

            <button
              type="button"
              onClick={() => setActivityModalOpen(true)}
              className="px-4 py-2 rounded-full bg-[#FCF8F6] border border-[#E2D7D0] hover:bg-gold-50 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FolderPlus className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Tambah Nama Kegiatan</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/v1/finance/transactions/template"
              download
              className="px-3.5 py-2 rounded-full bg-white border border-[#E2D7D0] hover:bg-[#FCF8F6] text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Template Excel</span>
            </a>

            <button
              type="button"
              disabled={excelBusy}
              onClick={() => excelInputRef.current?.click()}
              className="px-3.5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{excelBusy ? "Membaca Excel..." : "Input via Excel"}</span>
            </button>
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleExcelFileSelected(file);
              }}
            />
          </div>
        </div>
      )}

      {/* Activity-Grouped Collapsible Ledgers */}
      {groupedActivities.length === 0 ? (
        <div className="p-6 sm:p-8 rounded-xl bg-white border border-[#E6DCD6] text-center space-y-2 text-xs text-[#5E524E]">
          <p className="font-serif text-base font-bold text-wine-950">
            Belum ada catatan kegiatan &amp; transaksi keuangan.
          </p>
          <p>
            Mulai dengan menambahkan <strong>Nama Kegiatan</strong> atau langsung catat Pemasukan / Pengeluaran menggunakan form atau Import Excel.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedActivities.map((group) => {
            const isCollapsed = Boolean(collapsedActivities[group.name]);
            return (
              <div
                key={group.name}
                className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden"
              >
                {/* Group Header */}
                <div className="px-5 py-3.5 bg-[#FAF4F0] border-b border-[#EFE7E2] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedActivities((prev) => ({
                        ...prev,
                        [group.name]: !prev[group.name],
                      }))
                    }
                    className="flex items-center gap-2 text-left"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-brand-burgundy shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-brand-burgundy shrink-0" />
                    )}
                    <strong className="font-serif text-base text-wine-950">{group.name}</strong>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white border border-[#E2D7D0] text-neutral-dark">
                      {group.rows.length} catatan
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-mono text-emerald-700 font-semibold">
                      +{formatRp(group.income)}
                    </span>
                    <span className="font-mono text-rose-700 font-semibold">
                      -{formatRp(group.expense)}
                    </span>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => openTxModalForActivity(group.name)}
                        className="px-3 py-1 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Catat
                      </button>
                    )}
                  </div>
                </div>

                {/* Activity Table */}
                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[740px]">
                      <thead>
                        <tr className="bg-[#FCF8F6] border-b border-[#EFE7E2] text-[10px] font-mono uppercase tracking-wider text-neutral-dark">
                          <th className="py-3 px-4">Tanggal</th>
                          <th className="py-3 px-4">Jenis</th>
                          <th className="py-3 px-4">Tujuan / Sumber</th>
                          <th className="py-3 px-4 text-right">Nominal</th>
                          <th className="py-3 px-4">Keterangan</th>
                          <th className="py-3 px-4 text-right">Bukti</th>
                          {canWrite && <th className="py-3 px-4 text-right">Aksi</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE7E2] text-xs">
                        {group.rows.length === 0 ? (
                          <tr>
                            <td colSpan={canWrite ? 7 : 6} className="py-6 text-center text-neutral-dark">
                              Belum ada transaksi untuk kegiatan ini. Klik <strong>+ Catat</strong> di kanan atas kegiatan.
                            </td>
                          </tr>
                        ) : (
                          group.rows.map((tx) => {
                            const isInc = tx.type === "income";
                            const isRejected = tx.status === "rejected";
                            const isTransfer =
                              (tx.transfer_kind && tx.transfer_kind !== "standard") ||
                              Boolean(tx.linked_transaction_id);
                            const isEventAuto = Boolean(tx.event_id);
                            const isEditable =
                              canWrite &&
                              !isEventAuto &&
                              !tx.tranche_id &&
                              !isTransfer &&
                              !isRejected;
                            return (
                              <tr
                                key={tx.id}
                                className={
                                  isRejected
                                    ? "bg-rose-50/40 opacity-75"
                                    : "hover:bg-[#FCF8F6]/70"
                                }
                              >
                                <td className="py-3 px-4 font-mono text-wine-950 whitespace-nowrap">
                                  {tx.date}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      isRejected
                                        ? "bg-rose-100 text-rose-800 border-rose-200"
                                        : isInc
                                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                          : "bg-rose-50 text-rose-800 border-rose-200"
                                    }`}
                                  >
                                    {isInc ? (
                                      <ArrowDownLeft className="w-3 h-3" />
                                    ) : (
                                      <ArrowUpRight className="w-3 h-3" />
                                    )}
                                    {isRejected
                                      ? "Ditolak Bendum"
                                      : isInc
                                        ? "Pemasukan"
                                        : "Pengeluaran"}
                                  </span>
                                  {isTransfer && (
                                    <span className="ml-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-mono bg-gold-100 text-gold-900 border border-gold-300">
                                      ↔ Bendum
                                    </span>
                                  )}
                                  {isEventAuto && (
                                    <span className="ml-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-mono bg-sky-50 text-sky-900 border border-sky-200">
                                      Otomatis Event
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 font-semibold text-wine-950">
                                  {tx.category}
                                  {tx.rejection_reason && (
                                    <span className="block text-[10px] text-rose-700 font-normal">
                                      Alasan tolak: {tx.rejection_reason}
                                    </span>
                                  )}
                                </td>
                                <td
                                  className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap ${
                                    isRejected
                                      ? "line-through text-neutral-light"
                                      : isInc
                                        ? "text-emerald-700"
                                        : "text-rose-700"
                                  }`}
                                >
                                  {isInc ? "+" : "-"}
                                  {formatRp(tx.amount)}
                                </td>
                                <td className="py-3 px-4 text-neutral-dark max-w-[220px]">
                                  {tx.description || "-"}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {tx.proof_object_key && (
                                      <button
                                        type="button"
                                        onClick={() => void handleOpenProofPhoto(tx)}
                                        className="px-2.5 py-1 rounded-full bg-[#FCF8F6] border border-[#E2D7D0] text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-gold-50"
                                      >
                                        <ImageIcon className="w-3 h-3" /> Lihat Foto
                                      </button>
                                    )}
                                    {tx.proof_external_url && (
                                      <a
                                        href={tx.proof_external_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2.5 py-1 rounded-full bg-white border border-[#E2D7D0] text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-gold-50"
                                      >
                                        <ExternalLink className="w-3 h-3" /> Lihat Link
                                      </a>
                                    )}
                                    {!tx.proof_object_key && !tx.proof_external_url && (
                                      <span className="text-neutral-light">-</span>
                                    )}
                                  </div>
                                </td>
                                {canWrite && (
                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    {isEditable ? (
                                      <button
                                        type="button"
                                        onClick={() => openEditTxModal(tx)}
                                        className="px-2.5 py-1 rounded-full bg-white border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 hover:text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1"
                                      >
                                        <Pencil className="w-3 h-3" /> Edit
                                      </button>
                                    ) : (
                                      <span className="text-[10px] font-mono text-neutral-light">
                                        {isEventAuto ? "Sinkron Tiket" : "Terkunci"}
                                      </span>
                                    )}
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL ADD ACTIVITY NAME */}
      <EditorialModal
        isOpen={activityModalOpen}
        onClose={() => setActivityModalOpen(false)}
        title="Tambah Nama Kegiatan Keuangan"
        subtitle="Kelompokkan catatan pemasukan & pengeluaran berdasarkan agenda kegiatan."
        maxWidth="sm"
      >
        <form onSubmit={handleAddActivity} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-wine-950 block">Nama Kegiatan *</label>
            <input
              type="text"
              required
              value={newActivityInput}
              onChange={(e) => setNewActivityInput(e.target.value)}
              placeholder="Contoh: Rapat Pleno 1 / Seminar Nasional"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActivityModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] font-semibold text-neutral-dark"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white font-semibold"
            >
              Simpan Kegiatan
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* MODAL RECORD / EDIT TRANSACTION */}
      <EditorialModal
        isOpen={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        title={
          editingTx
            ? "Edit Catatan Pemasukan / Pengeluaran"
            : "Catat Pemasukan / Pengeluaran"
        }
        subtitle={`Buku Kas ${unitLabel}`}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveTransaction} className="space-y-4 text-xs">
          {/* Nama Kegiatan */}
          <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-wine-950">Nama Kegiatan *</label>
              {allActivityNames.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setTxActivityMode((m) => (m === "existing" ? "new" : "existing"))
                  }
                  className="text-[11px] font-semibold text-brand-burgundy hover:underline"
                >
                  {txActivityMode === "existing"
                    ? "+ Ketik Kegiatan Baru"
                    : "Pilih dari Daftar Kegiatan"}
                </button>
              )}
            </div>
            {txActivityMode === "existing" && allActivityNames.length > 0 ? (
              <select
                value={txActivityName}
                onChange={(e) => setTxActivityName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
              >
                {allActivityNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                required
                value={txNewActivityName}
                onChange={(e) => setTxNewActivityName(e.target.value)}
                placeholder="Contoh: Rapat Kerja / Company Visit"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
              />
            )}
          </div>

          {/* Jenis & Kategori Transfer Bendum */}
          <div className="grid grid-cols-2 gap-2">
            {(["income", "expense"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTxType(t);
                  setTxTransferMode("standard");
                }}
                className={`py-2.5 rounded-xl border font-semibold transition-all ${
                  txType === t
                    ? t === "income"
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-brand-burgundy text-white border-brand-burgundy"
                    : "bg-white text-wine-950 border-[#E9E1DC]"
                }`}
              >
                {t === "income" ? "Pemasukan (+)" : "Pengeluaran (-)"}
              </button>
            ))}
          </div>

          {!editingTx && (
            <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2">
              <label className="font-semibold text-wine-950 block">
                {txType === "income" ? "Sumber Pemasukan" : "Jalur Pengeluaran"}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTxTransferMode("standard")}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    txTransferMode === "standard"
                      ? "bg-white border-brand-burgundy ring-1 ring-brand-burgundy/30"
                      : "bg-white/60 border-[#E9E1DC]"
                  }`}
                >
                  <strong className="block text-wine-950">
                    {txType === "income" ? "Pemasukan Internal / Sponsor" : "Pengeluaran Kegiatan"}
                  </strong>
                  <span className="text-[10px] text-neutral-dark">
                    Hanya memengaruhi saldo unit/proker ini
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTxTransferMode("bendum_transfer")}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    txTransferMode === "bendum_transfer"
                      ? "bg-gold-50 border-brand-burgundy ring-1 ring-brand-burgundy/30"
                      : "bg-white/60 border-[#E9E1DC]"
                  }`}
                >
                  <strong className="block text-brand-burgundy">
                    {txType === "income"
                      ? "Terima Dana dari Bendum"
                      : "Setor / Kirim Dana ke Bendum"}
                  </strong>
                  <span className="text-[10px] text-neutral-dark">
                    {txType === "income"
                      ? "Otomatis masuk cashflow Bendum (dicek anti-dobel)"
                      : "Saldo unit berkurang & langsung masuk Kas Kabinet"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {(editingTx || txTransferMode === "standard") && (
            <div className="space-y-1">
              <label className="font-semibold text-wine-950 block">
                {txType === "income" ? "Pemasukan Dari Mana? *" : "Bayar Untuk Apa? *"}
              </label>
              <input
                type="text"
                required
                value={txTargetText}
                onChange={(e) => setTxTargetText(e.target.value)}
                placeholder={
                  txType === "income"
                    ? "Contoh: Sponsor Bank X / Uang Kas"
                    : "Contoh: Sewa Sound System / Konsumsi"
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950 block">Tanggal *</label>
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white font-mono text-wine-950"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950 block">Nominal (Rp) *</label>
              <input
                type="number"
                min={1}
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="250000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white font-mono text-wine-950"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950 block">Keterangan</label>
            <textarea
              rows={2}
              value={txDescription}
              onChange={(e) => setTxDescription(e.target.value)}
              placeholder="Rincian singkat transaksi..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950 resize-none"
            />
          </div>

          <FileUploadField
            category="finance_tx_proof"
            entityId={proofEntityId}
            value={txProofKey || undefined}
            label={
              editingTx
                ? "Bukti Foto / Nota (Opsional jika sudah ada link bukti)"
                : "Bukti Foto / Nota / Bukti Transfer (Maks 5 MB → dikompres ≤ 1 MB) *"
            }
            accept="image/jpeg,image/png,image/webp,application/pdf"
            isPrivate
            required={!editingTx}
            onUploaded={(res) => {
              setTxProofKey(res.objectKey);
              setTxProofName(res.fileName);
            }}
            onClear={() => {
              setTxProofKey("");
              setTxProofName("");
            }}
          />

          {editingTx && (
            <div className="space-y-1">
              <label className="font-semibold text-wine-950 block">
                Link Bukti Eksternal (Opsional / Hasil Excel)
              </label>
              <input
                type="url"
                value={txProofExternalUrl}
                onChange={(e) => setTxProofExternalUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFE7E2]">
            <button
              type="button"
              onClick={() => {
                setTxModalOpen(false);
                setEditingTx(null);
              }}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] text-neutral-dark font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={txSubmitting}
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold disabled:opacity-50"
            >
              {txSubmitting
                ? "Menyimpan..."
                : editingTx
                  ? "Simpan Perubahan"
                  : "Simpan Transaksi"}
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* MODAL EXCEL STAGING PREVIEW */}
      <EditorialModal
        isOpen={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        title="Preview Impor Excel Keuangan"
        subtitle="Sistem memeriksa format, duplikat, kecukupan saldo, dan aturan anti-dobel Bendum."
        maxWidth="2xl"
      >
        <div className="space-y-4 text-xs">
          {excelSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <span className="text-[10px] text-neutral-dark block">Total Baris</span>
                <strong className="font-mono text-base text-wine-950">
                  {excelSummary.totalCount}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] text-emerald-800 block">Siap Impor</span>
                <strong className="font-mono text-base text-emerald-900">
                  {excelSummary.validCount}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <span className="text-[10px] text-rose-800 block">Ditolak / Bermasalah</span>
                <strong className="font-mono text-base text-rose-900">
                  {excelSummary.issueCount}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#E9E1DC]">
                <span className="text-[10px] text-neutral-dark block">Proyeksi Saldo</span>
                <strong
                  className={`font-mono text-base ${
                    excelSummary.projectedBalance < 0 ? "text-rose-700" : "text-wine-950"
                  }`}
                >
                  {formatRp(excelSummary.projectedBalance)}
                </strong>
              </div>
            </div>
          )}

          <div className="max-h-80 overflow-auto rounded-2xl border border-[#E9E1DC]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#FAF4F0] text-[10px] font-mono uppercase text-neutral-dark sticky top-0">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Kegiatan &amp; Tujuan</th>
                  <th className="py-2.5 px-3">Jenis &amp; Nominal</th>
                  <th className="py-2.5 px-3">Link Bukti</th>
                  <th className="py-2.5 px-3">Hasil Cek</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7E2]">
                {excelRows.map((r) => (
                  <tr
                    key={r.rowNumber}
                    className={r.issues.length > 0 ? "bg-rose-50/70" : "bg-white"}
                  >
                    <td className="py-2.5 px-3 font-mono">{r.rowNumber}</td>
                    <td className="py-2.5 px-3">
                      <strong className="block text-wine-950">{r.activity_name || "-"}</strong>
                      <span className="text-[11px] text-neutral-dark">
                        {r.category} ({r.tx_date})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                      <span className={r.type === "income" ? "text-emerald-700" : "text-rose-700"}>
                        {r.type === "income" ? "+" : "-"}
                        {formatRp(r.amount)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 max-w-[140px] truncate">
                      {r.proof_external_url || "-"}
                    </td>
                    <td className="py-2.5 px-3">
                      {r.issues.length > 0 ? (
                        <span className="text-rose-700 font-semibold">
                          {r.issues.join("; ")}
                        </span>
                      ) : r.warnings.length > 0 ? (
                        <span className="text-amber-700 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          {r.warnings.join("; ")}
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">Valid</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setExcelModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] text-neutral-dark font-semibold"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={excelBusy || (excelSummary?.validCount ?? 0) === 0}
              onClick={() => void handleCommitExcelImport()}
              className="px-5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                Impor {excelSummary?.validCount ?? 0} Baris Valid
              </span>
            </button>
          </div>
        </div>
      </EditorialModal>

      {/* MODAL PROOF PHOTO PREVIEW */}
      <EditorialModal
        isOpen={Boolean(proofPreviewUrl)}
        onClose={() => setProofPreviewUrl(null)}
        title={proofPreviewTitle || "Bukti Foto Transaksi"}
        maxWidth="md"
      >
        {proofPreviewUrl && (
          <div className="space-y-3 text-center text-xs">
            <img
              src={proofPreviewUrl}
              alt={proofPreviewTitle}
              className="max-h-96 mx-auto rounded-2xl border border-[#E9E1DC] object-contain"
            />
            <a
              href={proofPreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-brand-burgundy hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Buka Gambar Asli
            </a>
          </div>
        )}
      </EditorialModal>
    </div>
  );
}
