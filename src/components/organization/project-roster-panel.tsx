"use client";

import { useMemo, useRef, useState } from "react";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import {
  getRosterTierLabel,
  sortProjectRosterByHierarchy,
  type RosterBatchIssue,
  type RosterBatchValidationResult,
} from "@/lib/project-roster";
import { EditorialModal } from "@/components/ui/editorial-modal";
import type { RosterMember, User } from "@/types/domain";
import {
  AlertTriangle,
  ArrowDownCircle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface StagingRosterRow {
  id: string;
  rowNumber: number;
  name: string;
  nim: string;
  role_title: string;
  issue?: RosterBatchIssue;
}

interface ProjectRosterPanelProps {
  projectId: string;
  projectRoster: RosterMember[];
  users: User[];
  canOperate: boolean;
  isOwnerKakom: boolean;
  onMembersUpserted: (members: RosterMember[]) => void;
  onMemberDeleted: (memberId: string) => void;
  onDemoteManager: (memberId: string, userId: string | null, memberName: string) => void;
  onFeedback: (msg: string) => void;
}

export function ProjectRosterPanel({
  projectId,
  projectRoster,
  users,
  canOperate,
  isOwnerKakom,
  onMembersUpserted,
  onMemberDeleted,
  onDemoteManager,
  onFeedback,
}: ProjectRosterPanelProps) {
  const [inputMode, setInputMode] = useState<"manual" | "excel">("manual");
  const [manualName, setManualName] = useState("");
  const [manualNim, setManualNim] = useState("");
  const [manualRole, setManualRole] = useState("Staff Acara");
  const [isChecking, setIsChecking] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Duplicate staging panel above main table (Database Kader style)
  const [stagingRows, setStagingRows] = useState<StagingRosterRow[]>([]);
  const [stagingValidation, setStagingValidation] =
    useState<RosterBatchValidationResult | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  // Edit existing member modal
  const [editingMember, setEditingMember] = useState<RosterMember | null>(null);
  const [editName, setEditName] = useState("");
  const [editNim, setEditNim] = useState("");
  const [editRole, setEditRole] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const sortedRoster = useMemo(() => {
    const ordered = sortProjectRosterByHierarchy(projectRoster);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.nim || "").toLowerCase().includes(q) ||
        m.role_title.toLowerCase().includes(q),
    );
  }, [projectRoster, searchQuery]);

  const applyValidationToStaging = (
    rows: Array<{ rowNumber: number; name: string; nim: string; role_title: string }>,
    validation: RosterBatchValidationResult,
  ) => {
    const issueByIndex = new Map<number, RosterBatchIssue>();
    for (const issue of validation.issues) {
      issueByIndex.set(issue.index, issue);
    }

    setStagingRows(
      rows.map((r, idx) => ({
        id: `rst-stg-${idx}-${r.rowNumber}`,
        rowNumber: r.rowNumber,
        name: r.name,
        nim: r.nim,
        role_title: r.role_title,
        issue: issueByIndex.get(idx),
      })),
    );
    setStagingValidation(validation);
  };

  const submitEntriesToServer = async (
    rowsToSubmit: Array<{ rowNumber: number; name: string; nim: string; role_title: string }>,
    fromManual = false,
  ) => {
    if (rowsToSubmit.length === 0) {
      setPanelError("Masukkan minimal 1 anggota panitia terlebih dahulu.");
      return;
    }

    setIsChecking(true);
    setPanelError(null);
    try {
      const res = await apiFetch<{
        saved: boolean;
        validation: RosterBatchValidationResult;
        members?: RosterMember[];
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/roster`, {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          entries: rowsToSubmit.map((r) => ({
            name: r.name,
            nim: r.nim,
            role_title: r.role_title,
          })),
          strictDuplicateCheck: true,
        },
      });

      if (!res.saved) {
        applyValidationToStaging(rowsToSubmit, res.validation);
        return;
      }

      setStagingRows([]);
      setStagingValidation(null);
      if (fromManual) {
        setManualName("");
        setManualNim("");
        setManualRole("Staff Acara");
      }
      if (fileInputRef.current) fileInputRef.current.value = "";

      if (res.members && res.members.length > 0) {
        onMembersUpserted(res.members);
      }
      onFeedback(
        `${res.members?.length ?? rowsToSubmit.length} anggota berhasil ditambahkan ke daftar roster panitia.`,
      );
    } catch (err) {
      setPanelError(
        err instanceof ClientApiError
          ? err.message
          : "Gagal memeriksa atau menyimpan anggota roster.",
      );
    } finally {
      setIsChecking(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canOperate) return;
    await submitEntriesToServer(
      [
        {
          rowNumber: 1,
          name: manualName.trim(),
          nim: manualNim.trim(),
          role_title: manualRole.trim(),
        },
      ],
      true,
    );
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsChecking(true);
    setPanelError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        `/api/v1/projects/${encodeURIComponent(projectId)}/roster/parse-excel`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        },
      );
      const json = (await response.json()) as {
        ok?: boolean;
        data?: {
          rows: Array<{ rowNumber: number; name: string; nim: string; role_title: string }>;
          validation: RosterBatchValidationResult;
        };
        error?: { message?: string };
      };

      if (!response.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || "Gagal membaca file Excel.");
      }

      const { rows, validation } = json.data;
      if (validation.valid) {
        await submitEntriesToServer(rows, false);
      } else {
        applyValidationToStaging(rows, validation);
      }
    } catch (err) {
      setPanelError(
        err instanceof Error
          ? err.message
          : "Gagal memproses file Excel roster panitia.",
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setIsChecking(false);
    }
  };

  const handleStagingChange = (
    rowId: string,
    field: "name" | "nim" | "role_title",
    value: string,
  ) => {
    setStagingRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [field]: value } : row)),
    );
  };

  const handleRemoveStagingRow = (rowId: string) => {
    setStagingRows((prev) => {
      const next = prev.filter((r) => r.id !== rowId);
      if (next.length === 0) {
        setStagingValidation(null);
      }
      return next;
    });
  };

  const handleRemoveAllIssueRows = () => {
    setStagingRows((prev) => {
      const next = prev.filter((r) => !r.issue);
      if (next.length === 0) {
        setStagingValidation(null);
      }
      return next;
    });
  };

  const handleRecheckAndSaveStaging = async () => {
    await submitEntriesToServer(
      stagingRows.map((r) => ({
        rowNumber: r.rowNumber,
        name: r.name,
        nim: r.nim,
        role_title: r.role_title,
      })),
      false,
    );
  };

  const openEditModal = (member: RosterMember) => {
    setEditingMember(member);
    setEditName(member.name);
    setEditNim(member.nim || "");
    setEditRole(member.role_title);
    setPanelError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !editName.trim()) return;
    setIsSavingEdit(true);
    setPanelError(null);
    try {
      const res = await apiFetch<{ member: RosterMember }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/roster/${encodeURIComponent(editingMember.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            name: editName.trim(),
            nim: editNim.trim() || null,
            role_title: editRole.trim() || "Anggota Tim",
          },
        },
      );
      onMembersUpserted([res.member]);
      setEditingMember(null);
      onFeedback(`Data anggota "${res.member.name}" berhasil diperbarui.`);
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : "Gagal memperbarui anggota roster.",
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteRow = async (member: RosterMember) => {
    if (!window.confirm(`Keluarkan "${member.name}" dari roster panitia proker ini?`)) {
      return;
    }
    try {
      await apiFetch(
        `/api/v1/projects/${encodeURIComponent(projectId)}/roster/${encodeURIComponent(member.id)}`,
        { method: "DELETE", skipGlobalMutationEvent: true },
      );
      onMemberDeleted(member.id);
      onFeedback(`${member.name} dihapus dari daftar roster panitia.`);
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : "Gagal menghapus anggota roster.",
      );
    }
  };

  const issueRows = stagingRows.filter((r) => Boolean(r.issue));

  return (
    <div className="space-y-5">
      {/* Input Panel (Manual + Excel + Template) */}
      {canOperate && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFE7E2] pb-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInputMode("manual")}
                className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                  inputMode === "manual"
                    ? "bg-brand-burgundy text-white shadow-xs"
                    : "bg-[#FCF8F6] text-wine-950 border border-[#E9E1DC] hover:bg-gold-50"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Input Manual</span>
              </button>

              <button
                type="button"
                onClick={() => setInputMode("excel")}
                className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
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
              href={`/api/v1/projects/${encodeURIComponent(projectId)}/roster/template`}
              download="Template-Roster-Panitia-HIPMI.xlsx"
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-gold-50 hover:bg-gold-100 border border-gold-300 text-brand-burgundy text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template Excel (.xlsx)</span>
            </a>
          </div>

          {panelError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{panelError}</span>
              </div>
              <button
                type="button"
                onClick={() => setPanelError(null)}
                className="text-[11px] font-semibold underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {inputMode === "manual" ? (
            <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950 block">
                    Nama Lengkap <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Contoh: Naufal Ramadhan"
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-wine-950 block">
                    NIM <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={manualNim}
                    onChange={(e) => setManualNim(e.target.value)}
                    placeholder="Contoh: 1301220001"
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs font-mono text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-wine-950 block">
                    Jabatan / Divisi <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={manualRole}
                    onChange={(e) => setManualRole(e.target.value)}
                    placeholder="Contoh: Ketua Pelaksana / Staff Acara"
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-neutral-dark">
                  Sistem otomatis memeriksa NIM ganda pada roster proker ini dan menyusun urutan dari jabatan tertinggi.
                </span>
                <button
                  type="submit"
                  disabled={
                    isChecking || !manualName.trim() || !manualNim.trim() || !manualRole.trim()
                  }
                  className="min-h-[40px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isChecking ? "Memeriksa NIM..." : "Cek & Tambah Anggota"}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#FCF8F6] border border-dashed border-brand-burgundy/30">
              <div className="space-y-1">
                <p className="text-xs font-bold text-wine-950">
                  Unggah File Excel (.xlsx) atau CSV Berisi Daftar Panitia
                </p>
                <p className="text-[11px] text-neutral-dark leading-relaxed">
                  Gunakan <strong>Download Template Excel</strong> (berisi kolom{" "}
                  <strong>Nama Lengkap</strong>, <strong>NIM</strong>, dan{" "}
                  <strong>Jabatan / Divisi</strong>). Sistem langsung memeriksa NIM ganda sebelum masuk ke tabel roster.
                </p>
              </div>

              <div className="shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  onChange={(e) => void handleExcelFileSelected(e)}
                  className="hidden"
                  id={`roster-excel-upload-${projectId}`}
                />
                <label
                  htmlFor={`roster-excel-upload-${projectId}`}
                  className={`min-h-[40px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors ${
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

      {/* INLINE DUPLICATE CHECKER & REPAIR PANEL ABOVE TABLE */}
      {stagingValidation && stagingRows.length > 0 && (
        <div className="p-5 sm:p-6 rounded-3xl bg-amber-50/90 border-2 border-amber-300 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-amber-200 pb-3.5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-amber-950 font-bold text-sm">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                <span>
                  Ditemukan {issueRows.length} NIM Duplikat / Baris Bermasalah dari {stagingRows.length} Baris
                </span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                Perbaiki langsung NIM atau data yang bermasalah di bawah ini atau hapus barisnya, lalu klik{" "}
                <strong>&ldquo;Cek Ulang &amp; Simpan ke Tabel&rdquo;</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {issueRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveAllIssueRows}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors"
                >
                  Hapus Baris Bermasalah ({issueRows.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setStagingRows([]);
                  setStagingValidation(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white border border-amber-300 text-amber-950 hover:bg-amber-100 text-xs font-semibold transition-colors"
              >
                Batalkan
              </button>
              <button
                type="button"
                disabled={isChecking || stagingRows.length === 0}
                onClick={() => void handleRecheckAndSaveStaging()}
                className="min-h-[36px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? "animate-spin" : ""}`} />
                <span>{isChecking ? "Mengecek Ulang..." : "Cek Ulang & Simpan ke Tabel"}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {stagingRows.map((row) => {
              const hasIssue = Boolean(row.issue);
              if (!hasIssue && stagingRows.length > 15) {
                return null;
              }
              return (
                <div
                  key={row.id}
                  className={`p-3 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs ${
                    hasIssue
                      ? "bg-white border-rose-200"
                      : "bg-emerald-50/70 border-emerald-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-surface-ivory border border-[#E9E1DC] text-wine-950 shrink-0">
                      Baris #{row.rowNumber}
                    </span>

                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) => handleStagingChange(row.id, "name", e.target.value)}
                      placeholder="Nama Lengkap"
                      className="px-2.5 py-1.5 rounded-xl border border-[#E9E1DC] bg-white text-xs text-wine-950 w-full sm:w-44 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={row.nim}
                      onChange={(e) => handleStagingChange(row.id, "nim", e.target.value)}
                      placeholder="NIM"
                      className={`px-2.5 py-1.5 rounded-xl border font-mono text-xs w-full sm:w-36 focus:outline-none ${
                        hasIssue
                          ? "border-rose-300 bg-rose-50/30 text-wine-950"
                          : "border-emerald-300 bg-white text-emerald-950"
                      }`}
                    />
                    <input
                      type="text"
                      value={row.role_title}
                      onChange={(e) => handleStagingChange(row.id, "role_title", e.target.value)}
                      placeholder="Jabatan / Divisi"
                      className="px-2.5 py-1.5 rounded-xl border border-[#E9E1DC] bg-white text-xs text-wine-950 w-full sm:w-44 focus:outline-none"
                    />

                    {row.issue ? (
                      <span className="text-[11px] font-semibold text-rose-700">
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
                    onClick={() => handleRemoveStagingRow(row.id)}
                    className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 self-end lg:self-center shrink-0"
                    title="Hapus baris ini"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ROSTER TABLE VIEW (Sorted from Highest Position) */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E9E1DC]">
          <div>
            <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-burgundy" />
              <span>Tim &amp; Roster Panitia ({projectRoster.length})</span>
            </h2>
            <p className="text-xs text-neutral-dark">
              Urutan tabel disusun otomatis dari jabatan tertinggi (Pengelola / Ketua Pelaksana → Sekretaris &amp; Bendahara → Koordinator → Staff).
            </p>
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-[#6B6260] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, NIM, atau jabatan..."
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20"
            />
          </div>
        </div>

        {sortedRoster.length > 0 ? (
          <div className="overflow-x-auto rounded-2xl border border-[#E7DDD5]">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5C5350] font-bold">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Nama Lengkap</th>
                  <th className="py-3 px-4">NIM</th>
                  <th className="py-3 px-4">Jabatan / Divisi</th>
                  <th className="py-3 px-4">Level &amp; Status</th>
                  {canOperate && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7E1] text-xs bg-white">
                {sortedRoster.map((member, index) => {
                  const matchedUser = member.user_id
                    ? users.find((u) => u.id === member.user_id)
                    : member.nim
                      ? users.find(
                          (u) =>
                            u.nim &&
                            u.nim.trim().toLowerCase() === member.nim!.trim().toLowerCase(),
                        )
                      : undefined;
                  const isVerifiedCadre =
                    member.is_cadre || matchedUser?.cadre_status === "verified";

                  return (
                    <tr key={member.id} className="hover:bg-[#FAF6F3]/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-[#6B6260]">{index + 1}</td>
                      <td className="py-3 px-4">
                        <div className="font-serif font-bold text-sm text-wine-950">
                          {member.name}
                        </div>
                        {matchedUser?.email && (
                          <div className="text-[11px] text-neutral-dark">
                            {matchedUser.email}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-wine-950 whitespace-nowrap">
                        {member.nim || <span className="text-[#6B6260] font-normal">Non-Akun</span>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-brand-burgundy">
                          {member.role_title}
                        </div>
                        <div className="text-[10px] font-mono text-[#6B6260]">
                          {getRosterTierLabel(member)}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full ${
                              member.access_level === "Manager"
                                ? "bg-brand-burgundy text-white"
                                : "bg-[#FAF6F3] border border-[#E2D7D0] text-wine-950"
                            }`}
                          >
                            {member.access_level === "Manager" ? "Pengelola" : "Anggota Tim"}
                          </span>
                          {isVerifiedCadre && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                              <UserCheck className="w-3 h-3" /> Kader
                            </span>
                          )}
                        </div>
                      </td>
                      {canOperate && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="min-h-[34px] px-3 py-1 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            {isOwnerKakom && member.access_level === "Manager" && (
                              <button
                                type="button"
                                onClick={() =>
                                  onDemoteManager(member.id, member.user_id ?? null, member.name)
                                }
                                className="min-h-[34px] px-3 py-1 rounded-full bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                              >
                                <ArrowDownCircle className="w-3.5 h-3.5" />
                                <span>Turunkan</span>
                              </button>
                            )}
                            {member.access_level !== "Manager" && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteRow(member)}
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 transition-colors"
                                title="Hapus anggota"
                                aria-label={`Hapus ${member.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
            {searchQuery.trim()
              ? "Tidak ada anggota roster yang cocok dengan kata kunci pencarian."
              : "Belum ada anggota roster yang tercatat untuk program kerja ini."}
          </p>
        )}
      </div>

      {/* Modal Edit Anggota Panitia */}
      <EditorialModal
        isOpen={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        badge="Tim & Roster Panitia"
        title="Edit Anggota Panitia"
        subtitle="Perbarui nama lengkap, NIM, atau jabatan divisi kepanitiaan."
        maxWidth="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingEdit}
              form="edit-roster-member-form"
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              {isSavingEdit ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </>
        }
      >
        <form id="edit-roster-member-form" onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Nama Lengkap <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">NIM</label>
            <input
              type="text"
              value={editNim}
              onChange={(e) => setEditNim(e.target.value)}
              placeholder="1301220xxx"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950 font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Jabatan / Divisi Kepanitiaan <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
