"use client";

import { use, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeCompartmentFromApi,
  normalizeFieldFromApi,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { formatRoleLabel } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { UserAvatar } from "@/components/ui/user-avatar";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { LeadershipProfileEditor } from "@/components/organization/leadership-profile-form";
import { FileUploadField } from "@/components/shared/file-upload-field";
import type { CabinetLeadershipProfile } from "@/types/bootstrap";
import {
  BaseRole,
  CabinetAssignment,
  Compartment,
  Field,
  MasterPositionItem,
  User,
} from "@/types/domain";
import {
  Building,
  Layers,
  Briefcase,
  UserCheck,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  Lock,
  Info,
  AlertCircle,
  Crown,
} from "lucide-react";

type StructureTab = "units" | "positions" | "placement" | "leadership";

export default function AdminStructurePage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, currentUser, patchPayload, refreshMeOnly } = useAppData();

  const cabinet =
    store.cabinets.find((c) => c.id === cabinetId) ||
    store.cabinets.find((c) => c.status === "active") ||
    store.cabinets[0];
  const isArchived = cabinet?.status === "archived";

  const fields = store.fields.filter((f) => f.cabinet_id === cabinet?.id);
  const compartments = store.compartments.filter((c) => c.cabinet_id === cabinet?.id);
  const positions = (store.master_positions || []).filter(
    (p) => p.cabinet_id === cabinet?.id,
  );

  const [activeTab, setActiveTab] = useState<StructureTab>("units");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("tab");
    if (
      param === "units" ||
      param === "positions" ||
      param === "placement" ||
      param === "leadership"
    ) {
      setActiveTab(param);
    }
  }, []);

  // Modal: Bidang CRUD
  const [fieldModalOpen, setFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<Field | null>(null);
  const [fieldName, setFieldName] = useState("");
  const [fieldCode, setFieldCode] = useState("");
  const [fieldDesc, setFieldDesc] = useState("");
  const [fieldIconKey, setFieldIconKey] = useState<string>("");
  const [fieldIconPreview, setFieldIconPreview] = useState<string>("");

  // Modal: Kompartemen CRUD
  const [compModalOpen, setCompModalOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<Compartment | null>(null);
  const [compName, setCompName] = useState("");
  const [compCode, setCompCode] = useState("");
  const [compFieldId, setCompFieldId] = useState(fields[0]?.id || "");
  const [compDesc, setCompDesc] = useState("");

  // Modal: Master Jabatan
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [posTitle, setPosTitle] = useState("");
  const [posRole, setPosRole] = useState<BaseRole>("staff");
  const [posLevel, setPosLevel] = useState<MasterPositionItem["level"]>("Staff");
  const [posDesc, setPosDesc] = useState("");

  // Modal: Penempatan Pengurus Pimpinan & Kepala Unit (Admin Sistem: BPH, Kabid, Kakom)
  const [placementModalOpen, setPlacementModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<User | null>(null);
  const [assignRole, setAssignRole] = useState<BaseRole>("kakom");
  const [assignMasterPositionId, setAssignMasterPositionId] = useState<string>("");
  const [assignFieldId, setAssignFieldId] = useState(fields[0]?.id || "");
  const [assignCompId, setAssignCompId] = useState(compartments[0]?.id || "");
  const [assignSkNumber, setAssignSkNumber] = useState("");
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);

  const ROLE_SORT_ORDER: Record<string, number> = {
    ketum: 1,
    waketum: 2,
    sekjen: 3,
    sekum: 4,
    bendum: 5,
    kabid: 6,
    kakom: 7,
  };
  const assignablePositions = positions
    .filter((p) => p.base_role !== "staff" && p.base_role !== "kader" && p.base_role !== "mahasiswa" && p.base_role !== "system_admin")
    .sort((a, b) => {
      const ra = ROLE_SORT_ORDER[a.base_role] ?? 99;
      const rb = ROLE_SORT_ORDER[b.base_role] ?? 99;
      if (ra !== rb) return ra - rb;
      const wa = /\bwakil\b/i.test(a.title) ? 1 : 0;
      const wb = /\bwakil\b/i.test(b.title) ? 1 : 0;
      if (wa !== wb) return wa - wb;
      return a.title.localeCompare(b.title);
    });

  if (!cabinet) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center text-xs text-neutral-dark">
        Belum ada data kabinet yang tersedia.
      </div>
    );
  }

  // ==================== HANDLERS: BIDANG & KOMPARTEMEN ====================
  const openCreateField = () => {
    setErrorMsg(null);
    setEditingField(null);
    setFieldName("");
    setFieldCode(`BID-${fields.length + 1}`);
    setFieldDesc("");
    setFieldIconKey("");
    setFieldIconPreview("");
    setFieldModalOpen(true);
  };

  const openEditField = (f: Field) => {
    setErrorMsg(null);
    setEditingField(f);
    setFieldName(f.name);
    setFieldCode(f.code);
    setFieldDesc(f.description);
    setFieldIconKey("");
    setFieldIconPreview(f.icon_path || "");
    setFieldModalOpen(true);
  };

  const handleSaveField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldName.trim()) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingField) {
        const res = await apiFetch<{ field: Record<string, unknown> }>(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/fields/${encodeURIComponent(editingField.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              name: fieldName.trim(),
              code: fieldCode.trim() || editingField.code,
              description: fieldDesc.trim(),
              ...(fieldIconKey ? { icon_key: fieldIconKey } : {}),
            },
          },
        );
        patchPayload(
          (prev) => ({
            ...prev,
            fields: upsertEntityInSlice(
              prev.fields,
              normalizeFieldFromApi(
                res.field,
                prev.fields.find((item) => item.id === editingField.id),
              ),
            ),
          }),
          { touchesPublicSlice: true },
        );
        setFeedback(`Bidang "${fieldName.trim()}" diperbarui.`);
      } else {
        const res = await apiFetch<{ field: Record<string, unknown> }>(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/fields`,
          {
            method: "POST",
            skipGlobalMutationEvent: true,
            body: {
              name: fieldName.trim(),
              code: fieldCode.trim() || `BID-${fields.length + 1}`,
              description: fieldDesc.trim() || "Bidang koordinasi kabinet.",
              ...(fieldIconKey ? { icon_key: fieldIconKey } : {}),
              sort_order: fields.length + 1,
            },
          },
        );
        patchPayload(
          (prev) => ({
            ...prev,
            fields: upsertEntityInSlice(prev.fields, normalizeFieldFromApi(res.field)),
          }),
          { touchesPublicSlice: true },
        );
        setFeedback(`Bidang baru "${fieldName.trim()}" ditambahkan.`);
      }
      setFieldModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan bidang.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteField = async (f: Field) => {
    if (!window.confirm(`Hapus bidang "${f.name}" beserta kompartemen di bawahnya?`)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await apiFetch(
        `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/fields/${encodeURIComponent(f.id)}`,
        { method: "DELETE", skipGlobalMutationEvent: true },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          fields: removeEntityFromSlice(prev.fields, f.id),
          compartments: prev.compartments.filter((c) => c.field_id !== f.id),
        }),
        { touchesPublicSlice: true },
      );
      setFeedback(`Bidang "${f.name}" telah dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus bidang.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCreateComp = (defaultFieldId?: string) => {
    setErrorMsg(null);
    setEditingComp(null);
    setCompName("");
    setCompCode(`KOMP-${compartments.length + 1}`);
    setCompFieldId(defaultFieldId || fields[0]?.id || "");
    setCompDesc("");
    setCompModalOpen(true);
  };

  const openEditComp = (c: Compartment) => {
    setErrorMsg(null);
    setEditingComp(c);
    setCompName(c.name);
    setCompCode(c.code);
    setCompFieldId(c.field_id);
    setCompDesc(c.description);
    setCompModalOpen(true);
  };

  const handleSaveComp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim() || !compFieldId) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingComp) {
        const res = await apiFetch<{ compartment: Record<string, unknown> }>(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/compartments/${encodeURIComponent(editingComp.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              name: compName.trim(),
              code: compCode.trim() || editingComp.code,
              field_id: compFieldId,
              description: compDesc.trim(),
            },
          },
        );
        patchPayload(
          (prev) => ({
            ...prev,
            compartments: upsertEntityInSlice(
              prev.compartments,
              normalizeCompartmentFromApi(
                res.compartment,
                prev.compartments.find((item) => item.id === editingComp.id),
              ),
            ),
          }),
          { touchesPublicSlice: true },
        );
        setFeedback(`Kompartemen "${compName.trim()}" diperbarui.`);
      } else {
        const res = await apiFetch<{ compartment: Record<string, unknown> }>(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/compartments`,
          {
            method: "POST",
            skipGlobalMutationEvent: true,
            body: {
              field_id: compFieldId,
              name: compName.trim(),
              code: compCode.trim() || `KOMP-${compartments.length + 1}`,
              description: compDesc.trim() || "Kompartemen operasional bidang.",
              sort_order: compartments.length + 1,
            },
          },
        );
        patchPayload(
          (prev) => ({
            ...prev,
            compartments: upsertEntityInSlice(
              prev.compartments,
              normalizeCompartmentFromApi(res.compartment),
            ),
          }),
          { touchesPublicSlice: true },
        );
        setFeedback(`Kompartemen baru "${compName.trim()}" ditambahkan.`);
      }
      setCompModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan kompartemen.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComp = async (c: Compartment) => {
    if (!window.confirm(`Hapus kompartemen "${c.name}"?`)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await apiFetch(
        `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/compartments/${encodeURIComponent(c.id)}`,
        { method: "DELETE", skipGlobalMutationEvent: true },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          compartments: removeEntityFromSlice(prev.compartments, c.id),
        }),
        { touchesPublicSlice: true },
      );
      setFeedback(`Kompartemen "${c.name}" telah dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus kompartemen.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==================== HANDLER: MASTER JABATAN ====================
  const handleAddPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posTitle.trim()) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ position: MasterPositionItem }>(
        `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/master-positions`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            title: posTitle.trim(),
            base_role: posRole,
            level: posLevel,
            description: posDesc.trim() || "Jabatan struktural kabinet.",
          },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        masterPositions: upsertEntityInSlice(prev.masterPositions, res.position),
      }));
      setFeedback(`Master jabatan "${posTitle.trim()}" berhasil ditambahkan.`);
      setPosTitle("");
      setPosDesc("");
      setPosModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menambahkan master jabatan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePosition = async (pos: MasterPositionItem) => {
    if (!window.confirm(`Hapus master jabatan "${pos.title}"?`)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await apiFetch(
        `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/master-positions/${encodeURIComponent(pos.id)}`,
        { method: "DELETE", skipGlobalMutationEvent: true },
      );
      patchPayload((prev) => ({
        ...prev,
        masterPositions: removeEntityFromSlice(prev.masterPositions, pos.id),
      }));
      setFeedback(`Master jabatan "${pos.title}" telah dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus master jabatan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==================== HANDLER: PENEMPATAN PENGURUS ====================
  const handleSavePlacement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      let endedAssign: CabinetAssignment | null = null;
      let newAssign: CabinetAssignment | null = null;
      if (editingAssignmentId && assignRole === "kader") {
        const res = await apiFetch<{ assignment: CabinetAssignment }>(
          `/api/v1/assignments/${encodeURIComponent(editingAssignmentId)}/end`,
          { method: "POST", skipGlobalMutationEvent: true },
        );
        endedAssign = res.assignment;
        setFeedback(
          `Jabatan struktural ${selectedCandidate.name} berhasil diakhiri.`,
        );
      } else if (assignRole !== "kader" && assignRole !== "mahasiswa") {
        if (editingAssignmentId) {
          const endRes = await apiFetch<{ assignment: CabinetAssignment }>(
            `/api/v1/assignments/${encodeURIComponent(editingAssignmentId)}/end`,
            { method: "POST", skipGlobalMutationEvent: true },
          );
          endedAssign = endRes.assignment;
        }
        const selectedPos = assignablePositions.find((p) => p.id === assignMasterPositionId);
        const res = await apiFetch<{ assignment: CabinetAssignment }>(
          "/api/v1/assignments/leadership",
          {
            method: "POST",
            skipGlobalMutationEvent: true,
            body: {
              cabinet_id: cabinet.id,
              user_id: selectedCandidate.id,
              base_role: assignRole,
              master_position_id: selectedPos?.id || null,
              position_title: selectedPos?.title || undefined,
              field_id: assignRole === "kabid" ? assignFieldId || null : null,
              compartment_id: assignRole === "kakom" ? assignCompId || null : null,
              sk_number: assignSkNumber.trim() || null,
            },
          },
        );
        newAssign = res.assignment;
        const assignedLabel = selectedPos?.title || formatRoleLabel(assignRole);
        setFeedback(
          `${selectedCandidate.name} (NIM: ${selectedCandidate.nim || "-"}) resmi ditempatkan sebagai ${assignedLabel}.`,
        );
      }
      patchPayload(
        (prev) => {
          let nextAssignments = prev.cabinetAssignments;
          if (endedAssign) {
            nextAssignments = upsertEntityInSlice(nextAssignments, endedAssign);
          }
          if (newAssign) {
            nextAssignments = upsertEntityInSlice(nextAssignments, newAssign);
          }
          return { ...prev, cabinetAssignments: nextAssignments };
        },
        { touchesPublicSlice: true },
      );
      if (assignRole === "ketum" || assignRole === "waketum" || endedAssign?.base_role === "ketum" || endedAssign?.base_role === "waketum") {
        const leadRes = await apiFetch<{ profiles: CabinetLeadershipProfile[] }>(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/leadership`,
        );
        patchPayload(
          (prev) => ({
            ...prev,
            leadershipProfiles: leadRes.profiles?.length ? leadRes.profiles : prev.leadershipProfiles,
          }),
          { touchesPublicSlice: true },
        );
      }
      if (selectedCandidate.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setPlacementModalOpen(false);
      setSelectedCandidate(null);
      setEditingAssignmentId(null);
      setAssignSkNumber("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan penempatan jabatan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndAssignment = async (assignmentId: string, userName: string) => {
    if (!window.confirm(`Akhiri jabatan aktif milik ${userName}?`)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ assignment: CabinetAssignment }>(
        `/api/v1/assignments/${encodeURIComponent(assignmentId)}/end`,
        { method: "POST", skipGlobalMutationEvent: true },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          cabinetAssignments: upsertEntityInSlice(prev.cabinetAssignments, res.assignment),
        }),
        { touchesPublicSlice: true },
      );
      if (res.assignment?.base_role === "ketum" || res.assignment?.base_role === "waketum") {
        const leadRes = await apiFetch<{ profiles: CabinetLeadershipProfile[] }>(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/leadership`,
        );
        patchPayload(
          (prev) => ({
            ...prev,
            leadershipProfiles: leadRes.profiles?.length ? leadRes.profiles : prev.leadershipProfiles,
          }),
          { touchesPublicSlice: true },
        );
      }
      if (res.assignment?.user_id === currentUser?.id) {
        await refreshMeOnly();
      }
      setFeedback(`Jabatan aktif ${userName} telah diakhiri.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengakhiri jabatan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeCabinetAssignments = (store.cabinet_assignments || []).filter(
    (a) => a.cabinet_id === cabinet.id && a.status === "active",
  );
  const leadershipAssignments = activeCabinetAssignments.filter((a) =>
    ["ketum", "waketum", "sekjen", "sekum", "bendum", "kabid", "kakom"].includes(a.base_role),
  );
  const staffAssignmentsCount = activeCabinetAssignments.filter(
    (a) => a.base_role === "staff",
  ).length;

  return (
    <div className="space-y-6 pb-14">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
            Administrasi {cabinet.name}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Struktur Organisasi, Jabatan &amp; Penempatan
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Tambah/edit/hapus Bidang dan Kompartemen, atur Master Jabatan, tempatkan kader terverifikasi ke posisi struktural, dan kelola profil publik Ketum &amp; Waketum.
          </p>
        </div>

        {!isArchived && (
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto w-full lg:w-auto">
            {activeTab === "units" && (
              <>
                <button
                  type="button"
                  onClick={openCreateField}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-initial"
                >
                  <Plus className="w-3.5 h-3.5 text-brand-burgundy" />
                  <span>Tambah Bidang</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateComp()}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm flex-1 sm:flex-initial"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Kompartemen</span>
                </button>
              </>
            )}
            {activeTab === "positions" && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setPosModalOpen(true);
                }}
                className="min-h-[42px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm w-full sm:w-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Master Jabatan</span>
              </button>
            )}
            {activeTab === "placement" && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setSelectedCandidate(null);
                  setEditingAssignmentId(null);
                  setAssignSkNumber("");
                  const defaultPos =
                    assignablePositions.find((p) => p.base_role === "kakom") ||
                    assignablePositions[0];
                  setAssignRole(defaultPos?.base_role || "kakom");
                  setAssignMasterPositionId(defaultPos?.id || "");
                  setAssignFieldId(fields[0]?.id || "");
                  setAssignCompId(compartments[0]?.id || "");
                  setPlacementModalOpen(true);
                }}
                className="min-h-[42px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm w-full sm:w-auto"
              >
                <UserCheck className="w-4 h-4" />
                <span>Tempatkan Pengurus (Cari NIM)</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isArchived && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Kabinet ini berstatus Arsip (Read-Only). Perubahan struktur hanya diizinkan pada kabinet Aktif.</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-[11px] font-semibold text-rose-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 4 Non-Wrapping Scrollable Tabs */}
      <div className="p-1.5 rounded-2xl bg-white border border-[#E9E1DC] shadow-xs flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full lg:w-fit max-w-full">
        {[
          { id: "units" as const, label: `1. Bidang & Kompartemen (${fields.length}/${compartments.length})`, icon: Building },
          { id: "positions" as const, label: `2. Master Jabatan (${positions.length})`, icon: Briefcase },
          { id: "placement" as const, label: `3. Penempatan Pimpinan & Unit (${leadershipAssignments.length})`, icon: UserCheck },
          { id: "leadership" as const, label: "4. Profil Ketum & Waketum", icon: Crown },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "bg-brand-burgundy text-white shadow-sm"
                  : "text-neutral-dark hover:text-wine-950 hover:bg-[#FCF8F6]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BIDANG & KOMPARTEMEN */}
      {activeTab === "units" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {fields.length === 0 ? (
            <div className="md:col-span-2 p-8 rounded-3xl bg-white border border-dashed border-[#E9E1DC] text-center text-xs text-neutral-dark">
              Belum ada bidang pada kabinet ini. Klik <strong>Tambah Bidang</strong> untuk mulai menyusun struktur.
            </div>
          ) : (
            fields.map((f) => {
              const subComps = compartments.filter((c) => c.field_id === f.id);
              const leader = store.users.find((u) => u.id === f.leader_user_id);
              const kabidDisplay = leader?.name || f.leader_name;
              return (
                <div
                  key={f.id}
                  className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] border-t-[3px] border-t-[#5A1722] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E9E1DC]">
                    <div className="flex items-start gap-3 min-w-0">
                      {f.icon_path ? (
                        <img
                          src={f.icon_path}
                          alt={f.name}
                          className="w-10 h-10 rounded-xl object-cover border border-[#E2D7D0] bg-[#FAF6F3] shrink-0"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy">
                          {f.code} • Bidang Koordinasi
                        </span>
                        <h2 className="font-serif text-lg font-bold text-wine-950 mt-0.5">{f.name}</h2>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[11px] text-neutral-dark">Kabid:</span>
                          {kabidDisplay ? (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {kabidDisplay}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                              Belum ditempatkan
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {!isArchived && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditField(f)}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 transition-colors"
                          title="Edit Bidang"
                          aria-label={`Edit ${f.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleDeleteField(f)}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 disabled:opacity-40 transition-colors"
                          title="Hapus Bidang"
                          aria-label={`Hapus ${f.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase font-bold text-[#5C5350] flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-brand-burgundy" /> Kompartemen ({subComps.length})
                      </span>
                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() => openCreateComp(f.id)}
                          className="min-h-[36px] px-2.5 py-1 rounded-full bg-[#F8EFF1] hover:bg-[#F2E5E8] text-[11px] font-semibold text-brand-burgundy transition-colors"
                        >
                          + Tambah Kompartemen
                        </button>
                      )}
                    </div>

                    {subComps.length > 0 ? (
                      subComps.map((comp) => {
                        const compLeader = store.users.find((u) => u.id === comp.leader_user_id);
                        const kakomDisplay = compLeader?.name || comp.leader_name;
                        return (
                          <div
                            key={comp.id}
                            className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 space-y-1">
                              <strong className="text-wine-950 block truncate">{comp.name}</strong>
                              <span
                                className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                  kakomDisplay
                                    ? "bg-white border-[#E2D7D0] text-wine-950"
                                    : "bg-amber-50 border-amber-200 text-amber-800"
                                }`}
                              >
                                Kakom: {kakomDisplay || "Belum ditempatkan"}
                              </span>
                            </div>
                            {!isArchived && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditComp(comp)}
                                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 transition-colors"
                                  title="Edit Kompartemen"
                                  aria-label={`Edit ${comp.name}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => void handleDeleteComp(comp)}
                                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 disabled:opacity-40 transition-colors"
                                  title="Hapus Kompartemen"
                                  aria-label={`Hapus ${comp.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-[11px] text-neutral-dark p-3 rounded-xl bg-[#FAF6F3] border border-[#E7DDD5] text-center">
                        Belum ada kompartemen di bawah bidang ini.
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: MASTER JABATAN */}
      {activeTab === "positions" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {positions.map((pos) => {
            const levelTones: Record<string, string> = {
              BPH: "border-t-[#5A1722] bg-[#FBF2F4]/65",
              Bidang: "border-t-[#B8734E] bg-[#FDF7EE]/65",
              Kompartemen: "border-t-[#2F7A59] bg-[#F2F9F5]/65",
              Staff: "border-t-[#6B6260] bg-white",
            };
            const levelTone = levelTones[pos.level] || "border-t-[#6B6260] bg-white";

            return (
              <div
                key={pos.id}
                className={`p-5 rounded-3xl border border-[#E2D7D0] border-t-[3px] shadow-[0_4px_18px_rgba(61,15,22,0.04)] space-y-2 flex flex-col justify-between ${levelTone}`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-white border border-[#E2D7D0] text-brand-burgundy">
                      {pos.level}
                    </span>
                    {!isArchived && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleDeletePosition(pos)}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-rose-700 bg-rose-50/80 border border-rose-200 hover:bg-rose-100 disabled:opacity-40 transition-colors"
                        title="Hapus Master Jabatan"
                        aria-label={`Hapus master jabatan ${pos.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <strong className="font-serif text-base text-wine-950 block">{pos.title}</strong>
                  <p className="text-[11px] text-neutral-dark leading-relaxed">{pos.description}</p>
                </div>
                <span className="text-[10px] font-mono font-semibold text-[#5C5350] pt-2 border-t border-[#E7DDD5]">
                  role: {pos.base_role}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: PENEMPATAN PENGURUS PIMPINAN & KEPALA UNIT */}
      {activeTab === "placement" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>Kewenangan Penunjukan Berjenjang:</strong> Admin Sistem menempatkan jabatan <strong>Top Management (Ketum, Waketum, Sekjen, Bendum, Wakil Bendum, Sekum, Wakil Sekum), Kepala Bidang, dan Kepala Kompartemen</strong>. Penunjukan &amp; pencabutan <strong>Staff Kompartemen</strong> ({staffAssignmentsCount} staff aktif saat ini) dilakukan oleh masing-masing <strong>Kepala Kompartemen</strong> di Workspace Kompartemen.
            </span>
          </div>

          <div className="rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] overflow-hidden">
            {leadershipAssignments.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-dark">
                Belum ada penempatan jabatan pimpinan &amp; kepala unit aktif pada kabinet ini.
              </div>
            ) : (
              <>
                {/* Mobile Card View (< md) */}
                <div className="md:hidden divide-y divide-[#E7DDD5]">
                  {leadershipAssignments.map((asg) => {
                    const u = store.users.find((usr) => usr.id === asg.user_id);
                    if (!u) return null;
                    const ledField = fields.find((f) => f.id === asg.field_id);
                    const ledComp = compartments.find((c) => c.id === asg.compartment_id);
                    return (
                      <div key={asg.id} className="p-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar
                              src={u.avatar_url}
                              name={u.name}
                              className="w-10 h-10 rounded-xl shrink-0"
                              textClassName="text-xs"
                            />
                            <div className="min-w-0">
                              <p className="font-serif font-bold text-sm text-wine-950 truncate">{u.name}</p>
                              <p className="text-[11px] text-neutral-dark truncate">{u.email}</p>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy shrink-0">
                            {asg.position_title || formatRoleLabel(asg.base_role)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] text-[11px]">
                          <div>
                            <span className="text-[10px] font-mono uppercase text-[#6B6260] block">NIM</span>
                            <strong className="font-mono text-wine-950">{u.nim || "-"}</strong>
                          </div>
                          <div>
                            <span className="text-[10px] font-mono uppercase text-[#6B6260] block">No. SK</span>
                            <strong className="font-mono text-wine-950">{asg.sk_number || "-"}</strong>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[10px] font-mono uppercase text-[#6B6260] block">Unit / Lingkup</span>
                            <strong className="text-wine-950">
                              {ledComp ? ledComp.name : ledField ? ledField.name : "Tingkat Kabinet / Top Management"}
                            </strong>
                          </div>
                        </div>

                        {!isArchived && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setErrorMsg(null);
                                setSelectedCandidate(u);
                                setEditingAssignmentId(asg.id);
                                setAssignRole(asg.base_role);
                                setAssignMasterPositionId(
                                  asg.master_position_id ||
                                    assignablePositions.find(
                                      (p) =>
                                        p.base_role === asg.base_role &&
                                        p.title === asg.position_title,
                                    )?.id ||
                                    "",
                                );
                                setAssignSkNumber(asg.sk_number || "");
                                if (asg.field_id) setAssignFieldId(asg.field_id);
                                if (asg.compartment_id) setAssignCompId(asg.compartment_id);
                                setPlacementModalOpen(true);
                              }}
                              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 font-semibold transition-colors"
                            >
                              Ubah / Lepas
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => void handleEndAssignment(asg.id, u.name)}
                              className="min-h-[42px] px-4 py-2 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 disabled:opacity-40 transition-colors"
                            >
                              Akhiri
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                      <tr className="text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                        <th className="py-3.5 px-4 sm:px-5 font-semibold">Pengurus</th>
                        <th className="py-3.5 px-4 font-semibold">NIM</th>
                        <th className="py-3.5 px-4 font-semibold">Jabatan</th>
                        <th className="py-3.5 px-4 font-semibold">Unit / Lingkup</th>
                        <th className="py-3.5 px-4 font-semibold">No. SK</th>
                        {!isArchived && <th className="py-3.5 px-4 sm:px-5 text-right font-semibold">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7DDD5] text-xs">
                      {leadershipAssignments.map((asg) => {
                        const u = store.users.find((usr) => usr.id === asg.user_id);
                        if (!u) return null;
                        const ledField = fields.find((f) => f.id === asg.field_id);
                        const ledComp = compartments.find((c) => c.id === asg.compartment_id);
                        return (
                          <tr key={asg.id} className="hover:bg-[#FAF6F3]/80 transition-colors">
                            <td className="py-3.5 px-4 sm:px-5">
                              <div className="flex items-center gap-3 min-w-[180px]">
                                <UserAvatar
                                  src={u.avatar_url}
                                  name={u.name}
                                  className="w-9 h-9 rounded-xl"
                                  textClassName="text-xs"
                                />
                                <div className="min-w-0">
                                  <p className="font-serif font-bold text-sm text-wine-950 truncate">{u.name}</p>
                                  <p className="text-[11px] text-neutral-dark truncate">{u.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-wine-950 whitespace-nowrap">
                              {u.nim || "-"}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                                {asg.position_title || formatRoleLabel(asg.base_role)}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-neutral-dark">
                              {ledComp ? ledComp.name : ledField ? ledField.name : "Tingkat Kabinet / Top Management"}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[11px] text-neutral-dark whitespace-nowrap">
                              {asg.sk_number || "-"}
                            </td>
                            {!isArchived && (
                              <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setErrorMsg(null);
                                      setSelectedCandidate(u);
                                      setEditingAssignmentId(asg.id);
                                      setAssignRole(asg.base_role);
                                      setAssignMasterPositionId(
                                        asg.master_position_id ||
                                          assignablePositions.find(
                                            (p) =>
                                              p.base_role === asg.base_role &&
                                              p.title === asg.position_title,
                                          )?.id ||
                                          "",
                                      );
                                      setAssignSkNumber(asg.sk_number || "");
                                      if (asg.field_id) setAssignFieldId(asg.field_id);
                                      if (asg.compartment_id) setAssignCompId(asg.compartment_id);
                                      setPlacementModalOpen(true);
                                    }}
                                    className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 font-semibold transition-colors"
                                  >
                                    Ubah / Lepas
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() => void handleEndAssignment(asg.id, u.name)}
                                    className="min-h-[38px] px-3 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 disabled:opacity-40 transition-colors"
                                  >
                                    Akhiri
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PROFIL KETUM & WAKETUM (TERSIMPAN DI DATABASE) */}
      {activeTab === "leadership" && (
        <div className="p-5 sm:p-7 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-5 text-xs">
          <div className="border-b border-[#E9E1DC] pb-4">
            <h2 className="font-serif text-xl font-bold text-wine-950">
              Profil Publik Pimpinan Kabinet
            </h2>
            <p className="text-[11px] text-neutral-dark mt-0.5">
              Dapat diperbarui oleh Admin Sistem maupun langsung oleh akun Ketua Umum &amp; Wakil Ketua Umum yang bersangkutan.
            </p>
          </div>
          <LeadershipProfileEditor
            cabinetId={cabinet.id}
            isArchived={isArchived}
            allowedRoles={["ketum", "waketum"]}
            onSaved={(_role, message) => {
              setErrorMsg(null);
              setFeedback(message);
            }}
            onError={(msg) => setErrorMsg(msg)}
          />
        </div>
      )}

      {/* MODAL: BIDANG */}
      <EditorialModal
        isOpen={fieldModalOpen}
        onClose={() => setFieldModalOpen(false)}
        badge="Struktur Organisasi"
        title={editingField ? "Edit Bidang Koordinasi" : "Tambah Bidang Baru"}
        maxWidth="md"
        footer={
          <>
            <button type="button" onClick={() => setFieldModalOpen(false)} className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950">
              Batal
            </button>
            <button type="submit" form="admin-field-form" disabled={isSubmitting} className="px-6 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold disabled:opacity-50">
              {isSubmitting ? "Menyimpan..." : "Simpan Bidang"}
            </button>
          </>
        }
      >
        <form id="admin-field-form" onSubmit={handleSaveField} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Nama Bidang *</label>
            <input type="text" required value={fieldName} onChange={(e) => setFieldName(e.target.value)} placeholder="Contoh: Bidang 5 — Riset & Teknologi" className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm" />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Kode Singkat *</label>
            <input type="text" required value={fieldCode} onChange={(e) => setFieldCode(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono" />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Deskripsi Singkat</label>
            <textarea rows={2} value={fieldDesc} onChange={(e) => setFieldDesc(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs resize-none" />
          </div>
          <FileUploadField
            category="field_icon"
            entityId={editingField?.id || `new-${cabinet.id}`}
            label="Ikon Bidang (opsional, maks. 5 MB → ≤ 1 MB)"
            previewUrl={fieldIconPreview || undefined}
            value={fieldIconKey || undefined}
            disabled={isSubmitting}
            onUploaded={(res) => {
              setFieldIconKey(res.objectKey);
              setFieldIconPreview(res.publicUrl || "");
            }}
          />
        </form>
      </EditorialModal>

      {/* MODAL: KOMPARTEMEN */}
      <EditorialModal
        isOpen={compModalOpen}
        onClose={() => setCompModalOpen(false)}
        badge="Struktur Organisasi"
        title={editingComp ? "Edit Kompartemen" : "Tambah Kompartemen Baru"}
        maxWidth="md"
        footer={
          <>
            <button type="button" onClick={() => setCompModalOpen(false)} className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950">
              Batal
            </button>
            <button type="submit" form="admin-comp-form" disabled={isSubmitting} className="px-6 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold disabled:opacity-50">
              {isSubmitting ? "Menyimpan..." : "Simpan Kompartemen"}
            </button>
          </>
        }
      >
        <form id="admin-comp-form" onSubmit={handleSaveComp} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Bidang Induk *</label>
            <select required value={compFieldId} onChange={(e) => setCompFieldId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs">
              {fields.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Nama Kompartemen *</label>
            <input type="text" required value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="Contoh: Kompartemen Inkubasi Bisnis" className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm" />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Kode Kompartemen *</label>
            <input type="text" required value={compCode} onChange={(e) => setCompCode(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono" />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Deskripsi Singkat</label>
            <textarea rows={2} value={compDesc} onChange={(e) => setCompDesc(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs resize-none" />
          </div>
        </form>
      </EditorialModal>

      {/* MODAL: MASTER JABATAN */}
      <EditorialModal
        isOpen={posModalOpen}
        onClose={() => setPosModalOpen(false)}
        badge="Master Jabatan"
        title="Tambah Master Jabatan"
        maxWidth="sm"
        footer={
          <>
            <button type="button" onClick={() => setPosModalOpen(false)} className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950">
              Batal
            </button>
            <button type="submit" form="admin-pos-form" disabled={isSubmitting} className="px-6 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold disabled:opacity-50">
              {isSubmitting ? "Menyimpan..." : "Simpan"}
            </button>
          </>
        }
      >
        <form id="admin-pos-form" onSubmit={handleAddPosition} className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Nama Jabatan *</label>
            <input type="text" required value={posTitle} onChange={(e) => setPosTitle(e.target.value)} placeholder="Contoh: Wakil Bendahara Umum" className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Tingkatan</label>
              <select value={posLevel} onChange={(e) => setPosLevel(e.target.value as MasterPositionItem["level"])} className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                <option value="BPH">Top Management (BPH)</option>
                <option value="Bidang">Bidang</option>
                <option value="Kompartemen">Kompartemen</option>
                <option value="Staff">Staff</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Role Sistem</label>
              <select value={posRole} onChange={(e) => setPosRole(e.target.value as BaseRole)} className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                <option value="staff">Staff</option>
                <option value="kakom">Kakom</option>
                <option value="kabid">Kabid</option>
                <option value="sekum">Sekum</option>
                <option value="bendum">Bendum</option>
                <option value="ketum">Ketum</option>
                <option value="waketum">Waketum</option>
                <option value="sekjen">Sekjen</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Deskripsi Tugas</label>
            <textarea rows={2} value={posDesc} onChange={(e) => setPosDesc(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs resize-none" />
          </div>
        </form>
      </EditorialModal>

      {/* MODAL: PENEMPATAN PENGURUS (CARI NIM) */}
      <EditorialModal
        isOpen={placementModalOpen}
        onClose={() => setPlacementModalOpen(false)}
        badge="Penempatan Struktural"
        title="Tempatkan Pengurus ke Jabatan"
        subtitle="Cari kader berdasarkan NIM atau nama akun, lalu tetapkan jabatan dan unit penempatannya."
        maxWidth="lg"
        footer={
          <>
            <button type="button" onClick={() => setPlacementModalOpen(false)} className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950">
              Batal
            </button>
            <button
              type="submit"
              form="admin-placement-form"
              disabled={!selectedCandidate || isSubmitting}
              className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold disabled:opacity-40 shadow-sm"
            >
              {isSubmitting ? "Menyimpan..." : "Simpan Penempatan"}
            </button>
          </>
        }
      >
        <form id="admin-placement-form" onSubmit={handleSavePlacement} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-wine-950 block">1. Pilih Kader Terverifikasi (Cari NIM / Nama)</label>
            <CadreNimLookup
              users={store.users}
              selectedUserId={selectedCandidate?.id}
              mode="select"
              onSelect={(u) => setSelectedCandidate(u)}
              onClearSelection={() => setSelectedCandidate(null)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E9E1DC]">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">2. Jabatan Pimpinan / Kepala Unit</label>
              <select
                value={
                  assignRole === "kader"
                    ? "kader"
                    : assignMasterPositionId ||
                      assignablePositions.find((p) => p.base_role === assignRole)?.id ||
                      assignRole
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "kader") {
                    setAssignRole("kader");
                    setAssignMasterPositionId("");
                    return;
                  }
                  const pos = assignablePositions.find((p) => p.id === val);
                  if (pos) {
                    setAssignMasterPositionId(pos.id);
                    setAssignRole(pos.base_role);
                  } else {
                    setAssignMasterPositionId("");
                    setAssignRole(val as BaseRole);
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
              >
                {assignablePositions.length > 0 ? (
                  assignablePositions.map((pos) => (
                    <option key={pos.id} value={pos.id}>
                      {pos.title}
                      {/\bwakil\b/i.test(pos.title) ? ` (role: ${pos.base_role})` : ""}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="ketum">Ketua Umum</option>
                    <option value="waketum">Wakil Ketua Umum</option>
                    <option value="sekjen">Sekretaris Jenderal</option>
                    <option value="sekum">Sekretaris Umum</option>
                    <option value="bendum">Bendahara Umum</option>
                    <option value="kabid">Kepala Bidang</option>
                    <option value="kakom">Kepala Kompartemen</option>
                  </>
                )}
                {editingAssignmentId && <option value="kader">Kader Biasa (Lepas Jabatan)</option>}
              </select>
              <p className="text-[11px] text-[#5C5350]">
                Jabatan wakil (mis. Wakil Sekretaris Umum / Wakil Bendahara Umum) otomatis memiliki hak akses penuh sesuai rolenya.
              </p>
            </div>

            {assignRole === "kabid" && (
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Pilih Bidang</label>
                <select value={assignFieldId} onChange={(e) => setAssignFieldId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            )}

            {assignRole === "kakom" && (
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Pilih Kompartemen</label>
                <select value={assignCompId} onChange={(e) => setAssignCompId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                  {compartments.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1 sm:col-span-2">
              <label className="font-semibold text-wine-950">Nomor SK (opsional)</label>
              <input
                type="text"
                value={assignSkNumber}
                onChange={(e) => setAssignSkNumber(e.target.value)}
                placeholder="Contoh: SK-BPC/001/ARTHA/2026"
                className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono"
              />
            </div>
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
