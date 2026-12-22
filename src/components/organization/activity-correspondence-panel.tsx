"use client";

import { Fragment, useMemo, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeCorrespondenceActivityFromApi,
  normalizeCorrespondenceFromApi,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import type {
  CorrespondenceActivity,
  CorrespondenceDocType,
  CorrespondenceRequest,
  CorrespondenceStatus,
  CorrespondenceType,
  Project,
} from "@/types/domain";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileCheck2,
  FileText,
  Filter,
  Info,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
} from "lucide-react";

interface ActivityCorrespondencePanelProps {
  mode: "organization" | "project";
  lockedProject?: Project;
  canCreateActivity?: boolean;
  scopedFieldId?: string;
  scopedCompartmentId?: string;
  subordinatesOnly?: boolean;
}

interface DocTypeConfig {
  type: CorrespondenceDocType;
  label: string;
  shortLabel: string;
  optional: boolean;
  defaultRouting: CorrespondenceType;
  description: string;
  defaultChecklists: string[];
}

const DOC_TYPES_CONFIG: readonly DocTypeConfig[] = [
  {
    type: "justifikasi",
    label: "Surat Justifikasi",
    shortLabel: "Justifikasi",
    optional: true,
    defaultRouting: "Surat Umum",
    description: "Opsional: digunakan jika ada penambahan jadwal atau perubahan tanggal, tempat, maupun jam kegiatan.",
    defaultChecklists: [
      "Alasan perubahan jadwal/tempat/jam dijelaskan jelas",
      "Persetujuan Kakom / Ketua Pelaksana terlampir",
    ],
  },
  {
    type: "proposal",
    label: "Proposal Kegiatan",
    shortLabel: "Proposal",
    optional: false,
    defaultRouting: "Untuk Ditmawa",
    description: "Batas pengajuan ideal paling lambat H-21 sebelum tanggal kegiatan berlangsung.",
    defaultChecklists: [
      "Format & kop surat sesuai template resmi HIPMI PT",
      "Susunan acara, RAB, dan kepanitiaan lengkap",
      "Lembar pengesahan Ketua Pelaksana & Kakom/Sekum lengkap",
    ],
  },
  {
    type: "lpj",
    label: "LPJ Kegiatan",
    shortLabel: "LPJ",
    optional: false,
    defaultRouting: "Untuk Ditmawa",
    description: "Batas pengajuan ideal paling lambat H+5 setelah tanggal kegiatan selesai.",
    defaultChecklists: [
      "Realisasi anggaran & bukti transaksi lengkap",
      "Rekap presensi & dokumentasi kegiatan terlampir",
      "Evaluasi dan tanda tangan pengesahan lengkap",
    ],
  },
  {
    type: "tak",
    label: "Pengajuan TAK",
    shortLabel: "TAK",
    optional: false,
    defaultRouting: "Untuk Ditmawa",
    description: "Batas pengajuan ideal paling lambat H+5 setelah tanggal kegiatan selesai.",
    defaultChecklists: [
      "Daftar NIM peserta/panitia penerima TAK valid",
      "Berita acara / sertifikat pendukung terlampir",
    ],
  },
] as const;

const TAB2_KINDS_BY_SCOPE: Record<"internal" | "external", readonly string[]> = {
  internal: ["Sertifikat", "MoU (Panitia)", "Surat Keputusan (SK)"],
  external: [
    "Peminjaman (Ruangan / Fasilitas / Kendaraan)",
    "Undangan",
    "TOR (Term of Reference)",
    "MoU (Pihak Luar)",
    "Permohonan",
    "Dispensasi",
    "Surat Pengantar (Sponsor / Proposal)",
    "Pemberitahuan & Izin Kegiatan",
  ],
};

function tab2StatusMeta(
  letter: CorrespondenceRequest,
): { label: string; tone: string } {
  const checked = (letter.checklist || []).filter((c) => c.checked).length;
  const total = (letter.checklist || []).length;
  if (isDocDoneStatus(letter.status)) {
    return {
      label: "Selesai",
      tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (letter.status === "revision_needed") {
    return {
      label: "Perlu Revisi",
      tone: "bg-rose-50 text-rose-800 border-rose-200",
    };
  }
  if (letter.status === "in_review") {
    return {
      label: `Dicek (${checked}/${total})`,
      tone: "bg-amber-50 text-amber-900 border-amber-200",
    };
  }
  return {
    label: "Menunggu Review",
    tone: "bg-amber-50 text-amber-900 border-amber-200",
  };
}

const EXPANDED_DOC_ORDER: readonly CorrespondenceDocType[] = [
  "proposal",
  "justifikasi",
  "lpj",
  "tak",
];

function parseIsoDateLocal(isoDate: string): Date {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const dt = parseIsoDateLocal(isoDate);
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function diffDaysIso(targetIso: string, baseIso: string): number {
  const a = parseIsoDateLocal(targetIso).getTime();
  const b = parseIsoDateLocal(baseIso).getTime();
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
}

function formatDateId(isoDate: string): string {
  if (!isoDate) return "-";
  return parseIsoDateLocal(isoDate).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatRemainingDaysLabel(daysLeft: number | null): string | null {
  if (daysLeft === null) return null;
  if (daysLeft > 0) return `Sisa ${daysLeft} hari`;
  if (daysLeft === 0) return "Hari ini";
  return `Lewat ${Math.abs(daysLeft)} hari`;
}

function isDocDoneStatus(status?: CorrespondenceStatus): boolean {
  return status === "completed" || status === "approved" || status === "issued";
}

interface DeadlineMeta {
  targetDateIso: string | null;
  state: "done" | "submitted" | "revision" | "overdue" | "warning" | "reminder" | "optional";
  badgeText: string;
  detailText: string;
  daysLeft: number | null;
}

function getDocDeadlineMeta(
  activityDate: string,
  docType: CorrespondenceDocType,
  doc?: CorrespondenceRequest,
  todayIso = todayLocalIso(),
): DeadlineMeta {
  if (doc && isDocDoneStatus(doc.status)) {
    return {
      targetDateIso:
        docType === "proposal"
          ? addDaysIso(activityDate, -21)
          : docType === "lpj" || docType === "tak"
            ? addDaysIso(activityDate, 5)
            : null,
      state: "done",
      badgeText: "Selesai",
      detailText: "Seluruh kebutuhan telah diverifikasi Sekum",
      daysLeft: null,
    };
  }

  if (doc?.status === "revision_needed") {
    return {
      targetDateIso:
        docType === "proposal"
          ? addDaysIso(activityDate, -21)
          : docType === "lpj" || docType === "tak"
            ? addDaysIso(activityDate, 5)
            : null,
      state: "revision",
      badgeText: "Perlu Revisi",
      detailText: "Ada catatan revisi Sekum — segera perbaiki dan ajukan kembali",
      daysLeft: null,
    };
  }

  if (doc && (doc.status === "submitted" || doc.status === "in_review")) {
    const checked = (doc.checklist || []).filter((c) => c.checked).length;
    const total = (doc.checklist || []).length;
    return {
      targetDateIso:
        docType === "proposal"
          ? addDaysIso(activityDate, -21)
          : docType === "lpj" || docType === "tak"
            ? addDaysIso(activityDate, 5)
            : null,
      state: "submitted",
      badgeText: doc.status === "in_review" ? `Dicek (${checked}/${total})` : "Menunggu Review",
      detailText: `Sedang diproses Sekum (${checked}/${total} ceklis terpenuhi)`,
      daysLeft: null,
    };
  }

  if (docType === "justifikasi") {
    return {
      targetDateIso: null,
      state: "optional",
      badgeText: "Opsional",
      detailText: "Ajukan bila menambah atau mengubah tanggal, tempat, atau jam proker",
      daysLeft: null,
    };
  }

  const targetDateIso =
    docType === "proposal"
      ? addDaysIso(activityDate, -21)
      : addDaysIso(activityDate, 5);
  const daysLeft = diffDaysIso(targetDateIso, todayIso);
  const offsetTag = docType === "proposal" ? "H-21" : "H+5";
  const docName = docType === "proposal" ? "Proposal" : docType === "lpj" ? "LPJ" : "TAK";

  if (daysLeft < 0) {
    return {
      targetDateIso,
      state: "overdue",
      badgeText: `Lewat ${offsetTag} (${Math.abs(daysLeft)} hr)`,
      detailText: `Batas ${offsetTag} (${formatDateId(targetDateIso)}) sudah lewat ${Math.abs(daysLeft)} hari — segera ajukan ${docName} sekarang`,
      daysLeft,
    };
  }

  if (docType === "proposal" && daysLeft <= 7) {
    return {
      targetDateIso,
      state: "warning",
      badgeText: `${offsetTag}: ${daysLeft} hr lagi`,
      detailText: `Batas ideal H-21 pada ${formatDateId(targetDateIso)} (${daysLeft === 0 ? "hari ini" : `${daysLeft} hari lagi`})`,
      daysLeft,
    };
  }

  if ((docType === "lpj" || docType === "tak") && diffDaysIso(todayIso, activityDate) >= 0) {
    return {
      targetDateIso,
      state: "warning",
      badgeText: `Wajib ${offsetTag}: ${daysLeft} hr`,
      detailText: `Kegiatan telah berjalan — batas ${offsetTag} pada ${formatDateId(targetDateIso)} (${daysLeft === 0 ? "hari ini" : `${daysLeft} hari lagi`})`,
      daysLeft,
    };
  }

  return {
    targetDateIso,
    state: "reminder",
    badgeText: `Target ${offsetTag}`,
    detailText: `Batas pengajuan ideal (${offsetTag}): ${formatDateId(targetDateIso)} (${daysLeft === 0 ? "hari ini" : `sisa ${daysLeft} hari`})`,
    daysLeft,
  };
}

function getActivitySummaryMeta(
  activity: CorrespondenceActivity,
  docsByType: Partial<Record<CorrespondenceDocType, CorrespondenceRequest>>,
  todayIso: string,
): {
  label: string;
  tone: string;
  hasOverdue: boolean;
  hasRevision: boolean;
  hasPendingReview: boolean;
  allMandatoryDone: boolean;
} {
  const metas = (["proposal", "lpj", "tak"] as CorrespondenceDocType[]).map((t) => ({
    type: t,
    meta: getDocDeadlineMeta(activity.activity_date, t, docsByType[t], todayIso),
  }));

  const hasOverdue = metas.some((m) => m.meta.state === "overdue");
  const hasRevision =
    metas.some((m) => m.meta.state === "revision") ||
    docsByType.justifikasi?.status === "revision_needed";
  const hasPendingReview =
    metas.some((m) => m.meta.state === "submitted") ||
    docsByType.justifikasi?.status === "submitted" ||
    docsByType.justifikasi?.status === "in_review";
  const allMandatoryDone = metas.every((m) => m.meta.state === "done");

  if (hasRevision) {
    return {
      label: "Perlu Revisi",
      tone: "bg-rose-50 text-rose-800 border-rose-200",
      hasOverdue,
      hasRevision,
      hasPendingReview,
      allMandatoryDone,
    };
  }
  if (hasOverdue) {
    const firstOverdue = metas.find((m) => m.meta.state === "overdue")!;
    return {
      label: firstOverdue.meta.badgeText,
      tone: "bg-rose-50 text-rose-800 border-rose-200",
      hasOverdue,
      hasRevision,
      hasPendingReview,
      allMandatoryDone,
    };
  }
  if (hasPendingReview) {
    return {
      label: "Review Sekum",
      tone: "bg-amber-50 text-amber-900 border-amber-200",
      hasOverdue,
      hasRevision,
      hasPendingReview,
      allMandatoryDone,
    };
  }
  if (allMandatoryDone) {
    return {
      label: "Lengkap",
      tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
      hasOverdue,
      hasRevision,
      hasPendingReview,
      allMandatoryDone,
    };
  }
  const firstWarning = metas.find((m) => m.meta.state === "warning");
  if (firstWarning) {
    return {
      label: firstWarning.meta.badgeText,
      tone: "bg-amber-50 text-amber-900 border-amber-200",
      hasOverdue,
      hasRevision,
      hasPendingReview,
      allMandatoryDone,
    };
  }
  return {
    label: "Terjadwal",
    tone: "bg-[#FCF8F6] text-wine-800 border-[#E9E1DC]",
    hasOverdue,
    hasRevision,
    hasPendingReview,
    allMandatoryDone,
  };
}

function pillToneForDocState(state: DeadlineMeta["state"]): string {
  switch (state) {
    case "done":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "submitted":
      return "bg-amber-50 text-amber-900 border-amber-200";
    case "revision":
    case "overdue":
      return "bg-rose-50 text-rose-800 border-rose-200";
    case "warning":
      return "bg-amber-50 text-amber-900 border-amber-200";
    default:
      return "bg-white text-wine-700 border-[#E9E1DC]";
  }
}

interface PackageFormDraft {
  enabled: boolean;
  document_external_url: string;
  routing: CorrespondenceType;
  description: string;
  checklists: string[];
}

type MultiTabDraft = Record<CorrespondenceDocType, PackageFormDraft>;

function buildInitialMultiTabDraft(
  docsByType: Partial<Record<CorrespondenceDocType, CorrespondenceRequest>>,
  preselectedType: CorrespondenceDocType,
): MultiTabDraft {
  const result = {} as MultiTabDraft;
  for (const cfg of DOC_TYPES_CONFIG) {
    const existing = docsByType[cfg.type];
    const editable = !existing || existing.status === "draft" || existing.status === "revision_needed";
    result[cfg.type] = {
      enabled:
        cfg.type === preselectedType && editable
          ? true
          : Boolean(existing?.status === "revision_needed"),
      document_external_url: existing?.document_external_url || existing?.document_url || "",
      routing: existing?.routing || cfg.defaultRouting,
      description: existing?.description || "",
      checklists:
        existing && existing.checklist.length > 0
          ? existing.checklist.map((c) => c.item)
          : [...cfg.defaultChecklists],
    };
  }
  return result;
}

export function ActivityCorrespondencePanel({
  mode,
  lockedProject,
  canCreateActivity = true,
  scopedFieldId,
  scopedCompartmentId,
  subordinatesOnly = false,
}: ActivityCorrespondencePanelProps) {
  const { store, currentUser, permissions, patchPayload } = useAppData();
  const profile = permissions?.orgRoleProfile;
  const isSekum = Boolean(permissions?.isSekum || permissions?.canReviewLetter);
  const isMonitorGlobal = Boolean(
    permissions?.isSekum || permissions?.isTopManagement || permissions?.isSystemAdmin,
  );
  const todayIso = useMemo(() => todayLocalIso(), []);

  // Top 2 Tabs: Tab 1 (Surat Utama Kegiatan) & Tab 2 (Kosong / Placeholder)
  const [activeMainTab, setActiveMainTab] = useState<"utama" | "tab2">("utama");

  // Filters
  const [quickFilter, setQuickFilter] = useState<
    "all" | "pending_review" | "revision" | "overdue" | "done"
  >("all");
  const [filterScopeType, setFilterScopeType] = useState<
    "all" | "unit_only" | "compartment" | "project"
  >("all");
  const [filterFieldId, setFilterFieldId] = useState<string>("all");
  const [filterCompartmentId, setFilterCompartmentId] = useState<string>("all");
  const [filterProjectId, setFilterProjectId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Collapsible guide cards (collapsed by default so page stays compact)
  const [showMainGuide, setShowMainGuide] = useState(false);
  const [showTab2Guide, setShowTab2Guide] = useState(false);

  // Expanded accordion state
  const [expandedActivityIds, setExpandedActivityIds] = useState<Record<string, boolean>>({});
  const toggleExpand = (id: string) => {
    setExpandedActivityIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Activity Create / Edit Modal
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<CorrespondenceActivity | null>(null);
  const [actName, setActName] = useState("");
  const [actDate, setActDate] = useState("");
  const [actTargetScope, setActTargetScope] = useState<string>("unit");
  const [actSaving, setActSaving] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  // Ajukan Surat (4-Tab Package) Modal
  const [submitActivityTarget, setSubmitActivityTarget] =
    useState<CorrespondenceActivity | null>(null);
  const [activePackageTab, setActivePackageTab] =
    useState<CorrespondenceDocType>("proposal");
  const [packageDrafts, setPackageDrafts] = useState<MultiTabDraft>(() =>
    buildInitialMultiTabDraft({}, "proposal"),
  );
  const [submitSaving, setSubmitSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Progress / Sekum Review Modal (single CorrespondenceRequest)
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [reviewNotesInput, setReviewNotesInput] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Tab 2 (Surat Pendukung / Selain Surat Utama) states
  const [tab2FilterScope, setTab2FilterScope] = useState<"all" | "internal" | "external">(
    "all",
  );
  const [tab2FilterOrigin, setTab2FilterOrigin] = useState<
    "all" | "unit_only" | "compartment" | "project"
  >("all");
  const [tab2FilterFieldId, setTab2FilterFieldId] = useState<string>("all");
  const [tab2FilterCompartmentId, setTab2FilterCompartmentId] = useState<string>("all");
  const [tab2FilterProjectId, setTab2FilterProjectId] = useState<string>("all");
  const [tab2FilterStatus, setTab2FilterStatus] = useState<
    "all" | "pending_review" | "revision" | "done"
  >("all");
  const [tab2Search, setTab2Search] = useState("");
  const [tab2ModalOpen, setTab2ModalOpen] = useState(false);
  const [editingTab2Letter, setEditingTab2Letter] =
    useState<CorrespondenceRequest | null>(null);
  const [tab2Scope, setTab2Scope] = useState<"internal" | "external">("internal");
  const [tab2KindChoice, setTab2KindChoice] = useState<string>("Sertifikat");
  const [tab2CustomKind, setTab2CustomKind] = useState("");
  const [tab2Title, setTab2Title] = useState("");
  const [tab2RequesterName, setTab2RequesterName] = useState("");
  const [tab2Url, setTab2Url] = useState("");
  const [tab2Routing, setTab2Routing] = useState<CorrespondenceType>("Surat Umum");
  const [tab2GeneralTarget, setTab2GeneralTarget] = useState("");
  const [tab2TargetProjectId, setTab2TargetProjectId] = useState<string>("");
  const [tab2Checklists, setTab2Checklists] = useState<string[]>([
    "Format & kop surat sesuai template HIPMI PT",
    "Kelengkapan tanda tangan / lampiran pendukung",
  ]);
  const [tab2Saving, setTab2Saving] = useState(false);
  const [tab2Error, setTab2Error] = useState<string | null>(null);

  const selectedDoc = useMemo(
    () => (selectedDocId ? store.correspondence.find((c) => c.id === selectedDocId) ?? null : null),
    [selectedDocId, store.correspondence],
  );

  // Active cabinet units for filter dropdowns & creation targets
  const activeCabinetId =
    store.cabinets.find((c) => c.status === "active")?.id ?? store.cabinets[0]?.id ?? "";

  const unitProjects = useMemo(() => {
    const all = store.projects.filter((p) => p.cabinet_id === activeCabinetId);
    if (mode === "project" && lockedProject) return [lockedProject];
    if (scopedFieldId) {
      return all.filter((p) => p.field_id === scopedFieldId);
    }
    if (scopedCompartmentId) {
      return all.filter((p) => p.compartment_id === scopedCompartmentId);
    }
    if (isMonitorGlobal) return all;
    if (profile === "kabid" && permissions?.managedFieldId) {
      return all.filter((p) => p.field_id === permissions.managedFieldId);
    }
    if ((profile === "kakom" || profile === "staff") && permissions?.managedCompartmentId) {
      return all.filter((p) => p.compartment_id === permissions.managedCompartmentId);
    }
    return all.filter((p) => permissions?.managedProjectIds.includes(p.id));
  }, [
    store.projects,
    activeCabinetId,
    mode,
    lockedProject,
    scopedFieldId,
    scopedCompartmentId,
    subordinatesOnly,
    isMonitorGlobal,
    profile,
    permissions?.managedFieldId,
    permissions?.managedCompartmentId,
    permissions?.managedProjectIds,
  ]);

  // Scoped Activities
  const scopedActivities = useMemo(() => {
    const all = store.correspondence_activities || [];
    if (mode === "project" && lockedProject) {
      return all.filter((a) => a.project_id === lockedProject.id);
    }
    if (scopedFieldId) {
      const fieldCompIds = new Set(
        store.compartments
          .filter((c) => c.field_id === scopedFieldId)
          .map((c) => c.id),
      );
      const fieldProjIds = new Set(unitProjects.map((p) => p.id));
      return all.filter((a) => {
        if (subordinatesOnly) {
          return (
            Boolean(a.compartment_id && fieldCompIds.has(a.compartment_id)) ||
            Boolean(a.project_id && fieldProjIds.has(a.project_id))
          );
        }
        return (
          a.field_id === scopedFieldId ||
          (a.compartment_id && fieldCompIds.has(a.compartment_id)) ||
          (a.project_id && fieldProjIds.has(a.project_id))
        );
      });
    }
    if (scopedCompartmentId) {
      const compProjIds = new Set(unitProjects.map((p) => p.id));
      return all.filter((a) => {
        if (subordinatesOnly) {
          return Boolean(a.project_id && compProjIds.has(a.project_id));
        }
        return (
          a.compartment_id === scopedCompartmentId ||
          (a.project_id && compProjIds.has(a.project_id))
        );
      });
    }
    if (isMonitorGlobal) {
      return all.filter((a) => !activeCabinetId || a.cabinet_id === activeCabinetId);
    }
    if (profile === "kabid" && permissions?.managedFieldId) {
      const fieldCompIds = new Set(
        store.compartments
          .filter((c) => c.field_id === permissions.managedFieldId)
          .map((c) => c.id),
      );
      const fieldProjIds = new Set(unitProjects.map((p) => p.id));
      return all.filter(
        (a) =>
          a.field_id === permissions.managedFieldId ||
          (a.compartment_id && fieldCompIds.has(a.compartment_id)) ||
          (a.project_id && fieldProjIds.has(a.project_id)) ||
          a.created_by === currentUser?.id,
      );
    }
    if ((profile === "kakom" || profile === "staff") && permissions?.managedCompartmentId) {
      const compProjIds = new Set(unitProjects.map((p) => p.id));
      return all.filter(
        (a) =>
          a.compartment_id === permissions.managedCompartmentId ||
          (a.project_id && compProjIds.has(a.project_id)) ||
          a.created_by === currentUser?.id,
      );
    }
    const managedProjIds = new Set(permissions?.managedProjectIds || []);
    return all.filter(
      (a) => (a.project_id && managedProjIds.has(a.project_id)) || a.created_by === currentUser?.id,
    );
  }, [
    store.correspondence_activities,
    store.compartments,
    mode,
    lockedProject,
    scopedFieldId,
    scopedCompartmentId,
    subordinatesOnly,
    isMonitorGlobal,
    activeCabinetId,
    profile,
    permissions?.managedFieldId,
    permissions?.managedCompartmentId,
    permissions?.managedProjectIds,
    unitProjects,
    currentUser?.id,
  ]);

  // Index submitted correspondence requests by activity_id -> document_type
  const docsByActivityId = useMemo(() => {
    const map = new Map<string, Partial<Record<CorrespondenceDocType, CorrespondenceRequest>>>();
    for (const c of store.correspondence) {
      if (!c.activity_id || !c.document_type) continue;
      const bucket = map.get(c.activity_id) ?? {};
      bucket[c.document_type] = c;
      map.set(c.activity_id, bucket);
    }
    return map;
  }, [store.correspondence]);

  // Tab 2 scoped letters (non-activity / selain surat utama)
  const scopedTab2Letters = useMemo(() => {
    const all = (store.correspondence || []).filter((c) => !c.activity_id);
    if (mode === "project" && lockedProject) {
      return all.filter((c) => c.project_id === lockedProject.id);
    }
    const unitProjIds = new Set(unitProjects.map((p) => p.id));
    if (scopedFieldId) {
      const fieldCompIds = new Set(
        store.compartments
          .filter((cp) => cp.field_id === scopedFieldId)
          .map((cp) => cp.id),
      );
      return all.filter((c) => {
        if (subordinatesOnly) {
          return (
            Boolean(c.compartment_id && fieldCompIds.has(c.compartment_id)) ||
            Boolean(c.project_id && unitProjIds.has(c.project_id))
          );
        }
        return (
          c.field_id === scopedFieldId ||
          (c.compartment_id && fieldCompIds.has(c.compartment_id)) ||
          (c.project_id && unitProjIds.has(c.project_id))
        );
      });
    }
    if (scopedCompartmentId) {
      return all.filter((c) => {
        if (subordinatesOnly) {
          return Boolean(c.project_id && unitProjIds.has(c.project_id));
        }
        return (
          c.compartment_id === scopedCompartmentId ||
          (c.project_id && unitProjIds.has(c.project_id))
        );
      });
    }
    if (isMonitorGlobal) {
      return all.filter((c) => !activeCabinetId || c.cabinet_id === activeCabinetId);
    }
    if (profile === "kabid" && permissions?.managedFieldId) {
      const fieldCompIds = new Set(
        store.compartments
          .filter((cp) => cp.field_id === permissions.managedFieldId)
          .map((cp) => cp.id),
      );
      return all.filter(
        (c) =>
          c.field_id === permissions.managedFieldId ||
          (c.compartment_id && fieldCompIds.has(c.compartment_id)) ||
          (c.project_id && unitProjIds.has(c.project_id)) ||
          c.submitter_user_id === currentUser?.id,
      );
    }
    if ((profile === "kakom" || profile === "staff") && permissions?.managedCompartmentId) {
      return all.filter(
        (c) =>
          c.compartment_id === permissions.managedCompartmentId ||
          (c.project_id && unitProjIds.has(c.project_id)) ||
          c.submitter_user_id === currentUser?.id,
      );
    }
    const managedProjIds = new Set(permissions?.managedProjectIds || []);
    return all.filter(
      (c) =>
        (c.project_id && managedProjIds.has(c.project_id)) ||
        c.submitter_user_id === currentUser?.id,
    );
  }, [
    store.correspondence,
    store.compartments,
    mode,
    lockedProject,
    scopedFieldId,
    scopedCompartmentId,
    subordinatesOnly,
    isMonitorGlobal,
    activeCabinetId,
    unitProjects,
    profile,
    permissions?.managedFieldId,
    permissions?.managedCompartmentId,
    permissions?.managedProjectIds,
    currentUser?.id,
  ]);

  const filteredTab2Letters = useMemo(() => {
    const projectById = new Map(store.projects.map((p) => [p.id, p]));
    const compById = new Map(store.compartments.map((c) => [c.id, c]));

    return scopedTab2Letters.filter((l) => {
      if (tab2FilterScope !== "all" && l.destination_scope !== tab2FilterScope) {
        return false;
      }
      const linkedProj = l.project_id ? projectById.get(l.project_id) : null;
      const resolvedCompId = l.compartment_id || linkedProj?.compartment_id || null;
      const linkedComp = resolvedCompId ? compById.get(resolvedCompId) : null;
      const resolvedFieldId = l.field_id || linkedProj?.field_id || linkedComp?.field_id || null;

      if (tab2FilterOrigin === "unit_only") {
        if (profile === "kabid" || scopedFieldId) {
          if (l.project_id || resolvedCompId) return false;
        } else {
          if (l.project_id) return false;
        }
      } else if (tab2FilterOrigin === "compartment") {
        if (l.project_id || !resolvedCompId) return false;
      } else if (tab2FilterOrigin === "project") {
        if (!l.project_id) return false;
      }

      if (tab2FilterFieldId !== "all" && resolvedFieldId !== tab2FilterFieldId) {
        return false;
      }
      if (tab2FilterCompartmentId !== "all" && resolvedCompId !== tab2FilterCompartmentId) {
        return false;
      }
      if (tab2FilterProjectId !== "all" && l.project_id !== tab2FilterProjectId) {
        return false;
      }
      if (tab2FilterStatus === "pending_review") {
        if (!["submitted", "in_review"].includes(l.status)) return false;
      } else if (tab2FilterStatus === "revision") {
        if (l.status !== "revision_needed") return false;
      } else if (tab2FilterStatus === "done") {
        if (!isDocDoneStatus(l.status)) return false;
      }
      if (tab2Search.trim()) {
        const q = tab2Search.trim().toLowerCase();
        const hit =
          l.title.toLowerCase().includes(q) ||
          (l.destination_target || "").toLowerCase().includes(q) ||
          (l.description || "").toLowerCase().includes(q) ||
          l.unit_name.toLowerCase().includes(q) ||
          l.submitter_name.toLowerCase().includes(q) ||
          (linkedProj?.name || "").toLowerCase().includes(q) ||
          (linkedComp?.name || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    scopedTab2Letters,
    store.projects,
    store.compartments,
    tab2FilterScope,
    tab2FilterOrigin,
    tab2FilterFieldId,
    tab2FilterCompartmentId,
    tab2FilterProjectId,
    tab2FilterStatus,
    tab2Search,
    profile,
    scopedFieldId,
  ]);

  // Filtered activities list
  const filteredActivities = useMemo(() => {
    const projectById = new Map(store.projects.map((p) => [p.id, p]));
    const compById = new Map(store.compartments.map((c) => [c.id, c]));
    return scopedActivities
      .filter((act) => {
        const linkedProj = act.project_id ? projectById.get(act.project_id) : null;
        const resolvedCompId = act.compartment_id || linkedProj?.compartment_id || null;
        const linkedComp = resolvedCompId ? compById.get(resolvedCompId) : null;
        const resolvedFieldId = act.field_id || linkedProj?.field_id || linkedComp?.field_id || null;
        if (filterScopeType === "unit_only") {
          if (profile === "kabid" || scopedFieldId) {
            if (act.scope_type === "project" || resolvedCompId) return false;
          } else {
            if (act.scope_type === "project") return false;
          }
        } else if (filterScopeType === "project") {
          if (act.scope_type !== "project") return false;
        } else if (filterScopeType === "compartment") {
          if (act.scope_type === "project" || !resolvedCompId) return false;
        }
        if (filterFieldId !== "all" && resolvedFieldId !== filterFieldId) return false;
        if (filterCompartmentId !== "all" && resolvedCompId !== filterCompartmentId) {
          return false;
        }
        if (filterProjectId !== "all" && act.project_id !== filterProjectId) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const hit =
            act.activity_name.toLowerCase().includes(q) ||
            act.unit_name.toLowerCase().includes(q) ||
            (linkedProj?.name || "").toLowerCase().includes(q) ||
            (linkedComp?.name || "").toLowerCase().includes(q);
          if (!hit) return false;
        }
        const docs = docsByActivityId.get(act.id) ?? {};
        const summary = getActivitySummaryMeta(act, docs, todayIso);
        if (quickFilter === "pending_review") return summary.hasPendingReview;
        if (quickFilter === "revision") return summary.hasRevision;
        if (quickFilter === "overdue") return summary.hasOverdue;
        if (quickFilter === "done") return summary.allMandatoryDone;
        return true;
      })
      .sort((a, b) => a.activity_date.localeCompare(b.activity_date));
  }, [
    scopedActivities,
    store.projects,
    store.compartments,
    filterScopeType,
    filterFieldId,
    filterCompartmentId,
    filterProjectId,
    searchQuery,
    docsByActivityId,
    todayIso,
    quickFilter,
    profile,
    scopedFieldId,
  ]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3500);
  };

  // ==================== HANDLERS: ACTIVITY CRUD ====================
  const openCreateActivity = () => {
    setEditingActivity(null);
    setActName("");
    setActDate(lockedProject?.main_event_date || todayIso);
    setActTargetScope(
      lockedProject
        ? `project:${lockedProject.id}`
        : subordinatesOnly
          ? unitProjects[0]
            ? `project:${unitProjects[0].id}`
            : permissions?.managedCompartmentId
              ? `compartment:${permissions.managedCompartmentId}`
              : "unit"
          : permissions?.managedCompartmentId
            ? `compartment:${permissions.managedCompartmentId}`
            : permissions?.managedFieldId
              ? `field:${permissions.managedFieldId}`
              : unitProjects[0]
                ? `project:${unitProjects[0].id}`
                : "unit",
    );
    setActError(null);
    setActivityModalOpen(true);
  };

  const openEditActivity = (act: CorrespondenceActivity) => {
    setEditingActivity(act);
    setActName(act.activity_name);
    setActDate(act.activity_date);
    setActError(null);
    setActivityModalOpen(true);
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actName.trim() || !actDate) {
      setActError("Nama kegiatan dan tanggal kegiatan wajib diisi.");
      return;
    }
    setActSaving(true);
    setActError(null);
    try {
      if (editingActivity) {
        const res = await apiFetch<{ activity: Record<string, unknown> }>(
          `/api/v1/correspondence/activities/${encodeURIComponent(editingActivity.id)}`,
          {
            method: "PATCH",
            body: {
              activity_name: actName.trim(),
              activity_date: actDate,
            },
          },
        );
        const normalized = normalizeCorrespondenceActivityFromApi(
          res.activity,
          editingActivity,
        );
        patchPayload((prev) => ({
          ...prev,
          correspondenceActivities: upsertEntityInSlice(
            prev.correspondenceActivities,
            normalized,
          ),
        }));
        showToast("Agenda kegiatan diperbarui.");
      } else {
        const body: Record<string, unknown> = {
          cabinet_id: activeCabinetId || undefined,
          activity_name: actName.trim(),
          activity_date: actDate,
        };
        if (lockedProject) {
          body.scope_type = "project";
          body.project_id = lockedProject.id;
          body.unit_name = `Proker: ${lockedProject.name}`;
        } else if (actTargetScope.startsWith("project:")) {
          const pId = actTargetScope.replace("project:", "");
          const proj = unitProjects.find((p) => p.id === pId);
          body.scope_type = "project";
          body.project_id = pId;
          if (proj) body.unit_name = `Proker: ${proj.name}`;
        } else if (actTargetScope.startsWith("compartment:")) {
          const cId = actTargetScope.replace("compartment:", "");
          const comp = store.compartments.find((c) => c.id === cId);
          body.scope_type = "compartment";
          body.compartment_id = cId;
          if (comp) body.unit_name = comp.name;
        } else if (actTargetScope.startsWith("field:")) {
          const fId = actTargetScope.replace("field:", "");
          const fld = store.fields.find((f) => f.id === fId);
          body.scope_type = "field";
          body.field_id = fId;
          if (fld) body.unit_name = fld.name;
        }

        const res = await apiFetch<{ activity: Record<string, unknown> }>(
          "/api/v1/correspondence/activities",
          {
            method: "POST",
            body,
          },
        );
        const normalized = normalizeCorrespondenceActivityFromApi(res.activity);
        patchPayload((prev) => ({
          ...prev,
          correspondenceActivities: upsertEntityInSlice(
            prev.correspondenceActivities,
            normalized,
          ),
        }));
        setExpandedActivityIds((prev) => ({ ...prev, [normalized.id]: true }));
        showToast("Kegiatan baru berhasil ditambahkan ke daftar Surat Utama.");
      }
      setActivityModalOpen(false);
    } catch (err) {
      setActError(
        err instanceof Error ? err.message : "Gagal menyimpan agenda kegiatan.",
      );
    } finally {
      setActSaving(false);
    }
  };

  const handleDeleteActivity = async (act: CorrespondenceActivity) => {
    try {
      await apiFetch<{ deletedId: string }>(
        `/api/v1/correspondence/activities/${encodeURIComponent(act.id)}`,
        { method: "DELETE" },
      );
      patchPayload((prev) => ({
        ...prev,
        correspondenceActivities: removeEntityFromSlice(prev.correspondenceActivities, act.id),
        correspondenceRequests: prev.correspondenceRequests.filter(
          (c) => c.activity_id !== act.id,
        ),
      }));
      showToast("Agenda kegiatan dihapus.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Tidak dapat menghapus kegiatan ini.");
    }
  };

  // ==================== HANDLERS: AJUKAN SURAT (4-TAB MODAL) ====================
  const openSubmitPackagesModal = (
    act: CorrespondenceActivity,
    preselected: CorrespondenceDocType = "proposal",
  ) => {
    const existingDocs = docsByActivityId.get(act.id) ?? {};
    setSubmitActivityTarget(act);
    setActivePackageTab(preselected);
    setPackageDrafts(buildInitialMultiTabDraft(existingDocs, preselected));
    setSubmitError(null);
  };

  const updateCurrentTabDraft = (updater: (prev: PackageFormDraft) => PackageFormDraft) => {
    setPackageDrafts((prev) => ({
      ...prev,
      [activePackageTab]: updater(prev[activePackageTab]),
    }));
  };

  const handleSubmitPackages = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitActivityTarget) return;

    const existingDocs = docsByActivityId.get(submitActivityTarget.id) ?? {};
    const stagedTypes = DOC_TYPES_CONFIG.map((cfg) => cfg.type).filter((t) => {
      const existing = existingDocs[t];
      const editable =
        !existing || existing.status === "draft" || existing.status === "revision_needed";
      return editable && packageDrafts[t].enabled;
    });

    if (stagedTypes.length === 0) {
      setSubmitError("Centang dan isi minimal satu tab surat untuk diajukan ke Sekum.");
      return;
    }

    for (const t of stagedTypes) {
      const draft = packageDrafts[t];
      const cfg = DOC_TYPES_CONFIG.find((c) => c.type === t)!;
      const url = draft.document_external_url.trim();
      if (!url || (!url.startsWith("https://") && !url.startsWith("http://"))) {
        setActivePackageTab(t);
        setSubmitError(
          `Tautan dokumen untuk ${cfg.label} wajib diisi dan diawali https:// atau http://.`,
        );
        return;
      }
      const cleanChecklists = draft.checklists.map((s) => s.trim()).filter(Boolean);
      if (cleanChecklists.length === 0) {
        setActivePackageTab(t);
        setSubmitError(`Minimal 1 poin kebutuhan harus diisi pada tab ${cfg.label}.`);
        return;
      }
    }

    setSubmitSaving(true);
    setSubmitError(null);
    try {
      const res = await apiFetch<{ requests: Record<string, unknown>[] }>(
        `/api/v1/correspondence/activities/${encodeURIComponent(submitActivityTarget.id)}/submit`,
        {
          method: "POST",
          body: {
            packages: stagedTypes.map((t) => ({
              document_type: t,
              document_external_url: packageDrafts[t].document_external_url.trim(),
              routing: packageDrafts[t].routing,
              description: packageDrafts[t].description.trim(),
              checklists: packageDrafts[t].checklists.map((s) => s.trim()).filter(Boolean),
            })),
          },
        },
      );

      patchPayload((prev) => {
        let nextList = prev.correspondenceRequests;
        for (const raw of res.requests) {
          const normalized = normalizeCorrespondenceFromApi(
            raw,
            nextList.find((c) => c.id === String(raw.id)),
          );
          nextList = upsertEntityInSlice(nextList, normalized, "prepend");
        }
        return {
          ...prev,
          correspondenceRequests: nextList,
        };
      });

      setExpandedActivityIds((prev) => ({ ...prev, [submitActivityTarget.id]: true }));
      setSubmitActivityTarget(null);
      showToast(
        `Berhasil mengajukan ${stagedTypes.length} dokumen ke antrean Sekum.`,
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Gagal mengirimkan pengajuan surat.",
      );
    } finally {
      setSubmitSaving(false);
    }
  };

  // ==================== HANDLERS: PROGRES & SEKUM REVIEW ====================
  const openDocProgressModal = (doc: CorrespondenceRequest) => {
    setSelectedDocId(doc.id);
    setReviewNotesInput(doc.reviewer_notes || "");
    setReviewError(null);
  };

  const handleToggleChecklistItem = async (
    doc: CorrespondenceRequest,
    checklistId: string,
    nextChecked: boolean,
  ) => {
    if (!isSekum) return;
    setReviewBusy(true);
    try {
      const res = await apiFetch<{ request: Record<string, unknown> }>(
        `/api/v1/correspondence/${encodeURIComponent(doc.id)}`,
        {
          method: "PATCH",
          body: {
            toggle_checklist_id: checklistId,
            toggle_checklist_checked: nextChecked,
          },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        correspondenceRequests: upsertEntityInSlice(
          prev.correspondenceRequests,
          normalizeCorrespondenceFromApi(
            res.request,
            prev.correspondenceRequests.find((c) => c.id === doc.id),
          ),
        ),
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal memperbarui ceklis.");
    } finally {
      setReviewBusy(false);
    }
  };

  const handleSekumDecision = async (
    doc: CorrespondenceRequest,
    decision: "revision_needed" | "completed",
  ) => {
    if (!isSekum) return;
    if (decision === "revision_needed" && !reviewNotesInput.trim()) {
      setReviewError(
        "Alasan revisi wajib diisi terlebih dahulu agar pengaju mengetahui bagian yang harus diperbaiki.",
      );
      return;
    }
    setReviewBusy(true);
    setReviewError(null);
    try {
      const res = await apiFetch<{ request: Record<string, unknown> }>(
        `/api/v1/correspondence/${encodeURIComponent(doc.id)}`,
        {
          method: "PATCH",
          body: {
            status: decision,
            reviewer_notes: reviewNotesInput.trim() || null,
            ...(decision === "completed" ? { mark_all_checklists_done: true } : {}),
          },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        correspondenceRequests: upsertEntityInSlice(
          prev.correspondenceRequests,
          normalizeCorrespondenceFromApi(
            res.request,
            prev.correspondenceRequests.find((c) => c.id === doc.id),
          ),
        ),
      }));
      showToast(
        decision === "completed"
          ? "Dokumen ditandai Selesai / Done semua."
          : "Status diubah ke Perlu Revisi & pengaju diberi notifikasi.",
      );
      setSelectedDocId(null);
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : "Gagal memperbarui status surat.",
      );
    } finally {
      setReviewBusy(false);
    }
  };

  // ==================== HANDLERS: TAB 2 (SURAT PENDUKUNG / LAINNYA) ====================
  const openCreateTab2Modal = () => {
    setEditingTab2Letter(null);
    setTab2Scope("internal");
    setTab2KindChoice(TAB2_KINDS_BY_SCOPE.internal[0]);
    setTab2CustomKind("");
    setTab2Title("");
    setTab2RequesterName(currentUser?.name || "");
    setTab2Url("");
    setTab2Routing("Surat Umum");
    setTab2GeneralTarget("");
    setTab2Checklists([
      "Format & kop surat sesuai template HIPMI PT",
      "Kelengkapan tanda tangan / lampiran pendukung",
    ]);
    setTab2TargetProjectId(
      lockedProject?.id ??
        (subordinatesOnly && unitProjects[0] ? unitProjects[0].id : ""),
    );
    setTab2Error(null);
    setTab2ModalOpen(true);
  };

  const openResubmitTab2Modal = (letter: CorrespondenceRequest) => {
    const scope: "internal" | "external" =
      letter.destination_scope === "external" ? "external" : "internal";
    const presets = TAB2_KINDS_BY_SCOPE[scope];
    const kindVal = letter.destination_target || "";
    const isPreset = presets.includes(kindVal);

    setEditingTab2Letter(letter);
    setTab2Scope(scope);
    setTab2KindChoice(isPreset ? kindVal : "__custom__");
    setTab2CustomKind(isPreset ? "" : kindVal);
    setTab2Title(letter.title);
    setTab2RequesterName(letter.unit_name || letter.submitter_name || currentUser?.name || "");
    setTab2Url(letter.document_external_url || letter.document_url || "");
    const resolvedRouting = letter.routing || "Surat Umum";
    setTab2Routing(resolvedRouting);
    setTab2GeneralTarget(resolvedRouting === "Surat Umum" ? letter.description || "" : "");
    setTab2Checklists(
      letter.checklist.length > 0
        ? letter.checklist.map((c) => c.item)
        : ["Format & kop surat sesuai template HIPMI PT"],
    );
    setTab2Error(null);
    setTab2ModalOpen(true);
  };

  const handleSaveTab2Letter = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalKind =
      tab2KindChoice === "__custom__" ? tab2CustomKind.trim() : tab2KindChoice;
    const cleanTitle = tab2Title.trim();
    const cleanRequester = tab2RequesterName.trim();
    const cleanUrl = tab2Url.trim();
    const cleanGeneralTarget =
      tab2Routing === "Surat Umum" ? tab2GeneralTarget.trim() : "";
    const cleanChecklists = tab2Checklists.map((s) => s.trim()).filter(Boolean);

    if (!finalKind) {
      setTab2Error("Jenis surat wajib dipilih atau diisi.");
      return;
    }
    if (!cleanTitle) {
      setTab2Error("Nama surat wajib diisi.");
      return;
    }
    if (cleanRequester.length < 2) {
      setTab2Error("Nama pengaju wajib diisi minimal 2 karakter.");
      return;
    }
    if (tab2Routing === "Surat Umum" && cleanGeneralTarget.length < 2) {
      setTab2Error("Tujuan surat umum wajib diisi (tuliskan ditujukan ke mana).");
      return;
    }
    if (!cleanUrl || (!cleanUrl.startsWith("https://") && !cleanUrl.startsWith("http://"))) {
      setTab2Error("Link surat wajib valid dan diawali https:// atau http://.");
      return;
    }
    if (cleanChecklists.length === 0) {
      setTab2Error("Minimal 1 poin kebutuhan surat harus diisi.");
      return;
    }

    const selectedTab2Proj = tab2TargetProjectId
      ? unitProjects.find((p) => p.id === tab2TargetProjectId) ?? null
      : null;
    const projectId: string | null = lockedProject?.id ?? selectedTab2Proj?.id ?? null;
    const compartmentId: string | null =
      lockedProject?.compartment_id ??
      selectedTab2Proj?.compartment_id ??
      permissions?.managedCompartmentId ??
      null;
    const fieldId: string | null =
      lockedProject?.field_id ??
      selectedTab2Proj?.field_id ??
      permissions?.managedFieldId ??
      null;

    setTab2Saving(true);
    setTab2Error(null);
    try {
      if (editingTab2Letter) {
        const res = await apiFetch<{ request: Record<string, unknown> }>(
          `/api/v1/correspondence/${encodeURIComponent(editingTab2Letter.id)}`,
          {
            method: "PATCH",
            body: {
              unit_name: cleanRequester,
              title: cleanTitle,
              destination_scope: tab2Scope,
              destination_target: finalKind,
              event_name: tab2Scope === "internal" ? "Surat Internal" : "Surat Eksternal",
              routing: tab2Routing,
              description: cleanGeneralTarget,
              document_external_url: cleanUrl,
              checklists: cleanChecklists,
              status: "submitted",
            },
          },
        );
        const normalized = normalizeCorrespondenceFromApi(res.request, editingTab2Letter);
        patchPayload((prev) => ({
          ...prev,
          correspondenceRequests: upsertEntityInSlice(
            prev.correspondenceRequests,
            normalized,
          ),
        }));
        showToast(`Surat "${normalized.title}" berhasil diajukan ulang ke Sekum.`);
      } else {
        const res = await apiFetch<{ request: Record<string, unknown> }>(
          "/api/v1/correspondence",
          {
            method: "POST",
            body: {
              cabinet_id: activeCabinetId || undefined,
              project_id: projectId,
              compartment_id: compartmentId,
              field_id: fieldId,
              unit_name: cleanRequester,
              title: cleanTitle,
              destination_scope: tab2Scope,
              destination_target: finalKind,
              event_name: tab2Scope === "internal" ? "Surat Internal" : "Surat Eksternal",
              routing: tab2Routing,
              description: cleanGeneralTarget,
              document_external_url: cleanUrl,
              status: "submitted",
              checklists: cleanChecklists,
            },
          },
        );
        const normalized = normalizeCorrespondenceFromApi(res.request);
        patchPayload((prev) => ({
          ...prev,
          correspondenceRequests: upsertEntityInSlice(
            prev.correspondenceRequests,
            normalized,
            "prepend",
          ),
        }));
        showToast(`Surat "${normalized.title}" berhasil diajukan ke Sekum.`);
      }
      setTab2ModalOpen(false);
    } catch (err) {
      setTab2Error(
        err instanceof Error ? err.message : "Gagal menyimpan pengajuan surat.",
      );
    } finally {
      setTab2Saving(false);
    }
  };

  const canCreate = Boolean(
    canCreateActivity &&
      !isSekum &&
      !permissions?.isTopManagement &&
      permissions?.canCreateLetter,
  );

  const selectedTabConfig = DOC_TYPES_CONFIG.find((c) => c.type === activePackageTab)!;
  const currentTabExisting = submitActivityTarget
    ? docsByActivityId.get(submitActivityTarget.id)?.[activePackageTab]
    : undefined;
  const isCurrentTabLocked =
    Boolean(currentTabExisting) &&
    !["draft", "revision_needed"].includes(currentTabExisting?.status || "");

  return (
    <div className="space-y-5">
      {/* Top Bar: 2 Main Tabs (Tab 1 Surat Utama Kegiatan, Tab 2 Empty Placeholder) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E9E1DC] pb-3">
        <div
          role="tablist"
          aria-label="Kategori Persuratan"
          className="inline-flex p-1 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === "utama"}
            onClick={() => setActiveMainTab("utama")}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeMainTab === "utama"
                ? "bg-brand-burgundy text-white shadow-sm"
                : "text-wine-800 hover:bg-white/80"
            }`}
          >
            1. Surat Utama Kegiatan ({scopedActivities.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === "tab2"}
            onClick={() => setActiveMainTab("tab2")}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeMainTab === "tab2"
                ? "bg-brand-burgundy text-white shadow-sm"
                : "text-wine-800 hover:bg-white/80"
            }`}
          >
            2. Surat Pendukung &amp; Lainnya ({scopedTab2Letters.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="min-h-[44px] px-4 py-2.5 rounded-full bg-white hover:bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4 text-brand-burgundy" />
            <span>
              Lihat Template Surat ({(store.correspondence_templates || []).length})
            </span>
          </button>
          {activeMainTab === "utama" && canCreate && (
            <button
              type="button"
              onClick={openCreateActivity}
              className="min-h-[44px] px-4 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kegiatan</span>
            </button>
          )}
          {activeMainTab === "tab2" && canCreate && (
            <button
              type="button"
              onClick={openCreateTab2Modal}
              className="min-h-[44px] px-4 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Ajukan Surat Lainnya</span>
            </button>
          )}
        </div>
      </div>

      {/* Toast Notice */}
      {toastMsg && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* ==================== TAB 1: SURAT UTAMA KEGIATAN ==================== */}
      {activeMainTab === "utama" && (
        <div className="space-y-4">
          {/* Collapsible Guidance Dropdown */}
          <div className="rounded-xl bg-[#FCF8F6] border border-[#E6DCD6] overflow-hidden">
            <button
              type="button"
              aria-expanded={showMainGuide}
              onClick={() => setShowMainGuide((v) => !v)}
              className="w-full px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF3EF] transition-colors cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <div className="p-1.5 rounded-lg bg-brand-burgundy/10 text-brand-burgundy shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <span className="font-serif text-sm sm:text-base font-bold text-wine-950">
                  Baca Panduan Surat Utama Kegiatan
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                  Wajib Baca Terlebih Dahulu
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-burgundy shrink-0">
                <span className="hidden sm:inline">
                  {showMainGuide ? "Tutup" : "Buka Panduan"}
                </span>
                {showMainGuide ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </span>
            </button>

            {showMainGuide && (
              <div className="px-3.5 sm:px-4 pb-4 pt-1 border-t border-[#EDE4DF] space-y-3">
                <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
                  Catat nama &amp; tanggal kegiatan terlebih dahulu sebagai jangkar pengingat untuk seluruh unit, Kakom, Kabid, Sekum, dan Top Management. Setiap kegiatan mencakup 4 paket dokumen berikut:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-white border border-[#E9E1DC]">
                    <strong className="text-wine-950 block">Surat Justifikasi (Opsional)</strong>
                    <span className="text-neutral-dark">Untuk penambahan jadwal atau ubah tanggal, tempat &amp; jam.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E9E1DC]">
                    <strong className="text-wine-950 block">Proposal Kegiatan · Target H-21</strong>
                    <span className="text-neutral-dark">Disarankan diajukan 21 hari sebelum tanggal acara.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E9E1DC]">
                    <strong className="text-wine-950 block">LPJ Kegiatan · Target H+5</strong>
                    <span className="text-neutral-dark">Maksimal 5 hari setelah kegiatan selesai. Tetap bisa diajukan jika lewat.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E9E1DC]">
                    <strong className="text-wine-950 block">Pengajuan TAK · Target H+5</strong>
                    <span className="text-neutral-dark">Maksimal 5 hari setelah kegiatan selesai. Akan diberi peringatan jika telat.</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Filter Bar */}
          <div className="p-3.5 rounded-2xl bg-white border border-[#E9E1DC] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "pending_review", label: "Perlu Review Sekum" },
                  { id: "revision", label: "Perlu Revisi" },
                  { id: "overdue", label: "Melewati Tenggat" },
                  { id: "done", label: "Lengkap Selesai" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setQuickFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    quickFilter === chip.id
                      ? "bg-brand-burgundy text-white border-brand-burgundy"
                      : "bg-[#FCF8F6] text-wine-800 border-[#E9E1DC] hover:border-brand-burgundy/40"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-wine-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama kegiatan atau unit..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:bg-white focus:outline-none focus:border-brand-burgundy"
                />
              </div>

              {mode === "organization" && (
                <>
                  {!(subordinatesOnly && (scopedCompartmentId || profile === "kakom" || profile === "staff")) && (
                    <div className="flex items-center gap-1.5">
                      <Filter className="w-3.5 h-3.5 text-wine-400 shrink-0" />
                      <select
                        aria-label="Filter tipe unit"
                        value={filterScopeType}
                        onChange={(e) => {
                          const next = e.target.value as
                            | "all"
                            | "unit_only"
                            | "compartment"
                            | "project";
                          setFilterScopeType(next);
                          if (next === "unit_only") {
                            setFilterCompartmentId("all");
                            setFilterProjectId("all");
                          } else if (next === "compartment") {
                            setFilterProjectId("all");
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                      >
                        <option value="all">
                          {subordinatesOnly
                            ? "Semua Bawahan (Kompartemen & Proker)"
                            : profile === "kabid" || scopedFieldId
                              ? "Semua (Bidang, Kompartemen & Proker)"
                              : "Semua (Kompartemen & Proker)"}
                        </option>
                        {!subordinatesOnly && !isMonitorGlobal && (
                          <option value="unit_only">
                            {profile === "kabid" || scopedFieldId
                              ? "Khusus Bidang Ini"
                              : "Khusus Kompartemen Ini"}
                          </option>
                        )}
                        {(isMonitorGlobal || profile === "kabid" || Boolean(scopedFieldId)) && (
                          <option value="compartment">Kompartemen Bawahan</option>
                        )}
                        <option value="project">Program Kerja</option>
                      </select>
                    </div>
                  )}

                  {(isMonitorGlobal || (profile === "kabid" && permissions?.managedFieldId) || Boolean(scopedFieldId)) &&
                    filterScopeType !== "unit_only" && (
                      <>
                        {isMonitorGlobal && (
                          <select
                            aria-label="Filter Bidang"
                            value={filterFieldId}
                            onChange={(e) => {
                              setFilterFieldId(e.target.value);
                              setFilterCompartmentId("all");
                              setFilterProjectId("all");
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                          >
                            <option value="all">Semua Bidang</option>
                            {store.fields
                              .filter((f) => !activeCabinetId || f.cabinet_id === activeCabinetId)
                              .map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                          </select>
                        )}

                        <select
                          aria-label="Filter Kompartemen"
                          value={filterCompartmentId}
                          onChange={(e) => {
                            setFilterCompartmentId(e.target.value);
                            setFilterProjectId("all");
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                        >
                          <option value="all">Semua Kompartemen</option>
                          {store.compartments
                            .filter((c) => {
                              if (activeCabinetId && c.cabinet_id !== activeCabinetId) return false;
                              const targetFld = scopedFieldId || (!isMonitorGlobal && profile === "kabid" ? permissions?.managedFieldId : null);
                              if (targetFld) return c.field_id === targetFld;
                              return filterFieldId === "all" || c.field_id === filterFieldId;
                            })
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                      </>
                    )}

                  {filterScopeType !== "unit_only" &&
                    filterScopeType !== "compartment" &&
                    unitProjects.length > 0 && (
                      <select
                        aria-label="Filter Program Kerja"
                        value={filterProjectId}
                        onChange={(e) => setFilterProjectId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                      >
                        <option value="all">Semua Program Kerja</option>
                        {unitProjects
                          .filter((p) => {
                            if (filterCompartmentId !== "all") {
                              return p.compartment_id === filterCompartmentId;
                            }
                            if (filterFieldId !== "all") {
                              return p.field_id === filterFieldId;
                            }
                            return true;
                          })
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              Proker: {p.name}
                            </option>
                          ))}
                      </select>
                    )}
                </>
              )}
            </div>
          </div>

          {/* Activity List (Expandable Cards + Sekum 4-Column Matrix Strip) */}
          {filteredActivities.length === 0 ? (
            <div className="p-6 sm:p-8 rounded-xl bg-white border border-dashed border-[#E6DCD6] text-center space-y-2.5">
              <FileText className="w-9 h-9 text-wine-300 mx-auto" />
              <div className="space-y-1">
                <p className="font-serif text-base font-bold text-wine-950">
                  Belum ada kegiatan surat tercatat
                </p>
                <p className="text-xs sm:text-sm text-neutral-dark max-w-md mx-auto">
                  Klik tombol <strong>Tambah Kegiatan</strong> untuk mencatat nama dan tanggal acara, lalu ajukan dokumen Proposal, Justifikasi, LPJ, maupun TAK ke Sekum.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden shadow-sm">
              <div className="px-3.5 py-2.5 border-b border-[#EDE4DF] bg-[#FAF6F3] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E524E]">
                <span className="font-semibold text-wine-950">
                  Daftar Kegiatan &amp; Paket Surat Utama ({filteredActivities.length})
                </span>
                <span>
                  Klik <strong>Detail</strong> untuk membuka rincian dokumen dengan cabang tabel di bawah baris.
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[920px]">
                  <thead>
                    <tr className="bg-[#FCF8F6] border-b border-[#EDE4DF] text-[11px] font-mono uppercase tracking-wider text-wine-700">
                      <th className="py-2.5 px-3 w-10">No</th>
                      <th className="py-2.5 px-3">Kegiatan &amp; Asal Unit</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Tanggal Acara</th>
                      <th className="py-2.5 px-3">Proposal</th>
                      <th className="py-2.5 px-3">Justifikasi</th>
                      <th className="py-2.5 px-3">LPJ</th>
                      <th className="py-2.5 px-3">TAK</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDE4DF]">
                    {filteredActivities.map((act, idx) => {
                      const isExpanded = Boolean(expandedActivityIds[act.id]);
                      const docsByType = docsByActivityId.get(act.id) ?? {};
                      const summaryMeta = getActivitySummaryMeta(act, docsByType, todayIso);
                      const canMutateAct =
                        canCreateActivity &&
                        !isSekum &&
                        !permissions?.isTopManagement &&
                        (act.created_by === currentUser?.id ||
                          (act.project_id
                            ? permissions?.managedProjectIds.includes(act.project_id)
                            : false) ||
                          (act.compartment_id
                            ? permissions?.managedCompartmentIds.includes(act.compartment_id)
                            : false) ||
                          (act.field_id
                            ? permissions?.managedFieldIds.includes(act.field_id)
                            : false));
                      const hasLockedDocs = Object.values(docsByType).some((d) =>
                        d && isDocDoneStatus(d.status),
                      );
                      const actProj = act.project_id
                        ? store.projects.find((p) => p.id === act.project_id)
                        : null;
                      const actCompId = act.compartment_id || actProj?.compartment_id || null;
                      const actComp = actCompId
                        ? store.compartments.find((c) => c.id === actCompId)
                        : null;
                      const originText = actProj
                        ? actComp
                          ? `Proker: ${actProj.name} · ${actComp.name}`
                          : `Proker: ${actProj.name}`
                        : actComp
                          ? actComp.name
                          : act.unit_name;

                      return (
                        <Fragment key={act.id}>
                          {/* Parent Activity Row */}
                          <tr
                            className={`transition-colors align-top ${
                              isExpanded ? "bg-[#FAF6F3]/80" : "hover:bg-[#FCF8F6]/70"
                            }`}
                          >
                            <td className="py-3 px-3 font-mono text-xs font-bold text-wine-700 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-3 min-w-[240px] max-w-[300px]">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    title={originText}
                                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#FCF8F6] border border-[#E9E1DC] text-wine-800 whitespace-nowrap max-w-[170px] sm:max-w-[210px] truncate"
                                  >
                                    {originText}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap inline-flex items-center gap-1 ${summaryMeta.tone}`}
                                  >
                                    {(summaryMeta.hasOverdue || summaryMeta.hasRevision) && (
                                      <AlertTriangle className="w-2.5 h-2.5" />
                                    )}
                                    {summaryMeta.label}
                                  </span>
                                </div>
                                <strong className="font-serif text-sm font-bold text-wine-950 block leading-snug">
                                  {act.activity_name}
                                </strong>
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-wine-950">
                                <Calendar className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                                {formatDateId(act.activity_date)}
                              </span>
                              {(() => {
                                const eventDaysLeft = diffDaysIso(act.activity_date, todayIso);
                                const eventCountdown =
                                  eventDaysLeft > 0
                                    ? `Sisa ${eventDaysLeft} hari lagi`
                                    : eventDaysLeft === 0
                                      ? "Berlangsung hari ini"
                                      : `${Math.abs(eventDaysLeft)} hari lalu`;
                                return (
                                  <span
                                    className={`block text-[10px] mt-0.5 font-medium ${
                                      eventDaysLeft === 0
                                        ? "text-amber-800"
                                        : eventDaysLeft > 0 && eventDaysLeft <= 7
                                          ? "text-brand-burgundy"
                                          : "text-[#5E524E]"
                                    }`}
                                  >
                                    {eventCountdown}
                                  </span>
                                );
                              })()}
                            </td>

                            {EXPANDED_DOC_ORDER.map((docType) => {
                              const doc = docsByType[docType];
                              const meta = getDocDeadlineMeta(
                                act.activity_date,
                                docType,
                                doc,
                                todayIso,
                              );
                              const remainingText = formatRemainingDaysLabel(meta.daysLeft);
                              return (
                                <td key={docType} className="py-3 px-2.5 whitespace-nowrap align-top">
                                  <div className="space-y-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (doc) {
                                          openDocProgressModal(doc);
                                        } else {
                                          setExpandedActivityIds((p) => ({
                                            ...p,
                                            [act.id]: true,
                                          }));
                                        }
                                      }}
                                      className={`w-full text-left px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center justify-between gap-1 cursor-pointer transition-colors hover:border-brand-burgundy/50 ${pillToneForDocState(
                                        meta.state,
                                      )}`}
                                    >
                                      <span className="truncate">{meta.badgeText}</span>
                                      {meta.state === "done" && (
                                        <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" />
                                      )}
                                    </button>
                                    <span
                                      className={`block text-[10px] px-1 leading-tight tabular-nums ${
                                        meta.state === "overdue"
                                          ? "text-rose-700 font-semibold"
                                          : meta.state === "warning"
                                            ? "text-amber-800 font-medium"
                                            : "text-[#5E524E]"
                                      }`}
                                    >
                                      {meta.targetDateIso ? (
                                        <>
                                          {formatDateId(meta.targetDateIso)}
                                          {remainingText ? ` · ${remainingText}` : ""}
                                        </>
                                      ) : (
                                        "Jika ada perubahan"
                                      )}
                                    </span>
                                  </div>
                                </td>
                              );
                            })}

                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {canMutateAct && (
                                  <button
                                    type="button"
                                    onClick={() => openSubmitPackagesModal(act, "proposal")}
                                    className="min-h-[34px] px-3 py-1 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>Ajukan</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                )}

                                {canMutateAct && (
                                  <button
                                    type="button"
                                    onClick={() => openEditActivity(act)}
                                    title="Edit nama atau tanggal kegiatan"
                                    aria-label="Edit nama atau tanggal kegiatan"
                                    className="min-h-[34px] px-2.5 py-1 rounded-full bg-[#FCF8F6] hover:bg-white border border-[#E9E1DC] text-wine-800 text-[11px] font-medium inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}

                                {canMutateAct && !hasLockedDocs && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteActivity(act)}
                                    title="Hapus kegiatan"
                                    aria-label="Hapus kegiatan"
                                    className="min-h-[34px] px-2.5 py-1 rounded-full bg-[#FCF8F6] hover:bg-rose-50 border border-[#E9E1DC] hover:border-rose-200 text-rose-700 text-[11px] font-medium inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  onClick={() => toggleExpand(act.id)}
                                  className={`min-h-[34px] px-3 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                    isExpanded
                                      ? "bg-wine-950 text-white border-wine-950"
                                      : "bg-white hover:bg-[#FCF8F6] text-wine-950 border-[#E9E1DC]"
                                  }`}
                                >
                                  <span>Detail</span>
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Expanded Tree-Branch Sub-Table Row */}
                          {isExpanded && (
                            <tr className="bg-[#FAF6F3]/90">
                              <td colSpan={8} className="p-0 border-t border-[#EDE4DF]">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="border-b border-[#EDE4DF] bg-[#F5ECE7]/70 text-[10px] font-mono uppercase tracking-wider text-wine-700">
                                      <th className="py-2 pl-12 pr-3 w-[230px]">
                                        Rincian Dokumen
                                      </th>
                                      <th className="py-2 px-3 w-[150px]">Status</th>
                                      <th className="py-2 px-3 w-[150px]">Ceklis &amp; Jalur</th>
                                      <th className="py-2 px-3">Batas Pengajuan &amp; Catatan</th>
                                      <th className="py-2 px-3 text-right w-[210px]">Aksi Dokumen</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {EXPANDED_DOC_ORDER.map((docType, docIdx) => {
                                      const cfg = DOC_TYPES_CONFIG.find((c) => c.type === docType)!;
                                      const doc = docsByType[docType];
                                      const meta = getDocDeadlineMeta(
                                        act.activity_date,
                                        docType,
                                        doc,
                                        todayIso,
                                      );
                                      const checklist = doc?.checklist || [];
                                      const checkedCount = checklist.filter((c) => c.checked).length;
                                      const isLastDoc = docIdx === EXPANDED_DOC_ORDER.length - 1;

                                      return (
                                        <tr
                                          key={docType}
                                          className={`hover:bg-white/75 transition-colors ${
                                            !isLastDoc ? "border-b border-[#EDE4DF]/80" : ""
                                          }`}
                                        >
                                          {/* Tree Spine (|) + Arrow (>) + Document Label */}
                                          <td className="relative py-2.5 pl-12 pr-3 align-middle">
                                            {/* Vertical spine line (|) */}
                                            <span
                                              aria-hidden="true"
                                              className={`absolute left-6 w-[2px] bg-[#C9B3A9] ${
                                                isLastDoc ? "top-0 h-1/2" : "top-0 bottom-0"
                                              }`}
                                            />
                                            {/* Horizontal branch + Arrow (>) */}
                                            <span
                                              aria-hidden="true"
                                              className="absolute left-6 top-1/2 -translate-y-1/2 flex items-center"
                                            >
                                              <span className="w-3 h-[2px] bg-[#C9B3A9]" />
                                              <ChevronRight className="w-3.5 h-3.5 text-[#8C563E] -ml-1" />
                                            </span>
                                            <strong className="font-serif text-xs sm:text-sm font-bold text-wine-950 block">
                                              {cfg.label}
                                            </strong>
                                          </td>

                                          <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                                            <span
                                              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border inline-flex items-center ${pillToneForDocState(
                                                meta.state,
                                              )}`}
                                            >
                                              {meta.badgeText}
                                            </span>
                                          </td>

                                          <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                                            {doc ? (
                                              <div className="space-y-0.5">
                                                <span className="text-[11px] font-mono font-semibold text-wine-700 bg-white px-2 py-0.5 rounded-full border border-[#E9E1DC] inline-block">
                                                  {checkedCount}/{checklist.length} ceklis
                                                </span>
                                                {doc.routing && (
                                                  <span className="block text-[10px] text-[#5E524E]">
                                                    {doc.routing}
                                                  </span>
                                                )}
                                              </div>
                                            ) : (
                                              <span className="text-[11px] text-[#8C7B75]">—</span>
                                            )}
                                          </td>

                                          <td className="py-2.5 px-3 align-middle">
                                            <p
                                              className={`text-xs ${
                                                meta.state === "overdue" ||
                                                meta.state === "revision"
                                                  ? "text-rose-700 font-medium"
                                                  : "text-neutral-dark"
                                              }`}
                                            >
                                              {meta.detailText}
                                            </p>
                                            {doc?.reviewer_notes && (
                                              <p className="text-[11px] text-rose-800 bg-rose-50/80 border border-rose-200 rounded-lg px-2.5 py-1 mt-1">
                                                <strong>
                                                  {doc.status === "revision_needed"
                                                    ? "Revisi Sekum:"
                                                    : "Catatan Sekum:"}
                                                </strong>{" "}
                                                {doc.reviewer_notes}
                                              </p>
                                            )}
                                          </td>

                                          <td className="py-2.5 px-3 text-right whitespace-nowrap align-middle">
                                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                              {doc?.document_url && (
                                                <a
                                                  href={doc.document_url}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="min-h-[32px] px-2.5 py-1 rounded-full bg-white hover:bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 text-[11px] font-semibold inline-flex items-center gap-1"
                                                >
                                                  <ExternalLink className="w-3 h-3" />
                                                  <span>Link</span>
                                                </a>
                                              )}

                                              {doc ? (
                                                <>
                                                  <button
                                                    type="button"
                                                    onClick={() => openDocProgressModal(doc)}
                                                    className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                                                      isSekum
                                                        ? "bg-brand-burgundy text-white border-brand-burgundy hover:bg-brand-darkWine"
                                                        : "bg-white text-wine-950 border-[#E9E1DC] hover:border-brand-burgundy/40"
                                                    }`}
                                                  >
                                                    <FileCheck2 className="w-3 h-3" />
                                                    <span>
                                                      {isSekum ? "Review" : "Progres"}
                                                    </span>
                                                  </button>
                                                  {doc.status === "revision_needed" &&
                                                    canMutateAct && (
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          openSubmitPackagesModal(act, docType)
                                                        }
                                                        className="min-h-[32px] px-3 py-1 rounded-full bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                                      >
                                                        <RotateCcw className="w-3 h-3" />
                                                        <span>Revisi</span>
                                                      </button>
                                                    )}
                                                </>
                                              ) : (
                                                canMutateAct && (
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      openSubmitPackagesModal(act, docType)
                                                    }
                                                    className="min-h-[32px] px-3 py-1 rounded-full bg-brand-burgundy/10 hover:bg-brand-burgundy text-brand-burgundy hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                                  >
                                                    <Send className="w-3 h-3" />
                                                    <span>Ajukan {cfg.shortLabel}</span>
                                                  </button>
                                                )
                                              )}
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: SURAT PENDUKUNG & LAINNYA (NON-UTAMA) ==================== */}
      {activeMainTab === "tab2" && (
        <div className="space-y-4">
          {/* Collapsible Guidance Dropdown */}
          <div className="rounded-xl bg-[#FCF8F6] border border-[#E6DCD6] overflow-hidden">
            <button
              type="button"
              aria-expanded={showTab2Guide}
              onClick={() => setShowTab2Guide((v) => !v)}
              className="w-full px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF3EF] transition-colors cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <div className="p-1.5 rounded-lg bg-brand-burgundy/10 text-brand-burgundy shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <span className="font-serif text-sm sm:text-base font-bold text-wine-950">
                  Baca Panduan Surat Pendukung
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                  Wajib Baca Terlebih Dahulu
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-burgundy shrink-0">
                <span className="hidden sm:inline">
                  {showTab2Guide ? "Tutup" : "Buka Panduan"}
                </span>
                {showTab2Guide ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </span>
            </button>

            {showTab2Guide && (
              <div className="px-3.5 sm:px-4 pb-4 pt-1 border-t border-[#EDE4DF] space-y-3">
                <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
                  Gunakan tab ini untuk seluruh persuratan selain paket utama kegiatan (Proposal/Justifikasi/LPJ/TAK). Seluruh pengajuan dipantau dan diverifikasi kebutuhannya oleh Sekum secara real-time.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-white border border-[#E9E1DC] space-y-1">
                    <strong className="text-wine-950 block">Surat Internal</strong>
                    <p className="text-neutral-dark leading-relaxed">
                      Semua bentuk <strong>Sertifikat</strong>, <strong>MoU (Panitia)</strong>, dan <strong>Surat Keputusan (SK)</strong>.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white border border-[#E9E1DC] space-y-1">
                    <strong className="text-wine-950 block">Surat Eksternal</strong>
                    <p className="text-neutral-dark leading-relaxed">
                      <strong>Peminjaman</strong> (ruangan/fasilitas/kendaraan), <strong>Undangan</strong>, <strong>TOR</strong>, <strong>MoU (Pihak Luar)</strong>, <strong>Permohonan</strong>, <strong>Dispensasi</strong>, <strong>Surat Pengantar</strong> (sponsor/proposal), serta <strong>Pemberitahuan &amp; Izin Kegiatan</strong>.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Filter & Search Bar Tab 2 */}
          <div className="p-3.5 rounded-2xl bg-white border border-[#E9E1DC] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Semua Status" },
                  { id: "pending_review", label: "Perlu Review Sekum" },
                  { id: "revision", label: "Perlu Revisi" },
                  { id: "done", label: "Selesai" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setTab2FilterStatus(chip.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    tab2FilterStatus === chip.id
                      ? "bg-brand-burgundy text-white border-brand-burgundy"
                      : "bg-[#FCF8F6] text-wine-800 border-[#E9E1DC] hover:border-brand-burgundy/40"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-wine-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tab2Search}
                  onChange={(e) => setTab2Search(e.target.value)}
                  placeholder="Cari nama surat, jenis surat, atau pengaju..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:bg-white focus:outline-none focus:border-brand-burgundy"
                />
              </div>

              <select
                aria-label="Filter tipe surat"
                value={tab2FilterScope}
                onChange={(e) =>
                  setTab2FilterScope(
                    e.target.value as "all" | "internal" | "external",
                  )
                }
                className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
              >
                <option value="all">Semua Tipe (Internal &amp; Eksternal)</option>
                <option value="internal">Hanya Internal</option>
                <option value="external">Hanya Eksternal</option>
              </select>

              {mode === "organization" &&
                !(subordinatesOnly && (scopedCompartmentId || profile === "kakom" || profile === "staff")) && (
                  <select
                    aria-label="Filter sumber unit Tab 2"
                    value={tab2FilterOrigin}
                    onChange={(e) => {
                      const next = e.target.value as
                        | "all"
                        | "unit_only"
                        | "compartment"
                        | "project";
                      setTab2FilterOrigin(next);
                      if (next === "unit_only") {
                        setTab2FilterCompartmentId("all");
                        setTab2FilterProjectId("all");
                      } else if (next === "compartment") {
                        setTab2FilterProjectId("all");
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                  >
                    <option value="all">
                      {subordinatesOnly
                        ? "Semua Bawahan (Kompartemen & Proker)"
                        : profile === "kabid" || scopedFieldId
                          ? "Semua (Bidang, Kompartemen & Proker)"
                          : "Semua (Kompartemen & Proker)"}
                    </option>
                    {!subordinatesOnly && !isMonitorGlobal && (
                      <option value="unit_only">
                        {profile === "kabid" || scopedFieldId
                          ? "Khusus Bidang Ini"
                          : "Khusus Kompartemen Ini"}
                      </option>
                    )}
                    {(isMonitorGlobal || profile === "kabid" || Boolean(scopedFieldId)) && (
                      <option value="compartment">Kompartemen Bawahan</option>
                    )}
                    <option value="project">Program Kerja</option>
                  </select>
                )}

              {mode === "organization" &&
                (isMonitorGlobal || (profile === "kabid" && permissions?.managedFieldId) || Boolean(scopedFieldId)) &&
                tab2FilterOrigin !== "unit_only" && (
                  <>
                    {isMonitorGlobal && (
                      <select
                        aria-label="Filter Bidang Tab 2"
                        value={tab2FilterFieldId}
                        onChange={(e) => {
                          setTab2FilterFieldId(e.target.value);
                          setTab2FilterCompartmentId("all");
                          setTab2FilterProjectId("all");
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                      >
                        <option value="all">Semua Bidang</option>
                        {store.fields
                          .filter((f) => !activeCabinetId || f.cabinet_id === activeCabinetId)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </select>
                    )}

                    <select
                      aria-label="Filter Kompartemen Tab 2"
                      value={tab2FilterCompartmentId}
                      onChange={(e) => {
                        setTab2FilterCompartmentId(e.target.value);
                        setTab2FilterProjectId("all");
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                    >
                      <option value="all">Semua Kompartemen</option>
                      {store.compartments
                        .filter((c) => {
                          if (activeCabinetId && c.cabinet_id !== activeCabinetId) return false;
                          const targetFld = scopedFieldId || (!isMonitorGlobal && profile === "kabid" ? permissions?.managedFieldId : null);
                          if (targetFld) return c.field_id === targetFld;
                          return tab2FilterFieldId === "all" || c.field_id === tab2FilterFieldId;
                        })
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </>
                )}

              {mode === "organization" &&
                tab2FilterOrigin !== "unit_only" &&
                tab2FilterOrigin !== "compartment" &&
                unitProjects.length > 0 && (
                  <select
                    aria-label="Filter Program Kerja Tab 2"
                    value={tab2FilterProjectId}
                    onChange={(e) => setTab2FilterProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs bg-[#FCF8F6] focus:outline-none focus:border-brand-burgundy"
                  >
                    <option value="all">Semua Program Kerja</option>
                    {unitProjects
                      .filter((p) => {
                        if (tab2FilterCompartmentId !== "all") {
                          return p.compartment_id === tab2FilterCompartmentId;
                        }
                        if (tab2FilterFieldId !== "all") {
                          return p.field_id === tab2FilterFieldId;
                        }
                        return true;
                      })
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          Proker: {p.name}
                        </option>
                      ))}
                  </select>
                )}
            </div>
          </div>

          {/* Tabel Pengajuan Surat Lainnya */}
          {filteredTab2Letters.length === 0 ? (
            <div className="p-6 sm:p-8 rounded-xl bg-white border border-dashed border-[#E6DCD6] text-center space-y-2.5">
              <FileText className="w-9 h-9 text-wine-300 mx-auto" />
              <div className="space-y-1">
                <p className="font-serif text-base font-bold text-wine-950">
                  Belum ada pengajuan surat pendukung
                </p>
                <p className="text-xs sm:text-sm text-neutral-dark max-w-md mx-auto">
                  Klik <strong>Ajukan Surat Lainnya</strong> untuk mengajukan sertifikat, peminjaman, undangan, MoU, TOR, permohonan, maupun izin kegiatan ke Sekum.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[780px]">
                  <thead>
                    <tr className="bg-[#FCF8F6] border-b border-[#EDE4DF] text-[11px] font-mono uppercase tracking-wider text-wine-700">
                      <th className="py-2.5 px-3 w-10">No</th>
                      <th className="py-2.5 px-3">Tipe</th>
                      <th className="py-2.5 px-3">Jenis Surat</th>
                      <th className="py-2.5 px-3">Nama Surat</th>
                      <th className="py-2.5 px-3">Pengaju</th>
                      <th className="py-2.5 px-3">Progres &amp; Status</th>
                      <th className="py-3.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EAE6]">
                    {filteredTab2Letters.map((letter, idx) => {
                      const statusMeta = tab2StatusMeta(letter);
                      const checked = (letter.checklist || []).filter((c) => c.checked).length;
                      const total = (letter.checklist || []).length;
                      const canResubmit =
                        !isSekum &&
                        !permissions?.isTopManagement &&
                        letter.status === "revision_needed" &&
                        (letter.submitter_user_id === currentUser?.id ||
                          (letter.project_id
                            ? permissions?.managedProjectIds.includes(letter.project_id)
                            : false) ||
                          (letter.compartment_id
                            ? permissions?.managedCompartmentIds.includes(letter.compartment_id)
                            : false) ||
                          (letter.field_id
                            ? permissions?.managedFieldIds.includes(letter.field_id)
                            : false));

                      return (
                        <tr
                          key={letter.id}
                          className="hover:bg-[#FCF8F6]/70 transition-colors align-top"
                        >
                          <td className="py-3.5 px-4 font-mono text-xs font-bold text-wine-700">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                                letter.destination_scope === "external"
                                  ? "bg-amber-50 text-amber-900 border-amber-200"
                                  : "bg-[#FCF8F6] text-wine-900 border-[#E9E1DC]"
                              }`}
                            >
                              {letter.destination_scope === "external" ? "Eksternal" : "Internal"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-medium text-wine-950 space-y-1">
                            <span className="block">{letter.destination_target || "-"}</span>
                            <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-800">
                              {letter.routing === "Untuk Ditmawa"
                                ? "Surat Ditmawa"
                                : letter.description
                                  ? `Surat Umum → ${letter.description}`
                                  : "Surat Umum"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 max-w-[260px]">
                            <strong className="font-semibold text-wine-950 block">
                              {letter.title}
                            </strong>
                            {letter.document_url && (
                              <a
                                href={letter.document_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-burgundy hover:underline mt-0.5"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Buka Link Surat</span>
                              </a>
                            )}
                            {letter.reviewer_notes && (
                              <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 mt-1">
                                Revisi: {letter.reviewer_notes}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <span className="font-semibold text-wine-950 block">
                              {letter.submitter_name || letter.unit_name}
                            </span>
                            {(() => {
                              const lProj = letter.project_id
                                ? store.projects.find((p) => p.id === letter.project_id)
                                : null;
                              const lCompId = letter.compartment_id || lProj?.compartment_id || null;
                              const lComp = lCompId
                                ? store.compartments.find((c) => c.id === lCompId)
                                : null;
                              const lField = letter.field_id
                                ? store.fields.find((f) => f.id === letter.field_id)
                                : null;
                              const originLabel = lProj
                                ? lComp
                                  ? `Proker: ${lProj.name} · ${lComp.name}`
                                  : `Proker: ${lProj.name}`
                                : lComp
                                  ? lComp.name
                                  : lField
                                    ? lField.name
                                    : letter.unit_name;
                              return (
                                <span className="inline-flex items-center mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-800">
                                  {originLabel}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="space-y-1">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusMeta.tone}`}
                              >
                                {statusMeta.label === "Selesai" ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : statusMeta.label === "Perlu Revisi" ? (
                                  <AlertTriangle className="w-3 h-3" />
                                ) : (
                                  <Clock className="w-3 h-3" />
                                )}
                                <span>{statusMeta.label}</span>
                              </span>
                              <div className="text-[11px] font-mono text-neutral-dark">
                                Kebutuhan: {checked}/{total}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openDocProgressModal(letter)}
                                className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 border cursor-pointer ${
                                  isSekum
                                    ? "bg-brand-burgundy text-white border-brand-burgundy hover:bg-brand-darkWine"
                                    : "bg-white text-wine-950 border-[#E9E1DC] hover:border-brand-burgundy/40"
                                }`}
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                <span>
                                  {isSekum ? "Ceklis & Review" : "Pantau Progres"}
                                </span>
                              </button>
                              {canResubmit && (
                                <button
                                  type="button"
                                  onClick={() => openResubmitTab2Modal(letter)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-full bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Ajukan Ulang</span>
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
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL 1: TAMBAH / EDIT KEGIATAN ==================== */}
      <EditorialModal
        isOpen={activityModalOpen}
        onClose={() => setActivityModalOpen(false)}
        title={editingActivity ? "Ubah Agenda Kegiatan Surat" : "Tambah Kegiatan Persuratan"}
        subtitle="Nama & tanggal kegiatan menjadi jangkar pengingat Proposal (H-21) dan LPJ/TAK (H+5)."
      >
        <form onSubmit={handleSaveActivity} className="space-y-4">
          {actError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
              {actError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 block">
              Nama Kegiatan <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={actName}
              onChange={(e) => setActName(e.target.value)}
              placeholder="Contoh: Telkom Young Entrepreneur Expo 2027"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 block">
              Tanggal Pelaksanaan Kegiatan <span className="text-rose-600">*</span>
            </label>
            <input
              type="date"
              required
              value={actDate}
              onChange={(e) => setActDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
            />
            {actDate && (
              <p className="text-[11px] text-neutral-dark">
                Pengingat otomatis: Proposal <strong>{formatDateId(addDaysIso(actDate, -21))}</strong> (H-21) · LPJ &amp; TAK <strong>{formatDateId(addDaysIso(actDate, 5))}</strong> (H+5).
              </p>
            )}
          </div>

          {!editingActivity && mode === "organization" && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Unit / Program Kerja Terkait
              </label>
              <select
                value={actTargetScope}
                onChange={(e) => setActTargetScope(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm bg-white focus:outline-none focus:border-brand-burgundy"
              >
                {!subordinatesOnly && permissions?.managedCompartmentId && (
                  <option value={`compartment:${permissions.managedCompartmentId}`}>
                    Unit Kompartemen Saya
                  </option>
                )}
                {!subordinatesOnly && permissions?.managedFieldId && (
                  <option value={`field:${permissions.managedFieldId}`}>
                    Unit Bidang Saya
                  </option>
                )}
                {isSekum &&
                  store.compartments
                    .filter((c) => !activeCabinetId || c.cabinet_id === activeCabinetId)
                    .map((c) => (
                      <option key={c.id} value={`compartment:${c.id}`}>
                        Kompartemen: {c.name}
                      </option>
                    ))}
                {unitProjects.map((p) => (
                  <option key={p.id} value={`project:${p.id}`}>
                    Proker: {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActivityModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-full border border-[#E9E1DC] text-xs font-semibold text-wine-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={actSaving}
              className="min-h-[44px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {actSaving
                ? "Menyimpan..."
                : editingActivity
                  ? "Simpan Perubahan"
                  : "Simpan Kegiatan"}
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* ==================== MODAL 2: AJUKAN SURAT (4 TAB) ==================== */}
      <EditorialModal
        isOpen={Boolean(submitActivityTarget)}
        onClose={() => setSubmitActivityTarget(null)}
        maxWidth="xl"
        title={`Ajukan Surat — ${submitActivityTarget?.activity_name ?? ""}`}
        subtitle={
          submitActivityTarget
            ? `Tanggal Kegiatan: ${formatDateId(submitActivityTarget.activity_date)} · Centang & isi satu atau beberapa tab yang ingin diajukan ke Sekum.`
            : undefined
        }
      >
        {submitActivityTarget && (
          <form onSubmit={handleSubmitPackages} className="space-y-4">
            {/* 4 Sub-tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
              {DOC_TYPES_CONFIG.map((cfg) => {
                const draft = packageDrafts[cfg.type];
                const existing = docsByActivityId.get(submitActivityTarget.id)?.[cfg.type];
                const isRevision = existing?.status === "revision_needed";
                const isDoneOrPending =
                  existing && !["draft", "revision_needed"].includes(existing.status);
                const isActive = activePackageTab === cfg.type;

                return (
                  <button
                    key={cfg.type}
                    type="button"
                    onClick={() => setActivePackageTab(cfg.type)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      isActive
                        ? "bg-brand-burgundy text-white shadow-sm"
                        : "text-wine-900 hover:bg-white"
                    }`}
                  >
                    <span className="truncate max-w-full">
                      {cfg.shortLabel}
                      {cfg.optional ? " (Ops.)" : ""}
                    </span>
                    <span
                      className={`text-[10px] font-medium ${
                        isActive
                          ? "text-white/90"
                          : isDoneOrPending
                            ? "text-emerald-700"
                            : isRevision
                              ? "text-rose-700"
                              : draft.enabled
                                ? "text-brand-burgundy"
                                : "text-wine-500"
                      }`}
                    >
                      {isDoneOrPending
                        ? isDocDoneStatus(existing?.status)
                          ? "Selesai ✓"
                          : "Proses Review"
                        : isRevision
                          ? "Revisi !"
                          : draft.enabled
                            ? "Siap Kirim ✓"
                            : "Belum dipilih"}
                    </span>
                  </button>
                );
              })}
            </div>

            {submitError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                {submitError}
              </div>
            )}

            {/* Deadline Note for active package tab */}
            {(() => {
              const meta = getDocDeadlineMeta(
                submitActivityTarget.activity_date,
                activePackageTab,
                currentTabExisting,
                todayIso,
              );
              return (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${pillToneForDocState(
                    meta.state,
                  )}`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">{selectedTabConfig.description}</p>
                    <p>{meta.detailText}</p>
                    {currentTabExisting?.reviewer_notes && (
                      <p className="text-rose-900 font-semibold pt-1">
                        {currentTabExisting.status === "revision_needed"
                          ? "Alasan Revisi dari Sekum:"
                          : "Catatan Sekum:"}{" "}
                        {currentTabExisting.reviewer_notes}
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}

            {isCurrentTabLocked && currentTabExisting ? (
              <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2 text-xs">
                <p className="font-semibold text-wine-950">
                  {selectedTabConfig.label} sudah diajukan (Status: {currentTabExisting.status}).
                </p>
                <p className="text-neutral-dark">
                  Tautan dokumen:{" "}
                  <a
                    href={currentTabExisting.document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand-burgundy underline break-all"
                  >
                    {currentTabExisting.document_url}
                  </a>
                </p>
                <p className="text-neutral-dark">
                  Anda dapat beralih ke tab lain di atas jika ingin mengajukan dokumen lainnya, atau gunakan tombol <strong>Lihat Progres</strong> untuk memantau ceklis Sekum.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={packageDrafts[activePackageTab].enabled}
                    onChange={(e) =>
                      updateCurrentTabDraft((prev) => ({
                        ...prev,
                        enabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-brand-burgundy"
                  />
                  <span className="text-xs sm:text-sm font-semibold text-wine-950">
                    Sertakan {selectedTabConfig.label} dalam pengajuan ini
                  </span>
                </label>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-wine-950 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-brand-burgundy" />
                    <span>Link Surat / Dokumen (Google Docs / Drive)</span>
                  </label>
                  <input
                    type="url"
                    value={packageDrafts[activePackageTab].document_external_url}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateCurrentTabDraft((prev) => ({
                        ...prev,
                        document_external_url: val,
                        enabled: val.trim().length > 0 ? true : prev.enabled,
                      }));
                    }}
                    placeholder="https://docs.google.com/document/d/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-wine-950 block">
                    Keterangan Singkat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={packageDrafts[activePackageTab].description}
                    onChange={(e) =>
                      updateCurrentTabDraft((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Catatan tambahan untuk Sekum..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-xs sm:text-sm focus:outline-none focus:border-brand-burgundy"
                  />
                </div>

                {/* Checklist Kebutuhan */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-wine-950">
                      Kebutuhan Surat (Akan diceklis oleh Sekum)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentTabDraft((prev) => ({
                          ...prev,
                          checklists: [...prev.checklists, ""],
                        }))
                      }
                      className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Item</span>
                    </button>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {packageDrafts[activePackageTab].checklists.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateCurrentTabDraft((prev) => {
                              const next = [...prev.checklists];
                              next[idx] = val;
                              return { ...prev, checklists: next };
                            });
                          }}
                          placeholder={`Kebutuhan ${idx + 1}...`}
                          className="flex-1 px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs focus:outline-none focus:border-brand-burgundy"
                        />
                        {packageDrafts[activePackageTab].checklists.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateCurrentTabDraft((prev) => ({
                                ...prev,
                                checklists: prev.checklists.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label="Hapus item kebutuhan"
                            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-[#E9E1DC]">
              <span className="text-[11px] text-neutral-dark">
                Tab aktif terpilih siap dikirim:{" "}
                <strong>
                  {DOC_TYPES_CONFIG.filter((c) => {
                    const ex = docsByActivityId.get(submitActivityTarget.id)?.[c.type];
                    const ed = !ex || ex.status === "draft" || ex.status === "revision_needed";
                    return ed && packageDrafts[c.type].enabled;
                  })
                    .map((c) => c.shortLabel)
                    .join(", ") || "Belum ada"}
                </strong>
              </span>
              <div className="flex items-center gap-2 self-end">
                <button
                  type="button"
                  onClick={() => setSubmitActivityTarget(null)}
                  className="min-h-[44px] px-4 py-2 rounded-full border border-[#E9E1DC] text-xs font-semibold text-wine-800 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={submitSaving}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitSaving ? "Mengirim..." : "Kirim ke Sekum"}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </EditorialModal>

      {/* ==================== MODAL 3: LIHAT PROGRES / CEKLIS SEKUM ==================== */}
      <EditorialModal
        isOpen={Boolean(selectedDoc)}
        onClose={() => setSelectedDocId(null)}
        maxWidth="lg"
        title={selectedDoc?.title ?? "Detail Progres Surat"}
        subtitle={
          selectedDoc
            ? `${selectedDoc.unit_name} · Status: ${selectedDoc.status}`
            : undefined
        }
      >
        {selectedDoc && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-wine-950">Tautan Dokumen:</span>
                {selectedDoc.document_url && (
                  <a
                    href={selectedDoc.document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand-burgundy font-semibold underline inline-flex items-center gap-1"
                  >
                    <span>Buka Dokumen</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-wine-950">Jalur Surat:</span>
                <span className="font-medium text-wine-900">
                  {selectedDoc.routing === "Untuk Ditmawa" ? "Surat Ditmawa" : "Surat Umum"}
                </span>
              </div>
              {selectedDoc.description && (
                <p className="text-neutral-dark">
                  {selectedDoc.routing === "Surat Umum" && !selectedDoc.activity_id
                    ? `Tujuan Surat: ${selectedDoc.description}`
                    : `Keterangan: ${selectedDoc.description}`}
                </p>
              )}
              {selectedDoc.reviewer_notes && (
                <div className="text-rose-900 bg-rose-50 border border-rose-200 rounded-xl p-3 mt-1 space-y-0.5">
                  <strong className="block">
                    {selectedDoc.status === "revision_needed"
                      ? "Alasan Revisi dari Sekum:"
                      : "Catatan Review Sekum:"}
                  </strong>
                  <p className="leading-relaxed">{selectedDoc.reviewer_notes}</p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-wine-800">
                  Progres Ceklis Kebutuhan
                </h4>
                <span className="text-xs font-mono font-bold text-wine-950">
                  {selectedDoc.checklist.filter((c) => c.checked).length}/
                  {selectedDoc.checklist.length} Selesai
                </span>
              </div>

              {selectedDoc.checklist.length === 0 ? (
                <p className="text-xs text-neutral-dark p-3 rounded-xl bg-[#FCF8F6]">
                  Tidak ada item ceklis terdaftar.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedDoc.checklist.map((item, i) => (
                    <button
                      key={item.id ?? i}
                      type="button"
                      disabled={!isSekum || !item.id || reviewBusy}
                      onClick={() =>
                        item.id &&
                        handleToggleChecklistItem(selectedDoc, item.id, !item.checked)
                      }
                      className={`w-full text-left p-3 rounded-xl border flex items-center gap-3 text-xs sm:text-sm transition-colors ${
                        item.checked
                          ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                          : "bg-white border-[#E9E1DC] text-wine-950"
                      } ${isSekum && item.id ? "cursor-pointer hover:border-brand-burgundy/50" : "cursor-default"}`}
                    >
                      {item.checked ? (
                        <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-wine-400 shrink-0" />
                      )}
                      <span className={item.checked ? "line-through opacity-80" : "font-medium"}>
                        {item.item}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {isSekum && (
                <p className="text-[11px] text-neutral-dark">
                  Tip: Ketika seluruh item ceklis dicentang, status surat otomatis berubah menjadi <strong>Selesai (Done)</strong>.
                </p>
              )}
            </div>

            {isSekum && (
              <div className="space-y-3 pt-3 border-t border-[#E9E1DC]">
                {reviewError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                    {reviewError}
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-wine-950 block">
                    Alasan Revisi / Catatan Review Sekum
                  </label>
                  <textarea
                    rows={3}
                    value={reviewNotesInput}
                    onChange={(e) => {
                      setReviewNotesInput(e.target.value);
                      if (reviewError) setReviewError(null);
                    }}
                    placeholder="Wajib diisi jika memilih Minta Revisi — tuliskan detail yang perlu diperbaiki pengaju..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-xs sm:text-sm focus:outline-none focus:border-brand-burgundy"
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() => handleSekumDecision(selectedDoc, "revision_needed")}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Minta Revisi</span>
                  </button>
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() => handleSekumDecision(selectedDoc, "completed")}
                    className="min-h-[44px] px-5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tandai Selesai Semua</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </EditorialModal>

      {/* ==================== MODAL 4: POP-UP LIHAT TEMPLATE SURAT ==================== */}
      <EditorialModal
        isOpen={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        maxWidth="lg"
        title="Daftar Template Surat Resmi"
        subtitle="Gunakan tautan template resmi dari Sekretaris Umum berikut sebagai acuan penyusunan surat & LPJ."
      >
        {(store.correspondence_templates || []).filter(
          (t) => !activeCabinetId || t.cabinet_id === activeCabinetId,
        ).length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#FCF8F6] border border-dashed border-[#E9E1DC] text-center space-y-2 text-xs">
            <FileText className="w-8 h-8 text-wine-300 mx-auto" />
            <p className="font-semibold text-wine-950">
              Belum ada template surat yang ditambahkan oleh Sekum.
            </p>
            <p className="text-neutral-dark">
              Sekum dapat menambahkan daftar template di menu <strong>Template Surat</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
            {(store.correspondence_templates || [])
              .filter((t) => !activeCabinetId || t.cabinet_id === activeCabinetId)
              .map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <h4 className="font-serif text-sm sm:text-base font-bold text-wine-950">
                      {tpl.name}
                    </h4>
                    <p className="text-xs text-neutral-dark leading-relaxed">
                      {tpl.description || "Template resmi persuratan organisasi."}
                    </p>
                  </div>
                  <a
                    href={tpl.template_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center shadow-sm"
                  >
                    <span>Buka Template</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
          </div>
        )}
      </EditorialModal>

      {/* ==================== MODAL 5: AJUKAN / AJUKAN ULANG SURAT TAB 2 ==================== */}
      <EditorialModal
        isOpen={tab2ModalOpen}
        onClose={() => setTab2ModalOpen(false)}
        maxWidth="lg"
        title={
          editingTab2Letter
            ? `Ajukan Ulang Surat — ${editingTab2Letter.title}`
            : "Ajukan Surat Pendukung (Tab 2)"
        }
        subtitle="Isi detail surat internal atau eksternal beserta daftar kebutuhannya untuk diverifikasi Sekum."
      >
        <form onSubmit={handleSaveTab2Letter} className="space-y-4">
          {editingTab2Letter?.reviewer_notes && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-0.5">
              <strong className="block">Alasan Revisi dari Sekum:</strong>
              <p>{editingTab2Letter.reviewer_notes}</p>
            </div>
          )}

          {tab2Error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
              {tab2Error}
            </div>
          )}

          {/* Tipe Surat (Internal / Eksternal) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Tipe Surat <span className="text-rose-600">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["internal", "external"] as const).map((scopeVal) => (
                  <button
                    key={scopeVal}
                    type="button"
                    onClick={() => {
                      setTab2Scope(scopeVal);
                      setTab2KindChoice(TAB2_KINDS_BY_SCOPE[scopeVal][0]);
                      setTab2CustomKind("");
                      setTab2Routing(scopeVal === "external" ? "Untuk Ditmawa" : "Surat Umum");
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      tab2Scope === scopeVal
                        ? "bg-brand-burgundy text-white border-brand-burgundy"
                        : "bg-[#FCF8F6] text-wine-900 border-[#E9E1DC] hover:bg-white"
                    }`}
                  >
                    {scopeVal === "internal" ? "Internal" : "Eksternal"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Jenis Surat <span className="text-rose-600">*</span>
              </label>
              <select
                value={tab2KindChoice}
                onChange={(e) => setTab2KindChoice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-xs sm:text-sm bg-white focus:outline-none focus:border-brand-burgundy"
              >
                {TAB2_KINDS_BY_SCOPE[tab2Scope].map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                <option value="__custom__">Lainnya (Ketik Sendiri)</option>
              </select>
            </div>
          </div>

          {!editingTab2Letter && mode === "organization" && !lockedProject && unitProjects.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Unit / Program Kerja Terkait
              </label>
              <select
                value={tab2TargetProjectId}
                onChange={(e) => setTab2TargetProjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-xs sm:text-sm bg-white focus:outline-none focus:border-brand-burgundy"
              >
                {!subordinatesOnly && (
                  <option value="">
                    {profile === "kabid" || scopedFieldId
                      ? "Unit Bidang Saya"
                      : "Unit Kompartemen Saya"}
                  </option>
                )}
                {unitProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    Proker: {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {tab2KindChoice === "__custom__" && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Tuliskan Jenis Surat <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={tab2CustomKind}
                onChange={(e) => setTab2CustomKind(e.target.value)}
                placeholder="Contoh: Surat Tugas Delegasi"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
              />
            </div>
          )}

          {/* Nama Surat */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 block">
              Nama Surat <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={tab2Title}
              onChange={(e) => setTab2Title(e.target.value)}
              placeholder="Contoh: Permohonan Peminjaman Aula Manterawu"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
            />
          </div>

          {/* Pengaju & Routing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Pengaju (Nama Pengaju) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={tab2RequesterName}
                onChange={(e) => setTab2RequesterName(e.target.value)}
                placeholder="Contoh: Muhammad Nabil / Sekpan"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Jalur Surat / Routing
              </label>
              <select
                value={tab2Routing}
                onChange={(e) => {
                  const nextRouting = e.target.value as CorrespondenceType;
                  setTab2Routing(nextRouting);
                  if (nextRouting !== "Surat Umum") {
                    setTab2GeneralTarget("");
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-xs sm:text-sm bg-white focus:outline-none focus:border-brand-burgundy"
              >
                <option value="Untuk Ditmawa">Surat Ditmawa</option>
                <option value="Surat Umum">Surat Umum</option>
              </select>
            </div>
          </div>

          {tab2Routing === "Surat Umum" && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950 block">
                Tujuan Surat Umum <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={tab2GeneralTarget}
                onChange={(e) => setTab2GeneralTarget(e.target.value)}
                placeholder="Tuliskan tujuannya ke mana (misal: BPP HIPMI, Dekan Fakultas, Sponsor / Mitra)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
              />
            </div>
          )}

          {/* Link Surat */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Link Surat (Google Docs / Drive / Canva) <span className="text-rose-600">*</span></span>
            </label>
            <input
              type="url"
              required
              value={tab2Url}
              onChange={(e) => setTab2Url(e.target.value)}
              placeholder="https://docs.google.com/document/d/..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] text-sm focus:outline-none focus:border-brand-burgundy"
            />
          </div>

          {/* Kebutuhan */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-wine-950">
                Kebutuhan Surat (Checklist Review Sekum) <span className="text-rose-600">*</span>
              </label>
              <button
                type="button"
                onClick={() => setTab2Checklists((prev) => [...prev, ""])}
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Item</span>
              </button>
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {tab2Checklists.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTab2Checklists((prev) => {
                        const next = [...prev];
                        next[idx] = val;
                        return next;
                      });
                    }}
                    placeholder={`Kebutuhan ${idx + 1}...`}
                    className="flex-1 px-3 py-2 rounded-xl border border-[#E9E1DC] text-xs focus:outline-none focus:border-brand-burgundy"
                  />
                  {tab2Checklists.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setTab2Checklists((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Hapus item kebutuhan"
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E9E1DC]">
            <button
              type="button"
              onClick={() => setTab2ModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-full border border-[#E9E1DC] text-xs font-semibold text-wine-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={tab2Saving}
              className="min-h-[44px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {tab2Saving
                  ? "Mengirim..."
                  : editingTab2Letter
                    ? "Ajukan Ulang ke Sekum"
                    : "Kirim ke Sekum"}
              </span>
            </button>
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
