"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFinanceTxFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import {
  createEmptyRoleAmounts,
  DUES_ROLE_KEYS,
  DUES_ROLE_ORDER,
  getDuesRoleLabel,
} from "@/lib/dues-roles";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { ModalPortal } from "@/components/ui/modal-portal";
import { DateTime24Input } from "@/components/ui/time-24-input";
import type {
  CabinetDuesConfig,
  CabinetDuesOfficerRow,
  CabinetDuesTerm,
  DuesPaymentEffectiveStatus,
  DuesRoleKey,
} from "@/types/domain";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Info,
  Plus,
  QrCode,
  Search,
  Settings2,
  Trash2,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

interface BendumDuesResponse {
  eligible: boolean;
  can_manage: boolean;
  config: CabinetDuesConfig | null;
  terms: CabinetDuesTerm[];
  officers: Array<{
    user_id: string;
    name: string;
    email: string;
    phone: string;
    base_role: DuesRoleKey;
    position_title: string;
  }>;
  rows_by_term_id: Record<string, CabinetDuesOfficerRow[]>;
}

interface TermDraft {
  term_number: number;
  title: string;
  due_local: string; // YYYY-MM-DDTHH:mm (WIB)
  role_amounts: Record<DuesRoleKey, number>;
}

function formatRp(val: number): string {
  return `Rp ${Number(val || 0).toLocaleString("id-ID")}`;
}

function formatDueWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timePart = d.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${datePart} • ${timePart} WIB`;
}

function toWibLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .formatToParts(d)
    .reduce<Record<string, string>>((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});
  const hour = parts.hour === "24" ? "00" : parts.hour || "23";
  return `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute || "59"}`;
}

function defaultDueLocalForTerm(termNum: number): string {
  const base = new Date();
  base.setMonth(base.getMonth() + termNum * 2);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const day = "28";
  return `${y}-${m}-${day}T23:59`;
}

function csvCell(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

const STATUS_LABEL_MAP: Record<DuesPaymentEffectiveStatus, { label: string; cls: string }> = {
  approved: {
    label: "Lunas (ACC)",
    cls: "bg-emerald-50 text-emerald-900 border-emerald-200",
  },
  pending_review: {
    label: "Menunggu Review",
    cls: "bg-amber-50 text-amber-900 border-amber-200",
  },
  rejected: {
    label: "Ditolak",
    cls: "bg-rose-50 text-rose-900 border-rose-200",
  },
  overdue: {
    label: "Melewati Batas Waktu",
    cls: "bg-orange-50 text-orange-900 border-orange-200",
  },
  unpaid: {
    label: "Belum Bayar",
    cls: "bg-stone-100 text-stone-800 border-stone-200",
  },
};

export default function BendumDuesManagementPage() {
  const { activeCabinet, patchPayload, refreshMeOnly } = useAppData();

  const [duesData, setDuesData] = useState<BendumDuesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [activeTermId, setActiveTermId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending_review" | "unpaid_all" | "approved" | "rejected" | "overdue"
  >("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Modals
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [qrisModalOpen, setQrisModalOpen] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);

  // QRIS form
  const [qrisKeyDraft, setQrisKeyDraft] = useState<string>("");
  const [qrisPreviewDraft, setQrisPreviewDraft] = useState<string | null>(null);
  const [paymentNoteDraft, setPaymentNoteDraft] = useState("");
  const [qrisSaving, setQrisSaving] = useState(false);

  // Annual & Terms Setup form (Opsi A)
  const [annualDraft, setAnnualDraft] = useState<Record<DuesRoleKey, number>>(
    createEmptyRoleAmounts(),
  );
  const [termsDraft, setTermsDraft] = useState<TermDraft[]>([]);
  const [setupSaving, setSetupSaving] = useState(false);

  // Verification / Proof preview / Reject reason
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<CabinetDuesOfficerRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [proofLoadingId, setProofLoadingId] = useState<string | null>(null);
  const [proofModal, setProofModal] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);

  const loadBendumDues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<BendumDuesResponse>("/api/v1/finance/dues?mode=admin");
      setDuesData(res);
      setActiveTermId((prev) => {
        if (prev && res.terms.some((t) => t.id === prev)) return prev;
        return res.terms[0]?.id ?? "";
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat data kas pengurus.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBendumDues();
  }, [loadBendumDues]);

  useEffect(() => {
    if (!infoModalOpen && !qrisModalOpen && !setupModalOpen && !rejectTarget && !proofModal) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInfoModalOpen(false);
        setQrisModalOpen(false);
        setSetupModalOpen(false);
        setRejectTarget(null);
        setProofModal(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [infoModalOpen, qrisModalOpen, setupModalOpen, rejectTarget, proofModal]);

  const openQrisModal = () => {
    setQrisKeyDraft(duesData?.config?.qris_image_key || "");
    setQrisPreviewDraft(duesData?.config?.qris_image_url || null);
    setPaymentNoteDraft(duesData?.config?.payment_note || "");
    setQrisModalOpen(true);
  };

  const openSetupModal = () => {
    const cfg = duesData?.config;
    setAnnualDraft(
      cfg ? { ...cfg.annual_amounts } : createEmptyRoleAmounts(),
    );
    const existingTerms = duesData?.terms ?? [];
    if (existingTerms.length > 0) {
      setTermsDraft(
        existingTerms.map((t) => ({
          term_number: t.term_number,
          title: t.title,
          due_local: toWibLocalInput(t.due_at),
          role_amounts: { ...t.role_amounts },
        })),
      );
    } else {
      setTermsDraft([
        {
          term_number: 1,
          title: "Termin 1",
          due_local: defaultDueLocalForTerm(1),
          role_amounts: createEmptyRoleAmounts(),
        },
        {
          term_number: 2,
          title: "Termin 2",
          due_local: defaultDueLocalForTerm(2),
          role_amounts: createEmptyRoleAmounts(),
        },
        {
          term_number: 3,
          title: "Termin 3",
          due_local: defaultDueLocalForTerm(3),
          role_amounts: createEmptyRoleAmounts(),
        },
      ]);
    }
    setSetupModalOpen(true);
  };

  const handleSaveQris = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrisSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ config: CabinetDuesConfig }>("/api/v1/finance/dues", {
        method: "PUT",
        skipGlobalMutationEvent: true,
        body: {
          qris_image_key: qrisKeyDraft || null,
          payment_note: paymentNoteDraft,
        },
      });
      setDuesData((prev) => (prev ? { ...prev, config: res.config } : prev));
      setQrisModalOpen(false);
      setFeedbackMsg(
        "QRIS Bendum & catatan transfer berhasil disimpan dan langsung tampil di menu Bayar Disini pengurus.",
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan QRIS Bendum.");
    } finally {
      setQrisSaving(false);
    }
  };

  const handleSplitAnnualEvenly = () => {
    if (termsDraft.length === 0) return;
    const count = termsDraft.length;
    setTermsDraft((prev) =>
      prev.map((term, idx) => {
        const splitAmounts = createEmptyRoleAmounts();
        for (const roleKey of DUES_ROLE_KEYS) {
          const annual = annualDraft[roleKey] || 0;
          const base = Math.floor(annual / count);
          const remainder = annual - base * count;
          splitAmounts[roleKey] = idx === count - 1 ? base + remainder : base;
        }
        return { ...term, role_amounts: splitAmounts };
      }),
    );
  };

  const handleSaveSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const t of termsDraft) {
      if (!t.due_local) {
        setErrorMsg(`Tanggal & jam batas pembayaran untuk ${t.title} wajib diisi.`);
        return;
      }
    }
    setSetupSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/v1/finance/dues/terms", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          annual_amounts: annualDraft,
          terms: termsDraft.map((t) => ({
            term_number: t.term_number,
            title: t.title.trim() || `Termin ${t.term_number}`,
            due_at: `${t.due_local}:00+07:00`,
            role_amounts: t.role_amounts,
          })),
        },
      });
      setSetupModalOpen(false);
      setFeedbackMsg("Tarif kas tahunan dan jadwal termin berhasil disimpan.");
      await loadBendumDues();
      await refreshMeOnly();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan kas & termin.",
      );
    } finally {
      setSetupSaving(false);
    }
  };

  const handleOpenProof = async (row: CabinetDuesOfficerRow) => {
    const key = row.payment?.proof_object_key;
    if (!key) return;
    setProofLoadingId(row.user_id);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(key)}`,
      );
      setProofModal({
        title: `Bukti Bayar • ${row.name}`,
        subtitle: `${row.position_title} • ${formatRp(row.expected_amount)}`,
        url: res.downloadUrl,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat preview bukti.");
    } finally {
      setProofLoadingId(null);
    }
  };

  const handleApprove = async (row: CabinetDuesOfficerRow) => {
    if (!row.payment) return;
    setBusyPaymentId(row.payment.id);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await apiFetch<{
        payment: NonNullable<CabinetDuesOfficerRow["payment"]>;
        transaction: Record<string, unknown> | null;
      }>(`/api/v1/finance/dues/payments/${encodeURIComponent(row.payment.id)}`, {
        method: "PATCH",
        skipGlobalMutationEvent: true,
        body: { action: "approve" },
      });

      if (res.transaction) {
        patchPayload((prev) => ({
          ...prev,
          transactions: upsertEntityInSlice(
            prev.transactions,
            normalizeFinanceTxFromApi(res.transaction!),
            "prepend",
          ),
        }));
      }

      setFeedbackMsg(
        `Pembayaran ${row.name} (${row.position_title}) sebesar ${formatRp(row.expected_amount)} di-ACC & otomatis tercatat di Buku Kas Kabinet.`,
      );
      await loadBendumDues();
      await refreshMeOnly();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyetujui pembayaran.");
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget?.payment || rejectReason.trim().length < 3) return;
    setBusyPaymentId(rejectTarget.payment.id);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/v1/finance/dues/payments/${encodeURIComponent(rejectTarget.payment.id)}`, {
        method: "PATCH",
        skipGlobalMutationEvent: true,
        body: {
          action: "reject",
          rejection_reason: rejectReason.trim(),
        },
      });
      const targetName = rejectTarget.name;
      setRejectTarget(null);
      setRejectReason("");
      setFeedbackMsg(
        `Bukti bayar ${targetName} ditolak, file lama dihapus, dan pengurus diminta mengunggah kembali bukti yang sesuai.`,
      );
      await loadBendumDues();
      await refreshMeOnly();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menolak bukti pembayaran.");
    } finally {
      setBusyPaymentId(null);
    }
  };

  const terms = useMemo(() => duesData?.terms ?? [], [duesData?.terms]);
  const activeTerm = useMemo(
    () => terms.find((t) => t.id === activeTermId) ?? terms[0] ?? null,
    [terms, activeTermId],
  );
  const activeRows = useMemo(
    () => (activeTerm ? duesData?.rows_by_term_id[activeTerm.id] ?? [] : []),
    [duesData?.rows_by_term_id, activeTerm],
  );

  // Totals across all terms for KPI 1
  const totalCollectedAllTerms = useMemo(() => {
    let sum = 0;
    for (const t of terms) {
      const rows = duesData?.rows_by_term_id[t.id] ?? [];
      for (const r of rows) {
        if (r.payment?.status === "approved") {
          sum += r.payment.paid_amount > 0 ? r.payment.paid_amount : r.expected_amount;
        }
      }
    }
    return sum;
  }, [duesData?.rows_by_term_id, terms]);

  const totalPendingAllTerms = useMemo(() => {
    let count = 0;
    for (const t of terms) {
      const rows = duesData?.rows_by_term_id[t.id] ?? [];
      for (const r of rows) {
        if (r.payment?.status === "pending_review") count += 1;
      }
    }
    return count;
  }, [duesData?.rows_by_term_id, terms]);

  const activeTermStats = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let unpaidOrLate = 0;
    let collected = 0;
    let target = 0;
    for (const r of activeRows) {
      target += r.expected_amount;
      if (r.effective_status === "approved") {
        approved += 1;
        collected += r.payment?.paid_amount || r.expected_amount;
      } else if (r.effective_status === "pending_review") {
        pending += 1;
      } else {
        unpaidOrLate += 1;
      }
    }
    return { approved, pending, unpaidOrLate, collected, target };
  }, [activeRows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (statusFilter === "pending_review" && row.effective_status !== "pending_review") {
        return false;
      }
      if (
        statusFilter === "unpaid_all" &&
        row.effective_status !== "unpaid" &&
        row.effective_status !== "overdue"
      ) {
        return false;
      }
      if (statusFilter === "approved" && row.effective_status !== "approved") {
        return false;
      }
      if (statusFilter === "rejected" && row.effective_status !== "rejected") {
        return false;
      }
      if (statusFilter === "overdue" && !row.is_late) {
        return false;
      }
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q) ||
        row.position_title.toLowerCase().includes(q) ||
        getDuesRoleLabel(row.base_role).toLowerCase().includes(q)
      );
    });
  }, [activeRows, statusFilter, searchTerm]);

  const allocatedByRole = useMemo(() => {
    const map = createEmptyRoleAmounts();
    for (const t of termsDraft) {
      for (const k of DUES_ROLE_KEYS) {
        map[k] += Number(t.role_amounts[k] || 0);
      }
    }
    return map;
  }, [termsDraft]);

  const handleExportActiveTermCsv = () => {
    if (!activeTerm) return;
    const headers = [
      "Nama Pengurus",
      "Email",
      "No HP",
      "Jabatan",
      "Role",
      `Total ${activeTerm.title} (Rp)`,
      "Status Pembayaran",
      "Terlambat",
      "Catatan Penolakan",
    ];
    const rows = filteredRows.map((r) =>
      [
        r.name,
        r.email,
        r.phone,
        r.position_title,
        getDuesRoleLabel(r.base_role),
        r.expected_amount,
        STATUS_LABEL_MAP[r.effective_status].label,
        r.is_late ? "Ya" : "Tidak",
        r.payment?.rejection_reason || "-",
      ]
        .map(csvCell)
        .join(","),
    );
    const csv = `\uFEFF${[headers.map(csvCell).join(","), ...rows].join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Kas-Pengurus-${activeTerm.title.replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canManage = Boolean(duesData?.can_manage);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/organization/finance"
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Buku Kas Kabinet</span>
          </Link>
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            Kas Pengurus Kabinet
          </h1>
          <p className="text-xs sm:text-sm text-[#5E524E] max-w-2xl leading-relaxed">
            Atur kas tahunan per 8 role, jadwal termin, QRIS resmi Bendum, dan verifikasi pembayaran seluruh pengurus kabinet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setInfoModalOpen(true)}
            className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Info Total Kas / Role</span>
          </button>

          {canManage && (
            <>
              <button
                type="button"
                onClick={openQrisModal}
                className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#7A4B18]" />
                <span>Set QRIS Bendum</span>
              </button>
              <button
                type="button"
                onClick={openSetupModal}
                className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Atur Kas Tahunan &amp; Termin</span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
        <div className="col-span-2 md:col-span-1 p-3.5 sm:p-4 rounded-xl bg-[#26090E] text-white border border-[#E8B577]/40 space-y-1">
          <div className="flex items-center justify-between text-[#E8B577]">
            <span className="text-[11px] font-semibold">Total Kas Pengurus (ACC)</span>
            <Wallet className="w-4 h-4 shrink-0" />
          </div>
          <strong className="font-serif text-lg sm:text-2xl font-bold tabular-nums block">
            {formatRp(totalCollectedAllTerms)}
          </strong>
          <span className="text-[11px] text-white/80 block">
            Otomatis masuk Buku Kas Kabinet saat ACC
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold truncate">
              {activeTerm ? `Status ${activeTerm.title}` : "Pengurus Terdaftar"}
            </span>
            <Users className="w-4 h-4 text-brand-burgundy shrink-0" />
          </div>
          <strong className="font-serif text-base sm:text-xl font-bold text-wine-950 tabular-nums block">
            {activeTerm
              ? `${activeTermStats.approved} / ${activeRows.length} Lunas`
              : `${duesData?.officers.length ?? 0} Pengurus`}
          </strong>
          <span className="text-[11px] text-[#5E524E] tabular-nums block truncate">
            {activeTerm
              ? `Terkumpul ${formatRp(activeTermStats.collected)} dari ${formatRp(activeTermStats.target)}`
              : "Belum ada termin dibuat"}
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-1">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold truncate">Antrean Review &amp; QRIS</span>
            <QrCode className="w-4 h-4 text-[#7A4B18] shrink-0" />
          </div>
          <strong className="font-serif text-base sm:text-xl font-bold text-wine-950 tabular-nums block">
            {totalPendingAllTerms} Menunggu Review
          </strong>
          <span className="text-[11px] text-[#5E524E] block truncate">
            QRIS Bendum:{" "}
            <strong className={duesData?.config?.qris_image_url ? "text-emerald-800" : "text-amber-800"}>
              {duesData?.config?.qris_image_url ? "Sudah Terpasang" : "Belum Diatur"}
            </strong>
          </span>
        </div>
      </div>

      {/* Empty Setup State */}
      {!loading && terms.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white border border-[#E9E1DC] text-center space-y-3">
          <strong className="font-serif text-lg text-wine-950 block">
            Jadwal Termin Kas Pengurus Belum Diatur
          </strong>
          <p className="text-xs text-[#5E524E] max-w-lg mx-auto">
            Saat ini terdapat <strong>{duesData?.officers.length ?? 0} pengurus aktif</strong> di kabinet. Atur nominal kas tahunan per role dan jadwal Termin 1, 2, 3 terlebih dahulu agar seluruh pengurus langsung muncul di tiap tab termin.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={openSetupModal}
              className="min-h-[40px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Atur Kas Tahunan &amp; Termin Sekarang</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Sticky Term Navigation & Filters */}
          <div className="sticky top-14 lg:top-[68px] z-20 p-3 rounded-xl bg-[#FFFDFB] border border-[#E6DCD6] space-y-2.5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {terms.map((t) => {
                  const rows = duesData?.rows_by_term_id[t.id] ?? [];
                  const pendingCnt = rows.filter(
                    (r) => r.effective_status === "pending_review",
                  ).length;
                  const isActive = activeTerm?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTermId(t.id)}
                      className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? "bg-brand-burgundy text-white"
                          : "bg-[#FCF8F6] text-wine-950 hover:bg-[#F5EBE5]"
                      }`}
                    >
                      <span>{t.title}</span>
                      {pendingCnt > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            isActive
                              ? "bg-white text-brand-burgundy"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {pendingCnt}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeTerm && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-3 py-1.5 rounded-full bg-[#FAF4F0] border border-[#E9E1DC] text-wine-950 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand-burgundy" />
                    <span>Batas: {formatDueWib(activeTerm.due_at)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleExportActiveTermCsv}
                    disabled={filteredRows.length === 0}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-brand-burgundy" />
                    <span>Export CSV</span>
                  </button>
                </div>
              )}
            </div>

            {/* Filter & Search */}
            <div className="flex flex-col lg:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#5E524E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari nama pengurus, email, no HP, atau jabatan..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `Semua (${activeRows.length})` },
                    {
                      id: "pending_review",
                      label: `Review (${activeTermStats.pending})`,
                    },
                    {
                      id: "unpaid_all",
                      label: `Belum Bayar (${activeRows.filter((r) => r.effective_status === "unpaid" || r.effective_status === "overdue").length})`,
                    },
                    { id: "approved", label: `Lunas (${activeTermStats.approved})` },
                    {
                      id: "rejected",
                      label: `Ditolak (${activeRows.filter((r) => r.effective_status === "rejected").length})`,
                    },
                    {
                      id: "overdue",
                      label: `Terlambat (${activeRows.filter((r) => r.is_late).length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      statusFilter === f.id
                        ? "bg-wine-950 text-white"
                        : "bg-[#FCF8F6] text-[#5E524E] hover:text-wine-950"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* All Officers Table per Termin */}
          <section className="rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[980px]">
                <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[11px] font-mono uppercase tracking-wider text-[#5E524E]">
                  <tr>
                    <th className="py-3.5 px-4">Nama</th>
                    <th className="py-3.5 px-4">Email</th>
                    <th className="py-3.5 px-4">No HP</th>
                    <th className="py-3.5 px-4">Jabatan</th>
                    <th className="py-3.5 px-4 text-right">
                      Total {activeTerm?.title || "Termin"}
                    </th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-center">Bukti Bayar</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                  {loading && filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#5E524E]">
                        Memuat daftar pengurus kabinet...
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#5E524E]">
                        Tidak ada pengurus yang cocok dengan filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const badge = STATUS_LABEL_MAP[row.effective_status];
                      const hasProof = Boolean(row.payment?.proof_object_key);
                      const isReviewable =
                        row.payment?.status === "pending_review" && hasProof;
                      return (
                        <tr key={row.user_id} className="hover:bg-[#FCF8F6]/70">
                          <td className="py-3.5 px-4 font-semibold text-wine-950">
                            {row.name}
                          </td>
                          <td className="py-3.5 px-4 text-[#5E524E] font-mono text-[11px]">
                            {row.email}
                          </td>
                          <td className="py-3.5 px-4 text-[#5E524E] font-mono text-[11px] whitespace-nowrap">
                            {row.phone}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-wine-950 block">
                              {row.position_title}
                            </span>
                            <span className="text-[11px] text-[#5E524E]">
                              {getDuesRoleLabel(row.base_role)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-wine-950 tabular-nums whitespace-nowrap">
                            {formatRp(row.expected_amount)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                              {row.is_late && row.effective_status !== "overdue" && (
                                <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-900 border border-orange-200 text-[10px] font-semibold">
                                  Terlambat
                                </span>
                              )}
                            </div>
                            {row.effective_status === "rejected" &&
                              row.payment?.rejection_reason && (
                                <span className="text-[11px] text-rose-800 block mt-1 max-w-[200px]">
                                  Alasan: {row.payment.rejection_reason}
                                </span>
                              )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {hasProof ? (
                              <button
                                type="button"
                                onClick={() => void handleOpenProof(row)}
                                disabled={proofLoadingId === row.user_id}
                                className="min-h-[32px] px-3 py-1 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-brand-burgundy" />
                                <span>
                                  {proofLoadingId === row.user_id
                                    ? "Memuat..."
                                    : "Lihat Bukti"}
                                </span>
                              </button>
                            ) : (
                              <span className="text-[#5E524E]">-</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {isReviewable && canManage && row.payment ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyPaymentId === row.payment.id}
                                  onClick={() => void handleApprove(row)}
                                  className="min-h-[32px] px-3 py-1 rounded-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>ACC</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyPaymentId === row.payment.id}
                                  onClick={() => {
                                    setRejectTarget(row);
                                    setRejectReason("");
                                  }}
                                  className="min-h-[32px] px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 text-rose-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Tolak</span>
                                </button>
                              </div>
                            ) : row.effective_status === "approved" ? (
                              <span className="text-[11px] font-semibold text-emerald-800">
                                Masuk Kas Kabinet
                              </span>
                            ) : (
                              <span className="text-[#5E524E]">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Modal: Info Total Kas Tahunan per Role */}
      {infoModalOpen && (
        <ModalPortal isOpen={infoModalOpen} onClose={() => setInfoModalOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bendum-dues-info-title"
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setInfoModalOpen(false)}
          >
            <div
              className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-start justify-between gap-2">
              <div>
                <h2
                  id="bendum-dues-info-title"
                  className="font-serif text-lg font-bold text-wine-950"
                >
                  Informasi Total Kas Tahunan &amp; Pecahan Termin per Role
                </h2>
                <p className="text-xs text-[#5E524E]">
                  Sekum mencakup Wasekum, dan Bendum mencakup Wabendum.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal informasi"
                onClick={() => setInfoModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-x-auto max-h-[70vh]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] text-[11px] font-mono uppercase text-[#5E524E]">
                  <tr>
                    <th className="py-3 px-4">Jabatan / Role</th>
                    <th className="py-3 px-3 text-center">Jml Pengurus</th>
                    <th className="py-3 px-4 text-right">Target 1 Tahun</th>
                    {terms.map((t) => (
                      <th key={t.id} className="py-3 px-3 text-right whitespace-nowrap">
                        {t.title}
                      </th>
                    ))}
                    <th className="py-3 px-4 text-right">Jumlah Termin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E1DC]/70">
                  {DUES_ROLE_ORDER.map((r) => {
                    const annual = duesData?.config?.annual_amounts[r.key] ?? 0;
                    const termSum = terms.reduce(
                      (s, t) => s + Number(t.role_amounts[r.key] || 0),
                      0,
                    );
                    const memberCount = (duesData?.officers ?? []).filter(
                      (o) => o.base_role === r.key,
                    ).length;
                    const matches = annual === termSum;
                    return (
                      <tr key={r.key}>
                        <td className="py-3 px-4 font-semibold text-wine-950">
                          {r.label}
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-[#5E524E]">
                          {memberCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-brand-burgundy tabular-nums">
                          {formatRp(annual)}
                        </td>
                        {terms.map((t) => (
                          <td
                            key={t.id}
                            className="py-3 px-3 text-right font-mono text-wine-950 tabular-nums"
                          >
                            {formatRp(t.role_amounts[r.key] ?? 0)}
                          </td>
                        ))}
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span
                            className={`font-bold ${
                              matches ? "text-emerald-800" : "text-amber-800"
                            }`}
                          >
                            {formatRp(termSum)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Set QRIS Bendum */}
      {qrisModalOpen && (
        <ModalPortal isOpen={qrisModalOpen} onClose={() => setQrisModalOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="set-qris-modal-title"
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setQrisModalOpen(false)}
          >
            <form
              onSubmit={handleSaveQris}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-center justify-between gap-2">
              <h2 id="set-qris-modal-title" className="font-serif text-lg font-bold text-wine-950">
                Set QRIS Bendum (Tampil di Menu &ldquo;Bayar Disini&rdquo;)
              </h2>
              <button
                type="button"
                aria-label="Tutup modal QRIS"
                onClick={() => setQrisModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
              <FileUploadField
                category="dues_qris"
                entityId={activeCabinet?.id || "cabinet"}
                value={qrisKeyDraft}
                previewUrl={qrisPreviewDraft}
                preserveSharpness={true}
                onUploaded={(res) => {
                  setQrisKeyDraft(res.objectKey);
                  setQrisPreviewDraft(res.publicUrl);
                }}
                onClear={() => {
                  setQrisKeyDraft("");
                  setQrisPreviewDraft(null);
                }}
                label="Gambar QRIS Kas Pengurus"
                helperText="Maksimal input 5 MB (kompres otomatis ≤ 1 MB). Ditampilkan langsung di halaman kas setiap pengurus."
              />

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-wine-950 block">
                  Catatan Transfer / Rekening Alternatif (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={paymentNoteDraft}
                  onChange={(e) => setPaymentNoteDraft(e.target.value)}
                  placeholder="Misal: BCA 1234567890 a.n. Bendahara HIPMI PT Telkom"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#FAF4F0] border-t border-[#E9E1DC] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setQrisModalOpen(false)}
                className="px-4 py-2 rounded-full bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={qrisSaving}
                className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {qrisSaving ? "Menyimpan..." : "Simpan QRIS Bendum"}
              </button>
            </div>
          </form>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Atur Kas Tahunan & Termin 1/2/3 (Opsi A) */}
      {setupModalOpen && (
        <ModalPortal isOpen={setupModalOpen} onClose={() => setSetupModalOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="setup-dues-modal-title"
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setSetupModalOpen(false)}
          >
            <form
              onSubmit={handleSaveSetup}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-5xl rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden flex flex-col max-h-[90dvh]"
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-start justify-between gap-2 shrink-0">
              <div>
                <h2
                  id="setup-dues-modal-title"
                  className="font-serif text-lg font-bold text-wine-950"
                >
                  Atur Kas Tahunan per Role &amp; Pembagian Termin
                </h2>
                <p className="text-xs text-[#5E524E]">
                  Isi nominal kas setahun untuk 8 role, lalu pecah ke Termin 1, Termin 2, Termin 3 (atau lebih) beserta tanggal &amp; jam jatuh tempo.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup pengaturan kas"
                onClick={() => setSetupModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-6 overflow-y-auto flex-1">
              {/* Step 1: Target 1 Tahun per 8 Role */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-base font-bold text-wine-950">
                    1. Total Kas Pengurus per Tahun (8 Role)
                  </h3>
                  <button
                    type="button"
                    onClick={handleSplitAnnualEvenly}
                    className="px-3.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-brand-burgundy cursor-pointer"
                  >
                    Bagi Rata Otomatis ke {termsDraft.length} Termin
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {DUES_ROLE_ORDER.map((r) => {
                    const annual = annualDraft[r.key] || 0;
                    const allocated = allocatedByRole[r.key] || 0;
                    const diff = annual - allocated;
                    return (
                      <div
                        key={r.key}
                        className="p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1.5"
                      >
                        <label className="text-[11px] font-semibold text-wine-950 block">
                          {r.label}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={annual}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value || 0));
                            setAnnualDraft((prev) => ({ ...prev, [r.key]: v }));
                          }}
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#E9E1DC] font-mono text-xs text-wine-950"
                        />
                        <span
                          className={`text-[10px] font-mono block ${
                            diff === 0
                              ? "text-emerald-800"
                              : diff > 0
                                ? "text-amber-800"
                                : "text-rose-800"
                          }`}
                        >
                          {diff === 0
                            ? "Pas sesuai termin"
                            : diff > 0
                              ? `Belum dibagi: ${formatRp(diff)}`
                              : `Lebih ${formatRp(Math.abs(diff))}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Termin 1, 2, 3 */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-base font-bold text-wine-950">
                    2. Pengaturan Termin &amp; Batas Tanggal/Waktu
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const nextNum =
                        termsDraft.reduce((m, t) => Math.max(m, t.term_number), 0) + 1;
                      if (nextNum > 12) return;
                      setTermsDraft((prev) => [
                        ...prev,
                        {
                          term_number: nextNum,
                          title: `Termin ${nextNum}`,
                          due_local: defaultDueLocalForTerm(nextNum),
                          role_amounts: createEmptyRoleAmounts(),
                        },
                      ]);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-brand-burgundy" />
                    <span>Tambah Termin</span>
                  </button>
                </div>

                {termsDraft.map((term, idx) => (
                  <div
                    key={term.term_number}
                    className="p-4 rounded-xl bg-[#FAF4F0] border border-[#E9E1DC] space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-wine-950 block">
                            Nama Termin #{term.term_number}
                          </label>
                          <input
                            type="text"
                            required
                            value={term.title}
                            onChange={(e) => {
                              const val = e.target.value;
                              setTermsDraft((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, title: val } : it,
                                ),
                              );
                            }}
                            className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-wine-950 block">
                            Batas Pembayaran (Tanggal, Bulan &amp; Jam WIB)
                          </label>
                          <DateTime24Input
                            required
                            value={term.due_local}
                            onChange={(val) => {
                              setTermsDraft((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, due_local: val } : it,
                                ),
                              );
                            }}
                          />
                        </div>
                      </div>

                      {termsDraft.length > 1 && idx === termsDraft.length - 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTermsDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer self-start sm:self-end"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {DUES_ROLE_ORDER.map((r) => (
                        <div key={r.key} className="space-y-1">
                          <label className="text-[11px] text-[#5E524E] block truncate">
                            {r.shortLabel}
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={term.role_amounts[r.key] || 0}
                            onChange={(e) => {
                              const v = Math.max(0, Number(e.target.value || 0));
                              setTermsDraft((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        role_amounts: {
                                          ...it.role_amounts,
                                          [r.key]: v,
                                        },
                                      }
                                    : it,
                                ),
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E9E1DC] font-mono text-xs text-wine-950"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#FAF4F0] border-t border-[#E9E1DC] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSetupModalOpen(false)}
                className="px-4 py-2 rounded-full bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={setupSaving}
                className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {setupSaving ? "Menyimpan..." : "Simpan Kas Tahunan & Termin"}
              </button>
            </div>
          </form>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Reject Payment Proof */}
      {rejectTarget && (
        <ModalPortal isOpen={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-dues-title"
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setRejectTarget(null)}
          >
            <form
              onSubmit={handleRejectSubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-center justify-between gap-2">
              <h3 id="reject-dues-title" className="font-serif text-base font-bold text-wine-950">
                Tolak Bukti Pembayaran
              </h3>
              <button
                type="button"
                aria-label="Tutup modal penolakan"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-[#5E524E]">
                Bukti bayar atas nama <strong className="text-wine-950">{rejectTarget.name}</strong> ({rejectTarget.position_title}) akan dihapus dari sistem agar pengurus dapat mengunggah ulang bukti yang valid.
              </p>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-wine-950 block">
                  Keterangan / Alasan Penolakan *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Misal: Nominal transfer kurang Rp 25.000 atau foto buram, mohon upload kembali."
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-[#FAF4F0] border-t border-[#E9E1DC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-full bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={
                  rejectReason.trim().length < 3 ||
                  busyPaymentId === rejectTarget.payment?.id
                }
                className="px-4 py-2 rounded-full bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Tolak &amp; Minta Upload Ulang
              </button>
            </div>
          </form>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Proof Preview */}
      {proofModal && (
        <ModalPortal isOpen={Boolean(proofModal)} onClose={() => setProofModal(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bendum-dues-proof-title"
            className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={() => setProofModal(null)}
          >
            <div
              className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E9E1DC] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-5 py-4 bg-[#FAF4F0] border-b border-[#E9E1DC] flex items-start justify-between gap-2">
              <div>
                <h3
                  id="bendum-dues-proof-title"
                  className="font-serif text-base font-bold text-wine-950"
                >
                  {proofModal.title}
                </h3>
                <p className="text-xs text-[#5E524E]">{proofModal.subtitle}</p>
              </div>
              <button
                type="button"
                aria-label="Tutup preview bukti"
                onClick={() => setProofModal(null)}
                className="p-1.5 rounded-full hover:bg-black/5 text-wine-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#FCF8F6] flex items-center justify-center max-h-[68vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofModal.url}
                alt={proofModal.title}
                className="max-h-[58vh] w-auto rounded-xl border border-[#E9E1DC] object-contain"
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
