"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { EditorialModal } from "@/components/ui/editorial-modal";
import {
  Search,
  Download,
  Upload,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Pencil,
  Check,
  X,
  Users,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

interface RegistryTableEntry {
  id: string;
  nim: string;
  name: string;
  study_program?: string;
  faculty_name?: string;
  batch_year?: string;
  member_id?: string;
  matched_profile_id: string | null;
  account_linked: boolean;
  account_status: string | null;
  cadre_status: string | null;
  email: string | null;
  imported_at: string;
}

interface NimBatchIssue {
  index: number;
  rowNumber: number;
  nim: string;
  reason: "already_in_database" | "in_batch_duplicate" | "invalid_format";
  message: string;
  duplicateOfRow?: number;
}

interface NimBatchValidation {
  valid: boolean;
  totalCount: number;
  validCount: number;
  issueCount: number;
  issues: NimBatchIssue[];
  cleanNims: string[];
}

interface StagingRow {
  id: string;
  rowNumber: number;
  nim: string;
  issue?: NimBatchIssue;
}

interface CadreRegistryWorkspaceProps {
  mode: "admin" | "organization";
  cabinetId?: string;
}

export function CadreRegistryWorkspace({
  mode,
  cabinetId,
}: CadreRegistryWorkspaceProps) {
  const { store, uiPermissions: permissions, refresh: refreshAppData } = useAppData();
  const canManage = permissions.canManageCadres || permissions.canVerifyCadres;

  const [entries, setEntries] = useState<RegistryTableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "verified" | "unregistered">("all");

  // Input mode tabs
  const [inputMode, setInputMode] = useState<"manual" | "excel">("manual");
  const [manualText, setManualText] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Duplicate staging panel above table
  const [stagingRows, setStagingRows] = useState<StagingRow[]>([]);
  const [stagingValidation, setStagingValidation] = useState<NimBatchValidation | null>(null);

  // Inline edit NIM in main table
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editingNimValue, setEditingNimValue] = useState("");
  const [isSavingInline, setIsSavingInline] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<RegistryTableEntry | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Banner notice
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const pendingAccountsCount = useMemo(
    () =>
      store.users.filter(
        (u) => u.cadre_status === "pending_verification" || u.cadre_status === "candidate",
      ).length,
    [store.users],
  );

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ entries: RegistryTableEntry[] }>(
        "/api/v1/cadres/registry",
      );
      setEntries(res.entries || []);
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof ClientApiError
            ? err.message
            : "Gagal memuat Database Kader.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const applyValidationToStaging = (
    rawNims: Array<{ rowNumber: number; nim: string }>,
    validation: NimBatchValidation,
  ) => {
    const issueByIndex = new Map<number, NimBatchIssue>();
    for (const issue of validation.issues) {
      issueByIndex.set(issue.index, issue);
    }

    const nextRows: StagingRow[] = rawNims.map((r, idx) => ({
      id: `stg-${idx}-${r.rowNumber}`,
      rowNumber: r.rowNumber,
      nim: r.nim,
      issue: issueByIndex.get(idx),
    }));

    setStagingRows(nextRows);
    setStagingValidation(validation);
  };

  const submitNimsToServer = async (
    rowsToSubmit: Array<{ rowNumber: number; nim: string }>,
  ) => {
    if (rowsToSubmit.length === 0) {
      setNotice({ type: "error", text: "Masukkan minimal 1 NIM terlebih dahulu." });
      return;
    }

    setIsChecking(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        saved: boolean;
        validation: NimBatchValidation;
        entries?: RegistryTableEntry[];
        matchedProfilesCount?: number;
        autoVerifiedCount?: number;
        flaggedPendingCount?: number;
      }>("/api/v1/cadres/registry", {
        method: "POST",
        body: {
          nims: rowsToSubmit.map((r) => r.nim),
          strictDuplicateCheck: true,
        },
      });

      if (!res.saved) {
        applyValidationToStaging(rowsToSubmit, res.validation);
        return;
      }

      // Clean save!
      setStagingRows([]);
      setStagingValidation(null);
      setManualText("");
      if (fileInputRef.current) fileInputRef.current.value = "";

      const addedCount = res.entries?.length ?? rowsToSubmit.length;
      const autoVer = res.autoVerifiedCount ?? 0;
      const pendingVer = res.flaggedPendingCount ?? 0;

      const extraInfoParts: string[] = [];
      if (autoVer > 0) {
        extraInfoParts.push(
          `${autoVer} akun mahasiswa cocok langsung otomatis menjadi Kader Terverifikasi + e-KTA terbit`,
        );
      }
      if (pendingVer > 0) {
        extraInfoParts.push(
          `${pendingVer} akun menunggu verifikasi email untuk aktif otomatis`,
        );
      }

      setNotice({
        type: "success",
        text: `${addedCount} NIM berhasil masuk ke Database Kader.${
          extraInfoParts.length > 0 ? ` (${extraInfoParts.join("; ")}).` : ""
        }`,
      });

      await Promise.all([loadEntries(), refreshAppData()]);
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof ClientApiError
            ? err.message
            : "Gagal memeriksa atau menyimpan NIM.",
      });
    } finally {
      setIsChecking(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tokens = manualText
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (tokens.length === 0) {
      setNotice({ type: "error", text: "Masukkan minimal 1 NIM." });
      return;
    }

    const rows = tokens.map((nim, idx) => ({ rowNumber: idx + 1, nim }));
    await submitNimsToServer(rows);
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsChecking(true);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/v1/cadres/registry/parse-excel", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const json = (await response.json()) as {
        ok: boolean;
        data?: {
          rows: Array<{ rowNumber: number; nim: string }>;
          validation: NimBatchValidation;
        };
        error?: { message?: string };
      };

      if (!response.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || "Gagal membaca file Excel.");
      }

      const { rows, validation } = json.data;
      if (validation.valid) {
        await submitNimsToServer(rows);
      } else {
        applyValidationToStaging(rows, validation);
      }
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal mengimpor file Excel.",
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setIsChecking(false);
    }
  };

  const handleStagingNimChange = (id: string, nextNim: string) => {
    setStagingRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, nim: nextNim } : row)),
    );
  };

  const handleStagingDeleteRow = (id: string) => {
    setStagingRows((prev) => {
      const next = prev.filter((row) => row.id !== id);
      if (next.length === 0) {
        setStagingValidation(null);
      }
      return next;
    });
  };

  const handleRemoveAllIssueRows = () => {
    setStagingRows((prev) => {
      const next = prev.filter((row) => !row.issue);
      if (next.length === 0) {
        setStagingValidation(null);
      }
      return next;
    });
  };

  const handleRecheckAndSaveStaging = async () => {
    const remaining = stagingRows
      .map((r) => ({ rowNumber: r.rowNumber, nim: r.nim.trim() }))
      .filter((r) => r.nim.length > 0);

    if (remaining.length === 0) {
      setStagingRows([]);
      setStagingValidation(null);
      setNotice({ type: "error", text: "Semua baris telah dihapus. Tidak ada NIM untuk disimpan." });
      return;
    }

    await submitNimsToServer(remaining);
  };

  const startInlineEdit = (entry: RegistryTableEntry) => {
    setEditingRowId(entry.id);
    setEditingNimValue(entry.nim);
    setNotice(null);
  };

  const handleSaveInlineNim = async (id: string) => {
    const clean = editingNimValue.trim();
    if (clean.length < 3) {
      setNotice({ type: "error", text: "NIM minimal 3 karakter." });
      return;
    }
    setIsSavingInline(true);
    try {
      const res = await apiFetch<{ autoVerified?: boolean }>(
        `/api/v1/cadres/registry/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: { nim: clean },
        },
      );
      setEditingRowId(null);
      setNotice({
        type: "success",
        text: res.autoVerified
          ? `NIM berhasil diperbarui menjadi ${clean} dan akun mahasiswa yang cocok langsung otomatis terverifikasi!`
          : `NIM berhasil diperbarui menjadi ${clean}.`,
      });
      await Promise.all([loadEntries(), refreshAppData()]);
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof ClientApiError
            ? err.message
            : "Gagal memperbarui NIM.",
      });
    } finally {
      setIsSavingInline(false);
    }
  };

  const handleQuickVerifyLinked = async (entry: RegistryTableEntry) => {
    if (!entry.matched_profile_id) return;
    setIsChecking(true);
    try {
      const res = await apiFetch<{ member_id?: string }>(
        `/api/v1/cadres/${encodeURIComponent(entry.matched_profile_id)}/verify`,
        { method: "POST" },
      );
      setNotice({
        type: "success",
        text: `${entry.name || entry.nim} resmi diverifikasi sebagai Kader${
          res.member_id ? ` dengan e-KTA ${res.member_id}` : ""
        }.`,
      });
      await Promise.all([loadEntries(), refreshAppData()]);
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof ClientApiError
            ? err.message
            : "Gagal memverifikasi akun kader.",
      });
    } finally {
      setIsChecking(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await apiFetch(
        `/api/v1/cadres/registry/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      const removedNim = deleteTarget.nim;
      setDeleteTarget(null);
      setNotice({
        type: "success",
        text: `NIM ${removedNim} berhasil dihapus dari Database Kader.`,
      });
      await Promise.all([loadEntries(), refreshAppData()]);
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof ClientApiError
            ? err.message
            : "Gagal menghapus NIM.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      const isVerified = entry.cadre_status === "verified";
      if (statusFilter === "verified" && !isVerified) return false;
      if (statusFilter === "unregistered" && entry.account_linked) return false;

      if (!q) return true;
      return (
        entry.nim.toLowerCase().includes(q) ||
        entry.name.toLowerCase().includes(q) ||
        (entry.study_program || "").toLowerCase().includes(q) ||
        (entry.batch_year || "").toLowerCase().includes(q) ||
        (entry.member_id || "").toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery, statusFilter]);

  const totalCount = entries.length;
  const verifiedCount = entries.filter((e) => e.cadre_status === "verified").length;
  const waitingCount = entries.filter((e) => !e.account_linked).length;
  const issueRows = stagingRows.filter((r) => Boolean(r.issue));

  const verificationHref =
    mode === "admin" && cabinetId
      ? `/admin/cabinets/${cabinetId}/users?filter=pending_verification`
      : "/organization/directory/cadres/verification";

  const profileHref = (profileId: string) =>
    mode === "admin" && cabinetId
      ? `/admin/cabinets/${cabinetId}/users/${profileId}`
      : `/organization/directory/cadres/${profileId}`;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            {mode === "admin"
              ? "Administrasi Sistem • Database Kader Resmi"
              : "Layanan Khusus • Direktori & PSDM"}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Database Kader (NIM)
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Cukup input <strong>NIM</strong> kader resmi (manual atau impor Excel). Nama, Program Studi, Angkatan, serta <strong>Nomor e-KTA otomatis</strong> terhubung langsung dari akun mahasiswa saat mereka mendaftar dan memverifikasi email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            href={verificationHref}
            className="px-4 py-2 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 inline-flex items-center gap-1.5 shadow-xs"
          >
            <UserCheck className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>
              Antrean Konfirmasi{pendingAccountsCount > 0 ? ` (${pendingAccountsCount})` : ""}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => void loadEntries()}
            className="px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:bg-[#FCF8F6] text-xs font-semibold text-wine-950 inline-flex items-center gap-1.5 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] flex items-center gap-3.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-brand-burgundy/10 text-brand-burgundy flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-neutral-dark block">Total NIM di Database Kader</span>
            <strong className="font-serif text-2xl text-wine-950">{totalCount}</strong>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] flex items-center gap-3.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-neutral-dark block">Terhubung &amp; Kader Aktif (e-KTA)</span>
            <strong className="font-serif text-2xl text-emerald-800">{verifiedCount}</strong>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] flex items-center gap-3.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-neutral-dark block">Menunggu Registrasi Akun</span>
            <strong className="font-serif text-2xl text-amber-800">{waitingCount}</strong>
          </div>
        </div>
      </div>

      {/* Global Notice */}
      {notice && (
        <div
          className={`p-4 rounded-2xl border text-xs font-medium flex items-center justify-between gap-3 ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline text-[11px] shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* FAST INPUT PANEL ABOVE TABLE (Manual NIM or Excel Import + Download Template) */}
      {canManage && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFE7E2] pb-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInputMode("manual")}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                  inputMode === "manual"
                    ? "bg-brand-burgundy text-white shadow-xs"
                    : "bg-[#FCF8F6] text-wine-950 border border-[#E9E1DC] hover:bg-gold-50"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Input NIM Manual</span>
              </button>

              <button
                type="button"
                onClick={() => setInputMode("excel")}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                  inputMode === "excel"
                    ? "bg-brand-burgundy text-white shadow-xs"
                    : "bg-[#FCF8F6] text-wine-950 border border-[#E9E1DC] hover:bg-gold-50"
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Import dari Excel</span>
              </button>
            </div>

            <a
              href="/api/v1/cadres/registry/template"
              download="Template-Import-NIM-Kader-HIPMI.xlsx"
              className="px-4 py-2 rounded-full bg-gold-50 hover:bg-gold-100 border border-gold-300 text-brand-burgundy text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template Excel (.xlsx)</span>
            </a>
          </div>

          {inputMode === "manual" ? (
            <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-wine-950 block">
                  Masukkan 1 atau Beberapa NIM (pisahkan dengan baris baru atau koma)
                </label>
                <textarea
                  rows={2}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder={"Contoh:\n1301220001\n1301220002, 1301220003"}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy text-xs sm:text-sm font-mono text-wine-950"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-dark">
                  Sistem otomatis mengecek seluruh baris NIM terhadap duplikat sebelum disimpan.
                </span>
                <button
                  type="submit"
                  disabled={isChecking || !manualText.trim()}
                  className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isChecking ? "Memeriksa NIM..." : "Cek & Simpan NIM"}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#FCF8F6] border border-dashed border-brand-burgundy/30">
              <div className="space-y-1">
                <p className="text-xs font-bold text-wine-950">
                  Unggah File Excel (.xlsx) atau CSV Berisi Daftar NIM
                </p>
                <p className="text-[11px] text-neutral-dark leading-relaxed">
                  Gunakan tombol <strong>Download Template Excel</strong> di atas agar format kolom NIM sesuai. Sistem langsung memeriksa seluruh baris dan menandai NIM duplikat sebelum disimpan ke tabel.
                </p>
              </div>

              <div className="shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  onChange={(e) => void handleExcelFileSelected(e)}
                  className="hidden"
                  id={`cadre-excel-upload-${mode}`}
                />
                <label
                  htmlFor={`cadre-excel-upload-${mode}`}
                  className={`px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors ${
                    isChecking ? "opacity-60 pointer-events-none" : ""
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isChecking ? "Memproses File..." : "Pilih File Excel"}</span>
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {/* INLINE DUPLICATE CHECKER & REPAIR PANEL ABOVE MAIN TABLE */}
      {stagingValidation && stagingRows.length > 0 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-amber-50/90 border-2 border-amber-300 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-amber-200 pb-3.5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-amber-950 font-bold text-sm">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                <span>
                  Ditemukan {issueRows.length} NIM Duplikat / Bermasalah dari {stagingRows.length} Baris
                </span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                Edit langsung NIM yang bermasalah di kolom di bawah atau hapus barisnya, lalu klik{" "}
                <strong>&ldquo;Cek Ulang &amp; Simpan ke Tabel&rdquo;</strong>. Baris yang sudah valid ({stagingRows.length - issueRows.length} NIM) ikut tersimpan saat tidak ada lagi duplikat.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {issueRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveAllIssueRows}
                  className="px-3.5 py-2 rounded-full bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors"
                >
                  Hapus Semua Duplikat ({issueRows.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setStagingRows([]);
                  setStagingValidation(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="px-3.5 py-2 rounded-full bg-white border border-amber-300 text-amber-950 hover:bg-amber-100 text-xs font-semibold transition-colors"
              >
                Batalkan
              </button>
              <button
                type="button"
                disabled={isChecking}
                onClick={() => void handleRecheckAndSaveStaging()}
                className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? "animate-spin" : ""}`} />
                <span>{isChecking ? "Mengecek Ulang..." : "Cek Ulang & Simpan ke Tabel"}</span>
              </button>
            </div>
          </div>

          {/* Issue Rows Inline Editor */}
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {stagingRows.map((row) => {
              const hasIssue = Boolean(row.issue);
              if (!hasIssue && stagingRows.length > 15) {
                return null;
              }
              return (
                <div
                  key={row.id}
                  className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                    hasIssue
                      ? "bg-white border-rose-200"
                      : "bg-emerald-50/70 border-emerald-200"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-surface-ivory border border-[#E9E1DC] text-wine-950 w-fit shrink-0">
                      Baris #{row.rowNumber}
                    </span>

                    <input
                      type="text"
                      value={row.nim}
                      onChange={(e) => handleStagingNimChange(row.id, e.target.value)}
                      className={`px-3 py-1.5 rounded-xl border font-mono text-xs w-full sm:w-52 focus:outline-none focus:ring-2 ${
                        hasIssue
                          ? "border-rose-300 bg-rose-50/30 text-wine-950 focus:ring-rose-200"
                          : "border-emerald-300 bg-white text-emerald-950 focus:ring-emerald-200"
                      }`}
                    />

                    {row.issue ? (
                      <span className="text-[11px] font-semibold text-rose-700 truncate">
                        • {row.issue.message}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Siap disimpan
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStagingDeleteRow(row.id)}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              );
            })}
            {stagingRows.length > 15 && stagingRows.length - issueRows.length > 0 && (
              <p className="text-[11px] text-amber-900 pt-1">
                + {stagingRows.length - issueRows.length} baris NIM lainnya sudah valid dan ikut tersimpan setelah baris duplikat di atas selesai diperbaiki.
              </p>
            )}
          </div>
        </div>
      )}

      {/* MAIN TABLE: DATABASE KADER LINKED TO PROFILES */}
      <div className="rounded-3xl bg-white border border-[#E9E1DC] shadow-xs overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#EFE7E2] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari NIM, nama kader, program studi, angkatan, atau e-KTA..."
              className="w-full pl-10 pr-4 py-2 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:border-brand-burgundy"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { key: "all", label: `Semua (${totalCount})` },
                { key: "verified", label: `Terverifikasi (${verifiedCount})` },
                { key: "unregistered", label: `Belum Daftar (${waitingCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition-colors ${
                  statusFilter === tab.key
                    ? "bg-brand-burgundy text-white"
                    : "bg-[#FCF8F6] text-wine-950 border border-[#E9E1DC] hover:bg-gold-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Responsive Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                <th className="py-3.5 px-4">NIM</th>
                <th className="py-3.5 px-4">Nama Lengkap</th>
                <th className="py-3.5 px-4">Program Studi</th>
                <th className="py-3.5 px-4">Angkatan</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">No. e-KTA (Otomatis)</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7E2] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-dark">
                    Memuat Database Kader...
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center space-y-1 text-neutral-dark">
                    <p className="font-semibold text-wine-950">
                      {entries.length === 0
                        ? "Belum ada NIM kader yang dimasukkan."
                        : "Tidak ada data kader yang sesuai dengan pencarian."}
                    </p>
                    {entries.length === 0 && (
                      <p className="text-[11px]">
                        Gunakan formulir Input NIM Manual atau Import Excel di atas untuk menambahkan daftar NIM kader resmi.
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const isEditing = editingRowId === entry.id;
                  const isVerified = entry.cadre_status === "verified";
                  const isWaitingEmail =
                    entry.account_linked && entry.account_status === "verification_pending";
                  const canQuickVerify =
                    canManage &&
                    entry.account_linked &&
                    Boolean(entry.matched_profile_id) &&
                    !isVerified &&
                    entry.account_status === "active";

                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-[#FCF8F6]/70 transition-colors"
                    >
                      {/* NIM (Inline Editable) */}
                      <td className="py-3.5 px-4 font-mono font-bold text-wine-950 whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingNimValue}
                              onChange={(e) => setEditingNimValue(e.target.value)}
                              className="px-2.5 py-1 rounded-lg border border-brand-burgundy bg-white text-xs font-mono w-36 focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={isSavingInline}
                              onClick={() => void handleSaveInlineNim(entry.id)}
                              className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                              title="Simpan NIM"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRowId(null)}
                              className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-dark"
                              title="Batal"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          entry.nim
                        )}
                      </td>

                      {/* Nama Lengkap (Auto from profiles) */}
                      <td className="py-3.5 px-4">
                        {entry.account_linked ? (
                          <div>
                            <strong className="text-wine-950 font-semibold block">
                              {entry.name || "-"}
                            </strong>
                            {entry.email && (
                              <span className="text-[11px] text-neutral-dark">
                                {entry.email}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="italic text-neutral-light">
                            Belum mendaftar akun
                          </span>
                        )}
                      </td>

                      {/* Program Studi */}
                      <td className="py-3.5 px-4 text-wine-950">
                        {entry.study_program || (
                          <span className="text-neutral-light">-</span>
                        )}
                      </td>

                      {/* Angkatan */}
                      <td className="py-3.5 px-4 font-mono text-wine-950">
                        {entry.batch_year || (
                          <span className="text-neutral-light">-</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isVerified ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Kader Terverifikasi
                          </span>
                        ) : isWaitingEmail ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                            <Clock className="w-3 h-3" />
                            Menunggu Verif Email
                          </span>
                        ) : entry.account_linked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold">
                            Terhubung ({entry.cadre_status})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-medium">
                            Menunggu Registrasi
                          </span>
                        )}
                      </td>

                      {/* No. e-KTA */}
                      <td className="py-3.5 px-4 font-mono text-brand-burgundy font-semibold whitespace-nowrap">
                        {entry.member_id || (
                          <span className="text-neutral-light font-normal">
                            Otomatis saat aktif
                          </span>
                        )}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canQuickVerify && (
                            <button
                              type="button"
                              disabled={isChecking}
                              onClick={() => void handleQuickVerifyLinked(entry)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              title="Verifikasi menjadi Kader + Terbitkan e-KTA"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Verifikasi</span>
                            </button>
                          )}

                          {entry.matched_profile_id && (
                            <Link
                              href={profileHref(entry.matched_profile_id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FCF8F6] hover:bg-gold-50 border border-[#E9E1DC] text-brand-burgundy text-[11px] font-semibold inline-flex items-center gap-1"
                              title="Lihat Rekam Jejak Kader"
                            >
                              <span>Profil</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}

                          {canManage && !isEditing && (
                            <>
                              <button
                                type="button"
                                onClick={() => startInlineEdit(entry)}
                                className="p-1.5 rounded-lg bg-white hover:bg-gold-50 border border-[#E9E1DC] text-wine-950"
                                title="Edit NIM"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(entry)}
                                className="p-1.5 rounded-lg bg-white hover:bg-rose-50 border border-[#E9E1DC] text-rose-700"
                                title="Hapus NIM"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Konfirmasi Hapus NIM */}
      <EditorialModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        badge="Konfirmasi Hapus NIM"
        title={`Hapus NIM ${deleteTarget?.nim || ""}?`}
        subtitle="Penghapusan data NIM dari Database Kader akan dicatat pada Log Audit Sistem."
        maxWidth="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
              className="px-5 py-2 rounded-full bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              {isDeleting ? "Menghapus..." : "Ya, Hapus NIM"}
            </button>
          </>
        }
      >
        <div className="space-y-2 text-xs text-neutral-dark">
          <p>
            Pastikan NIM <strong className="font-mono text-wine-950">{deleteTarget?.nim}</strong>{" "}
            memang salah input atau tidak valid.
          </p>
          {deleteTarget?.account_linked && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
              <strong>Perhatian:</strong> NIM ini sudah terhubung dengan akun{" "}
              <strong>{deleteTarget.name}</strong>. Menghapus entri ini hanya menghapus NIM dari daftar registry (tidak menghapus akun pengguna tersebut).
            </div>
          )}
        </div>
      </EditorialModal>
    </div>
  );
}
