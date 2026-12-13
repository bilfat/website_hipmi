"use client";

import { use, useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { formatRoleLabel } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { FileUploadField } from "@/components/shared/file-upload-field";
import {
  BaseRole,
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
  Save,
} from "lucide-react";

type StructureTab = "units" | "positions" | "placement" | "leadership";

interface LeadershipFormState {
  display_name: string;
  role_title: string;
  sub_role: string;
  tag: string;
  faculty_name: string;
  study_program_name: string;
  photo_key: string;
  photo_preview_url: string;
  is_full_body_photo: boolean;
  quote: string;
  duties: string;
  achievements: string;
  official_email: string;
  linkedin_url: string;
}

const emptyLeadershipForm = (role: "ketum" | "waketum"): LeadershipFormState => ({
  display_name: "",
  role_title: role === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum",
  sub_role: "",
  tag: role === "ketum" ? "KETUA UMUM" : "WAKIL KETUA UMUM",
  faculty_name: "",
  study_program_name: "",
  photo_key: "",
  photo_preview_url: "",
  is_full_body_photo: false,
  quote: "",
  duties: "",
  achievements: "",
  official_email: "",
  linkedin_url: "",
});

interface LeadershipApiProfile {
  leader_role: "ketum" | "waketum";
  display_name?: string;
  name?: string;
  role_title?: string;
  sub_role?: string;
  tag?: string;
  faculty_name?: string;
  faculty?: string;
  study_program_name?: string;
  major?: string;
  photo_key?: string | null;
  photo_url?: string | null;
  photo?: string | null;
  is_full_body_photo?: boolean;
  quote?: string;
  duties?: string[];
  achievements?: string[];
  official_email?: string | null;
  email?: string | null;
  linkedin_url?: string | null;
  linkedin?: string | null;
}

const toLeadershipForm = (
  role: "ketum" | "waketum",
  profile?: LeadershipApiProfile | null,
): LeadershipFormState => {
  if (!profile) return emptyLeadershipForm(role);
  return {
    display_name: profile.display_name || profile.name || "",
    role_title: profile.role_title || (role === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum"),
    sub_role: profile.sub_role || "",
    tag: profile.tag || "",
    faculty_name: profile.faculty_name || profile.faculty || "",
    study_program_name: profile.study_program_name || profile.major || "",
    photo_key: profile.photo_key || "",
    photo_preview_url: profile.photo_url || profile.photo || "",
    is_full_body_photo: Boolean(profile.is_full_body_photo),
    quote: profile.quote || "",
    duties: (profile.duties || []).join("\n"),
    achievements: (profile.achievements || []).join("\n"),
    official_email: profile.official_email || profile.email || "",
    linkedin_url: profile.linkedin_url || profile.linkedin || "",
  };
};

export default function AdminStructurePage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, refresh } = useAppData();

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

  // Leadership profiles fetched directly from API so photo_key stays accurate
  const [leadershipRole, setLeadershipRole] = useState<"ketum" | "waketum">("ketum");
  const [ketumForm, setKetumForm] = useState<LeadershipFormState>(emptyLeadershipForm("ketum"));
  const [waketumForm, setWaketumForm] = useState<LeadershipFormState>(emptyLeadershipForm("waketum"));
  const [leadershipLoading, setLeadershipLoading] = useState(false);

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

  const loadLeadership = useCallback(async () => {
    if (!cabinet?.id) return;
    setLeadershipLoading(true);
    try {
      const res = await apiFetch<{
        ketum: LeadershipApiProfile | null;
        waketum: LeadershipApiProfile | null;
      }>(`/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/leadership`);
      setKetumForm(toLeadershipForm("ketum", res.ketum));
      setWaketumForm(toLeadershipForm("waketum", res.waketum));
    } catch {
      setKetumForm(emptyLeadershipForm("ketum"));
      setWaketumForm(emptyLeadershipForm("waketum"));
    } finally {
      setLeadershipLoading(false);
    }
  }, [cabinet?.id]);

  useEffect(() => {
    if (activeTab === "leadership") {
      void loadLeadership();
    }
  }, [activeTab, loadLeadership]);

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
  const [assignFieldId, setAssignFieldId] = useState(fields[0]?.id || "");
  const [assignCompId, setAssignCompId] = useState(compartments[0]?.id || "");
  const [assignSkNumber, setAssignSkNumber] = useState("");
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);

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
        await apiFetch(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/fields/${encodeURIComponent(editingField.id)}`,
          {
            method: "PATCH",
            body: {
              name: fieldName.trim(),
              code: fieldCode.trim() || editingField.code,
              description: fieldDesc.trim(),
              ...(fieldIconKey ? { icon_key: fieldIconKey } : {}),
            },
          },
        );
        setFeedback(`Bidang "${fieldName.trim()}" diperbarui.`);
      } else {
        await apiFetch(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/fields`,
          {
            method: "POST",
            body: {
              name: fieldName.trim(),
              code: fieldCode.trim() || `BID-${fields.length + 1}`,
              description: fieldDesc.trim() || "Bidang koordinasi kabinet.",
              ...(fieldIconKey ? { icon_key: fieldIconKey } : {}),
              sort_order: fields.length + 1,
            },
          },
        );
        setFeedback(`Bidang baru "${fieldName.trim()}" ditambahkan.`);
      }
      await refresh();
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
        { method: "DELETE" },
      );
      await refresh();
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
        await apiFetch(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/compartments/${encodeURIComponent(editingComp.id)}`,
          {
            method: "PATCH",
            body: {
              name: compName.trim(),
              code: compCode.trim() || editingComp.code,
              field_id: compFieldId,
              description: compDesc.trim(),
            },
          },
        );
        setFeedback(`Kompartemen "${compName.trim()}" diperbarui.`);
      } else {
        await apiFetch(
          `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/compartments`,
          {
            method: "POST",
            body: {
              field_id: compFieldId,
              name: compName.trim(),
              code: compCode.trim() || `KOMP-${compartments.length + 1}`,
              description: compDesc.trim() || "Kompartemen operasional bidang.",
              sort_order: compartments.length + 1,
            },
          },
        );
        setFeedback(`Kompartemen baru "${compName.trim()}" ditambahkan.`);
      }
      await refresh();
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
        { method: "DELETE" },
      );
      await refresh();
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
      await apiFetch(
        `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/master-positions`,
        {
          method: "POST",
          body: {
            title: posTitle.trim(),
            base_role: posRole,
            level: posLevel,
            description: posDesc.trim() || "Jabatan struktural kabinet.",
          },
        },
      );
      await refresh();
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
        { method: "DELETE" },
      );
      await refresh();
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
      if (editingAssignmentId && assignRole === "kader") {
        await apiFetch(
          `/api/v1/assignments/${encodeURIComponent(editingAssignmentId)}/end`,
          { method: "POST" },
        );
        setFeedback(
          `Jabatan struktural ${selectedCandidate.name} berhasil diakhiri.`,
        );
      } else if (assignRole !== "kader" && assignRole !== "mahasiswa") {
        if (editingAssignmentId) {
          await apiFetch(
            `/api/v1/assignments/${encodeURIComponent(editingAssignmentId)}/end`,
            { method: "POST" },
          );
        }
        await apiFetch("/api/v1/assignments/leadership", {
          method: "POST",
          body: {
            cabinet_id: cabinet.id,
            user_id: selectedCandidate.id,
            base_role: assignRole,
            field_id: assignRole === "kabid" ? assignFieldId || null : null,
            compartment_id: assignRole === "kakom" ? assignCompId || null : null,
            sk_number: assignSkNumber.trim() || null,
          },
        });
        setFeedback(
          `${selectedCandidate.name} (NIM: ${selectedCandidate.nim || "-"}) resmi ditempatkan sebagai ${formatRoleLabel(assignRole)}.`,
        );
      }
      await refresh();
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
      await apiFetch(
        `/api/v1/assignments/${encodeURIComponent(assignmentId)}/end`,
        { method: "POST" },
      );
      await refresh();
      setFeedback(`Jabatan aktif ${userName} telah diakhiri.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengakhiri jabatan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==================== HANDLER: PROFIL PIMPINAN (KETUM & WAKETUM) ====================
  const activeLeadershipForm = leadershipRole === "ketum" ? ketumForm : waketumForm;
  const setActiveLeadershipForm = (patch: Partial<LeadershipFormState>) => {
    if (leadershipRole === "ketum") {
      setKetumForm((prev) => ({ ...prev, ...patch }));
    } else {
      setWaketumForm((prev) => ({ ...prev, ...patch }));
    }
  };

  const handleSaveLeadership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLeadershipForm.display_name.trim()) {
      setErrorMsg("Nama pimpinan wajib diisi.");
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await apiFetch(
        `/api/v1/cabinets/${encodeURIComponent(cabinet.id)}/leadership`,
        {
          method: "PUT",
          body: {
            leader_role: leadershipRole,
            display_name: activeLeadershipForm.display_name.trim(),
            role_title: activeLeadershipForm.role_title.trim() || (leadershipRole === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum"),
            sub_role: activeLeadershipForm.sub_role.trim(),
            tag: activeLeadershipForm.tag.trim(),
            faculty_name: activeLeadershipForm.faculty_name.trim(),
            study_program_name: activeLeadershipForm.study_program_name.trim(),
            photo_key: activeLeadershipForm.photo_key || null,
            is_full_body_photo: activeLeadershipForm.is_full_body_photo,
            quote: activeLeadershipForm.quote.trim(),
            duties: activeLeadershipForm.duties
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
            achievements: activeLeadershipForm.achievements
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
            official_email: activeLeadershipForm.official_email.trim() || null,
            linkedin_url: activeLeadershipForm.linkedin_url.trim() || null,
          },
        },
      );
      await refresh();
      setFeedback(
        `Profil ${leadershipRole === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum"} berhasil disimpan.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan profil pimpinan.");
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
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
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {activeTab === "units" && (
              <>
                <button
                  type="button"
                  onClick={openCreateField}
                  className="px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-brand-burgundy" />
                  <span>Tambah Bidang</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateComp()}
                  className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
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
                className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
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
                  setAssignRole("kakom");
                  setAssignFieldId(fields[0]?.id || "");
                  setAssignCompId(compartments[0]?.id || "");
                  setPlacementModalOpen(true);
                }}
                className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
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

      {/* 4 Sliding Tabs */}
      <div className="p-1.5 rounded-2xl bg-white border border-[#E9E1DC] shadow-xs inline-flex flex-wrap gap-1">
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
              className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                active ? "text-white" : "text-neutral-dark hover:text-wine-950"
              }`}
            >
              {active && (
                <motion.div
                  layoutId="admin-structure-tab"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-brand-burgundy shadow-sm"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </span>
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
              return (
                <div
                  key={f.id}
                  className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E9E1DC]">
                    <div className="flex items-start gap-3 min-w-0">
                      {f.icon_path ? (
                        <img
                          src={f.icon_path}
                          alt={f.name}
                          className="w-10 h-10 rounded-xl object-cover border border-[#E9E1DC] bg-[#FCF8F6] shrink-0"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy">
                          {f.code} • Bidang Koordinasi
                        </span>
                        <h2 className="font-serif text-lg font-bold text-wine-950 mt-0.5">{f.name}</h2>
                        <p className="text-[11px] text-neutral-dark mt-0.5">
                          Kabid: <strong className="text-wine-950">{leader?.name || f.leader_name || "Belum ditempatkan"}</strong>
                        </p>
                      </div>
                    </div>
                    {!isArchived && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditField(f)}
                          className="p-1.5 rounded-lg bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950"
                          title="Edit Bidang"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleDeleteField(f)}
                          className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                          title="Hapus Bidang"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase font-bold text-neutral-light flex items-center gap-1">
                        <Layers className="w-3 h-3" /> Kompartemen ({subComps.length})
                      </span>
                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() => openCreateComp(f.id)}
                          className="text-[11px] font-semibold text-brand-burgundy hover:underline"
                        >
                          + Tambah Kompartemen
                        </button>
                      )}
                    </div>

                    {subComps.length > 0 ? (
                      subComps.map((comp) => {
                        const compLeader = store.users.find((u) => u.id === comp.leader_user_id);
                        return (
                          <div
                            key={comp.id}
                            className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <strong className="text-wine-950 block truncate">{comp.name}</strong>
                              <span className="text-[11px] text-neutral-dark">
                                Kakom: {compLeader?.name || comp.leader_name || "Belum ditempatkan"}
                              </span>
                            </div>
                            {!isArchived && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditComp(comp)}
                                  className="p-1.5 rounded-lg bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950"
                                  title="Edit Kompartemen"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => void handleDeleteComp(comp)}
                                  className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 disabled:opacity-40"
                                  title="Hapus Kompartemen"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-[11px] text-neutral-dark p-3 rounded-xl bg-[#FCF8F6] text-center">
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
          {positions.map((pos) => (
            <div
              key={pos.id}
              className="p-5 rounded-3xl bg-white border border-[#E9E1DC] shadow-xs space-y-2 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                    {pos.level}
                  </span>
                  {!isArchived && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleDeletePosition(pos)}
                      className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      title="Hapus Master Jabatan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <strong className="font-serif text-base text-wine-950 block">{pos.title}</strong>
                <p className="text-[11px] text-neutral-dark leading-relaxed">{pos.description}</p>
              </div>
              <span className="text-[10px] font-mono text-neutral-light pt-2 border-t border-[#E9E1DC]">
                role: {pos.base_role}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: PENEMPATAN PENGURUS PIMPINAN & KEPALA UNIT */}
      {activeTab === "placement" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-50/85 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>Kewenangan Penunjukan Berjenjang:</strong> Admin Sistem menempatkan jabatan <strong>Top Management (Ketum, Waketum, Sekjen, Bendum, Sekum), Kepala Bidang, dan Kepala Kompartemen</strong>. Penunjukan &amp; pencabutan <strong>Staff Kompartemen</strong> ({staffAssignmentsCount} staff aktif saat ini) dilakukan oleh masing-masing <strong>Kepala Kompartemen</strong> di Workspace Kompartemen.
            </span>
          </div>

          <div className="space-y-3">
            {leadershipAssignments.length === 0 ? (
              <div className="p-8 rounded-3xl bg-white border border-dashed border-[#E9E1DC] text-center text-xs text-neutral-dark">
                Belum ada penempatan jabatan pimpinan &amp; kepala unit aktif pada kabinet ini.
              </div>
            ) : (
              leadershipAssignments.map((asg) => {
                const u = store.users.find((usr) => usr.id === asg.user_id);
                if (!u) return null;
                const ledField = fields.find((f) => f.id === asg.field_id);
                const ledComp = compartments.find((c) => c.id === asg.compartment_id);
                return (
                  <div
                    key={asg.id}
                    className="p-4 sm:p-5 rounded-3xl bg-white border border-[#E9E1DC] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-brand-burgundy text-[#F5D6A8] font-bold flex items-center justify-center shrink-0">
                        {u.name.charAt(0)}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="font-serif text-sm text-wine-950">{u.name}</strong>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                            {asg.position_title || formatRoleLabel(asg.base_role)}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-neutral-dark block">
                          NIM: {u.nim || "-"} • {ledComp ? ledComp.name : ledField ? ledField.name : "Tingkat Kabinet / Top Management"}
                          {asg.sk_number ? ` • ${asg.sk_number}` : ""}
                        </span>
                      </div>
                    </div>

                    {!isArchived && (
                      <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setSelectedCandidate(u);
                            setEditingAssignmentId(asg.id);
                            setAssignRole(asg.base_role);
                            setAssignSkNumber(asg.sk_number || "");
                            if (asg.field_id) setAssignFieldId(asg.field_id);
                            if (asg.compartment_id) setAssignCompId(asg.compartment_id);
                            setPlacementModalOpen(true);
                          }}
                          className="px-4 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold"
                        >
                          Ubah / Lepas
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleEndAssignment(asg.id, u.name)}
                          className="px-3 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 disabled:opacity-40"
                        >
                          Akhiri
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PROFIL KETUM & WAKETUM (TERSIMPAN DI DATABASE) */}
      {activeTab === "leadership" && (
        <div className="p-5 sm:p-7 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E9E1DC]">
            <div>
              <h2 className="font-serif text-xl font-bold text-wine-950">
                Profil Publik Pimpinan Kabinet
              </h2>
              <p className="text-[11px] text-neutral-dark">
                Data ini langsung ditampilkan pada bagian spotlight Ketum &amp; Waketum di halaman publik.
              </p>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC]">
              <button
                type="button"
                onClick={() => setLeadershipRole("ketum")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  leadershipRole === "ketum"
                    ? "bg-brand-burgundy text-white shadow-xs"
                    : "text-neutral-dark hover:text-wine-950"
                }`}
              >
                Ketua Umum
              </button>
              <button
                type="button"
                onClick={() => setLeadershipRole("waketum")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  leadershipRole === "waketum"
                    ? "bg-brand-burgundy text-white shadow-xs"
                    : "text-neutral-dark hover:text-wine-950"
                }`}
              >
                Wakil Ketua Umum
              </button>
            </div>
          </div>

          {leadershipLoading ? (
            <p className="text-neutral-dark py-6 text-center">Memuat profil pimpinan...</p>
          ) : (
            <form onSubmit={handleSaveLeadership} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={activeLeadershipForm.display_name}
                    onChange={(e) => setActiveLeadershipForm({ display_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Judul Jabatan *</label>
                  <input
                    type="text"
                    required
                    value={activeLeadershipForm.role_title}
                    onChange={(e) => setActiveLeadershipForm({ role_title: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Sub-peran</label>
                  <input
                    type="text"
                    value={activeLeadershipForm.sub_role}
                    onChange={(e) => setActiveLeadershipForm({ sub_role: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Tag</label>
                  <input
                    type="text"
                    value={activeLeadershipForm.tag}
                    onChange={(e) => setActiveLeadershipForm({ tag: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Fakultas</label>
                  <input
                    type="text"
                    value={activeLeadershipForm.faculty_name}
                    onChange={(e) => setActiveLeadershipForm({ faculty_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Program Studi</label>
                  <input
                    type="text"
                    value={activeLeadershipForm.study_program_name}
                    onChange={(e) => setActiveLeadershipForm({ study_program_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Email Resmi</label>
                  <input
                    type="email"
                    value={activeLeadershipForm.official_email}
                    onChange={(e) => setActiveLeadershipForm({ official_email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">LinkedIn URL</label>
                  <input
                    type="url"
                    value={activeLeadershipForm.linkedin_url}
                    onChange={(e) => setActiveLeadershipForm({ linkedin_url: e.target.value })}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <FileUploadField
                  category="leadership_photo"
                  entityId={`${cabinet.id}-${leadershipRole}`}
                  label="Foto Pimpinan (maks. 5 MB, dikompres otomatis ke ≤ 1 MB)"
                  previewUrl={activeLeadershipForm.photo_preview_url || undefined}
                  value={activeLeadershipForm.photo_key || undefined}
                  disabled={isArchived || isSubmitting}
                  onUploaded={(res) => {
                    setActiveLeadershipForm({
                      photo_key: res.objectKey,
                      photo_preview_url: res.publicUrl || "",
                    });
                  }}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-wine-950">
                <input
                  type="checkbox"
                  checked={activeLeadershipForm.is_full_body_photo}
                  onChange={(e) => setActiveLeadershipForm({ is_full_body_photo: e.target.checked })}
                />
                <span>Foto menggunakan format full-body</span>
              </label>

              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Kutipan / Visi Singkat</label>
                <textarea
                  rows={2}
                  value={activeLeadershipForm.quote}
                  onChange={(e) => setActiveLeadershipForm({ quote: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Tugas Utama (satu per baris)</label>
                  <textarea
                    rows={3}
                    value={activeLeadershipForm.duties}
                    onChange={(e) => setActiveLeadershipForm({ duties: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950">Pencapaian (satu per baris)</label>
                  <textarea
                    rows={3}
                    value={activeLeadershipForm.achievements}
                    onChange={(e) => setActiveLeadershipForm({ achievements: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
                  />
                </div>
              </div>

              {!isArchived && (
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isSubmitting
                        ? "Menyimpan..."
                        : `Simpan Profil ${leadershipRole === "ketum" ? "Ketum" : "Waketum"}`}
                    </span>
                  </button>
                </div>
              )}
            </form>
          )}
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
                value={assignRole}
                onChange={(e) => setAssignRole(e.target.value as BaseRole)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs"
              >
                <option value="ketum">Ketua Umum</option>
                <option value="waketum">Wakil Ketua Umum</option>
                <option value="sekjen">Sekretaris Jenderal</option>
                <option value="sekum">Sekretaris Umum</option>
                <option value="bendum">Bendahara Umum</option>
                <option value="kabid">Kepala Bidang</option>
                <option value="kakom">Kepala Kompartemen</option>
                {editingAssignmentId && <option value="kader">Kader Biasa (Lepas Jabatan)</option>}
              </select>
              <p className="text-[10px] text-neutral-light">
                Penunjukan Staff Kompartemen dilakukan oleh Kakom unit terkait di Workspace Kompartemen.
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
