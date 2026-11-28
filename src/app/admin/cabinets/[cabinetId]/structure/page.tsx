"use client";

import { use, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useMockStore, mutateStore, addAuditEvent } from "@/lib/mock/store";
import { formatRoleLabel } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { BaseRole, Field, Compartment, User, MasterPositionItem } from "@/types/domain";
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
} from "lucide-react";

type StructureTab = "units" | "positions" | "placement";

const DEFAULT_POSITIONS: MasterPositionItem[] = [
  { id: "pos-ketum", cabinet_id: "default", title: "Ketua Umum", base_role: "ketum", level: "BPH", description: "Pimpinan tertinggi kabinet (monitoring penuh seluruh organisasi)." },
  { id: "pos-waketum", cabinet_id: "default", title: "Wakil Ketua Umum", base_role: "waketum", level: "BPH", description: "Pendamping Ketua Umum dengan cakupan monitoring eksekutif setara." },
  { id: "pos-sekjen", cabinet_id: "default", title: "Sekretaris Jenderal", base_role: "sekjen", level: "BPH", description: "Koordinator lintas bidang dengan cakupan monitoring penuh." },
  { id: "pos-sekum", cabinet_id: "default", title: "Sekretaris Umum", base_role: "sekum", level: "BPH", description: "Pengelola pusat persuratan, ceklis kebutuhan surat, nomor otomatis & Ditmawa." },
  { id: "pos-bendum", cabinet_id: "default", title: "Bendahara Umum", base_role: "bendum", level: "BPH", description: "Pengelola buku kas, review RAB, pencairan dana wajib bukti & laporan fiskal." },
  { id: "pos-kabid", cabinet_id: "default", title: "Kepala Bidang", base_role: "kabid", level: "Bidang", description: "Pemantau seluruh kompartemen & program kerja di bawah 1 Bidang." },
  { id: "pos-kakom", cabinet_id: "default", title: "Kepala Kompartemen", base_role: "kakom", level: "Kompartemen", description: "Pemilik unit kompartemen: membuat Proker, menunjuk Manager via NIM & menutup Proker." },
  { id: "pos-staff", cabinet_id: "default", title: "Staff Organisasi", base_role: "staff", level: "Staff", description: "Pelaksana operasional unit & pemegang paket layanan khusus yang ditetapkan Admin." },
];

export default function AdminStructurePage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, currentUser } = useMockStore();

  const cabinet = store.cabinets.find((c) => c.id === cabinetId) || store.cabinets[0];
  const isArchived = cabinet.status === "archived";

  const fields = store.fields.filter((f) => f.cabinet_id === cabinet.id);
  const compartments = store.compartments.filter((c) => c.cabinet_id === cabinet.id);
  const positions =
    store.master_positions && store.master_positions.length > 0
      ? store.master_positions
      : DEFAULT_POSITIONS;

  const [activeTab, setActiveTab] = useState<StructureTab>("units");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("tab");
    if (param === "units" || param === "positions" || param === "placement") {
      setActiveTab(param);
    }
  }, []);

  // Modal: Bidang CRUD
  const [fieldModalOpen, setFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<Field | null>(null);
  const [fieldName, setFieldName] = useState("");
  const [fieldCode, setFieldCode] = useState("");
  const [fieldDesc, setFieldDesc] = useState("");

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

  // ==================== HANDLERS: BIDANG & KOMPARTEMEN ====================
  const openCreateField = () => {
    setEditingField(null);
    setFieldName("");
    setFieldCode(`BID-${fields.length + 1}`);
    setFieldDesc("");
    setFieldModalOpen(true);
  };

  const openEditField = (f: Field) => {
    setEditingField(f);
    setFieldName(f.name);
    setFieldCode(f.code);
    setFieldDesc(f.description);
    setFieldModalOpen(true);
  };

  const handleSaveField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldName.trim()) return;
    mutateStore((draft) => {
      if (editingField) {
        const target = draft.fields.find((f) => f.id === editingField.id);
        if (target) {
          target.name = fieldName.trim();
          target.code = fieldCode.trim() || target.code;
          target.description = fieldDesc.trim();
        }
        addAuditEvent(currentUser.id, currentUser.name, "UPDATE_FIELD", "Field", editingField.id, undefined, fieldName.trim());
      } else {
        const newId = `field-${Date.now()}`;
        draft.fields.push({
          id: newId,
          cabinet_id: cabinet.id,
          name: fieldName.trim(),
          code: fieldCode.trim() || `BID-${draft.fields.length + 1}`,
          leader_name: "Belum Ditentukan",
          leader_user_id: "",
          description: fieldDesc.trim() || "Bidang koordinasi kabinet.",
          icon_path: "/assets/assets_logo/logo_hipmi.png",
        });
        addAuditEvent(currentUser.id, currentUser.name, "CREATE_FIELD", "Field", newId, undefined, fieldName.trim());
      }
    });
    setFieldModalOpen(false);
    setFeedback(editingField ? `Bidang "${fieldName.trim()}" diperbarui.` : `Bidang baru "${fieldName.trim()}" ditambahkan.`);
  };

  const handleDeleteField = (f: Field) => {
    mutateStore((draft) => {
      draft.fields = draft.fields.filter((item) => item.id !== f.id);
      draft.compartments = draft.compartments.filter((c) => c.field_id !== f.id);
      addAuditEvent(currentUser.id, currentUser.name, "DELETE_FIELD", "Field", f.id, f.name, "DELETED");
    });
    setFeedback(`Bidang "${f.name}" beserta kompartemen di bawahnya telah dihapus.`);
  };

  const openCreateComp = (defaultFieldId?: string) => {
    setEditingComp(null);
    setCompName("");
    setCompCode(`KOMP-${compartments.length + 1}`);
    setCompFieldId(defaultFieldId || fields[0]?.id || "");
    setCompDesc("");
    setCompModalOpen(true);
  };

  const openEditComp = (c: Compartment) => {
    setEditingComp(c);
    setCompName(c.name);
    setCompCode(c.code);
    setCompFieldId(c.field_id);
    setCompDesc(c.description);
    setCompModalOpen(true);
  };

  const handleSaveComp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim() || !compFieldId) return;
    mutateStore((draft) => {
      if (editingComp) {
        const target = draft.compartments.find((c) => c.id === editingComp.id);
        if (target) {
          target.name = compName.trim();
          target.code = compCode.trim() || target.code;
          target.field_id = compFieldId;
          target.description = compDesc.trim();
        }
        addAuditEvent(currentUser.id, currentUser.name, "UPDATE_COMPARTMENT", "Compartment", editingComp.id, undefined, compName.trim());
      } else {
        const newId = `comp-${Date.now()}`;
        draft.compartments.push({
          id: newId,
          cabinet_id: cabinet.id,
          field_id: compFieldId,
          name: compName.trim(),
          code: compCode.trim() || `KOMP-${draft.compartments.length + 1}`,
          leader_name: "Belum Ditentukan",
          leader_user_id: "",
          description: compDesc.trim() || "Kompartemen operasional bidang.",
        });
        addAuditEvent(currentUser.id, currentUser.name, "CREATE_COMPARTMENT", "Compartment", newId, undefined, compName.trim());
      }
    });
    setCompModalOpen(false);
    setFeedback(editingComp ? `Kompartemen "${compName.trim()}" diperbarui.` : `Kompartemen baru "${compName.trim()}" ditambahkan.`);
  };

  const handleDeleteComp = (c: Compartment) => {
    mutateStore((draft) => {
      draft.compartments = draft.compartments.filter((item) => item.id !== c.id);
      addAuditEvent(currentUser.id, currentUser.name, "DELETE_COMPARTMENT", "Compartment", c.id, c.name, "DELETED");
    });
    setFeedback(`Kompartemen "${c.name}" telah dihapus.`);
  };

  // ==================== HANDLER: MASTER JABATAN ====================
  const handleAddPosition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!posTitle.trim()) return;
    mutateStore((draft) => {
      if (!draft.master_positions || draft.master_positions.length === 0) {
        draft.master_positions = [...DEFAULT_POSITIONS];
      }
      draft.master_positions.push({
        id: `pos-${Date.now()}`,
        cabinet_id: cabinet.id,
        title: posTitle.trim(),
        base_role: posRole,
        level: posLevel,
        description: posDesc.trim() || "Jabatan struktural kabinet.",
      });
      addAuditEvent(currentUser.id, currentUser.name, "CREATE_POSITION", "Position", posTitle.trim());
    });
    setPosTitle("");
    setPosDesc("");
    setPosModalOpen(false);
    setFeedback(`Master jabatan "${posTitle.trim()}" berhasil ditambahkan.`);
  };

  // ==================== HANDLER: PENEMPATAN PENGURUS (PIMPINAN & KEPALA UNIT VIA cabinet_assignments) ====================
  const handleSavePlacement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate) return;

    const now = new Date().toISOString();
    const matchedPos = positions.find((p) => p.base_role === assignRole);

    mutateStore((draft) => {
      if (!draft.cabinet_assignments) draft.cabinet_assignments = [];

      // End previous active leadership assignment of this user in this cabinet
      draft.cabinet_assignments.forEach((asg) => {
        if (
          asg.user_id === selectedCandidate.id &&
          asg.cabinet_id === cabinet.id &&
          asg.status === "active"
        ) {
          asg.status = "ended";
          asg.ended_at = now;
        }
      });

      const targetUser = draft.users.find((u) => u.id === selectedCandidate.id);
      if (targetUser) {
        targetUser.base_role = assignRole;
      }

      // Clear old field/compartment leadership if demoted or reassigned
      draft.fields.forEach((f) => {
        if (f.cabinet_id === cabinet.id && f.leader_user_id === selectedCandidate.id) {
          f.leader_user_id = "";
          f.leader_name = "Belum Ditentukan";
        }
      });
      draft.compartments.forEach((c) => {
        if (c.cabinet_id === cabinet.id && c.leader_user_id === selectedCandidate.id) {
          c.leader_user_id = "";
          c.leader_name = "Belum Ditentukan";
        }
      });

      if (assignRole !== "kader" && assignRole !== "mahasiswa") {
        let resolvedFieldId: string | null = null;
        let resolvedCompId: string | null = null;
        let positionTitle = matchedPos?.title || formatRoleLabel(assignRole);

        if (assignRole === "kabid" && assignFieldId) {
          const targetField = draft.fields.find((f) => f.id === assignFieldId);
          if (targetField) {
            targetField.leader_user_id = selectedCandidate.id;
            targetField.leader_name = selectedCandidate.name;
            resolvedFieldId = targetField.id;
            positionTitle = `Kepala ${targetField.name}`;
          }
        }

        if (assignRole === "kakom" && assignCompId) {
          const targetComp = draft.compartments.find((c) => c.id === assignCompId);
          if (targetComp) {
            targetComp.leader_user_id = selectedCandidate.id;
            targetComp.leader_name = selectedCandidate.name;
            resolvedCompId = targetComp.id;
            resolvedFieldId = targetComp.field_id;
            positionTitle = `Kepala ${targetComp.name}`;
          }
        }

        draft.cabinet_assignments.unshift({
          id: `asg-${Date.now()}`,
          user_id: selectedCandidate.id,
          cabinet_id: cabinet.id,
          master_position_id: matchedPos?.id || `pos-${assignRole}`,
          base_role: assignRole,
          position_title: positionTitle,
          field_id: resolvedFieldId,
          compartment_id: resolvedCompId,
          assigned_by: currentUser.id,
          sk_number: `SK-BPC/${Math.floor(100 + Math.random() * 900)}/ARTHA/2026`,
          status: "active",
          started_at: now,
        });
      }

      addAuditEvent(
        currentUser.id,
        currentUser.name,
        "ASSIGN_STRUCTURAL_POSITION",
        "CabinetAssignment",
        selectedCandidate.id,
        selectedCandidate.base_role,
        `${selectedCandidate.name} -> ${formatRoleLabel(assignRole)}`
      );
    });

    setPlacementModalOpen(false);
    setSelectedCandidate(null);
    setFeedback(
      `${selectedCandidate.name} (NIM: ${selectedCandidate.nim || "-"}) resmi diperbarui pada cabinet_assignments sebagai ${formatRoleLabel(assignRole)}.`
    );
  };

  const activeCabinetAssignments = (store.cabinet_assignments || []).filter(
    (a) => a.cabinet_id === cabinet.id && a.status === "active"
  );
  const leadershipAssignments = activeCabinetAssignments.filter((a) =>
    ["ketum", "waketum", "sekjen", "sekum", "bendum", "kabid", "kakom"].includes(a.base_role)
  );
  const staffAssignmentsCount = activeCabinetAssignments.filter((a) => a.base_role === "staff").length;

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
            Tambah/edit/hapus Bidang dan Kompartemen, atur Master Jabatan, dan tempatkan kader terverifikasi ke posisi struktural kabinet.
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
                onClick={() => setPosModalOpen(true)}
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
                  setSelectedCandidate(null);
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

      {/* 3 Sliding Tabs (ADM-05 per front_end.md!) */}
      <div className="p-1.5 rounded-2xl bg-white border border-[#E9E1DC] shadow-xs inline-flex flex-wrap gap-1">
        {[
          { id: "units" as const, label: `1. Bidang & Kompartemen (${fields.length}/${compartments.length})`, icon: Building },
          { id: "positions" as const, label: `2. Master Jabatan (${positions.length})`, icon: Briefcase },
          { id: "placement" as const, label: `3. Penempatan Pimpinan & Unit (${leadershipAssignments.length})`, icon: UserCheck },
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
          {fields.map((f) => {
            const subComps = compartments.filter((c) => c.field_id === f.id);
            const leader = store.users.find((u) => u.id === f.leader_user_id);
            return (
              <div
                key={f.id}
                className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-4 text-xs"
              >
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E9E1DC]">
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy">
                      {f.code} • Bidang Koordinasi
                    </span>
                    <h2 className="font-serif text-lg font-bold text-wine-950 mt-0.5">{f.name}</h2>
                    <p className="text-[11px] text-neutral-dark mt-0.5">
                      Kabid: <strong className="text-wine-950">{leader?.name || f.leader_name || "Belum ditempatkan"}</strong>
                    </p>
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
                        onClick={() => handleDeleteField(f)}
                        className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100"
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
                                onClick={() => handleDeleteComp(comp)}
                                className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700"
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
          })}
        </div>
      )}

      {/* TAB 2: MASTER JABATAN */}
      {activeTab === "positions" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {positions.map((pos) => (
            <div
              key={pos.id}
              className="p-5 rounded-3xl bg-white border border-[#E9E1DC] shadow-xs space-y-2"
            >
              <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                {pos.level}
              </span>
              <strong className="font-serif text-base text-wine-950 block">{pos.title}</strong>
              <p className="text-[11px] text-neutral-dark leading-relaxed">{pos.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: PENEMPATAN PENGURUS PIMPINAN & KEPALA UNIT (cabinet_assignments) */}
      {activeTab === "placement" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-50/85 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>Kewenangan Penunjukan Berjenjang:</strong> Admin Sistem menempatkan jabatan <strong>BPH (Ketum, Waketum, Sekjen, Sekum, Bendum), Kepala Bidang, dan Kepala Kompartemen</strong>. Penunjukan &amp; pencabutan <strong>Staff Kompartemen</strong> ({staffAssignmentsCount} staff aktif saat ini) dilakukan oleh masing-masing <strong>Kepala Kompartemen</strong> di Workspace Kompartemen.
            </span>
          </div>

          <div className="space-y-3">
            {leadershipAssignments.map((asg) => {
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
                        NIM: {u.nim || "-"} • {ledComp ? ledComp.name : ledField ? ledField.name : "Tingkat Kabinet / BPH"}
                        {asg.sk_number ? ` • ${asg.sk_number}` : ""}
                      </span>
                    </div>
                  </div>

                  {!isArchived && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCandidate(u);
                        setAssignRole(asg.base_role);
                        if (asg.field_id) setAssignFieldId(asg.field_id);
                        if (asg.compartment_id) setAssignCompId(asg.compartment_id);
                        setPlacementModalOpen(true);
                      }}
                      className="px-4 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold self-start sm:self-center shrink-0"
                    >
                      Ubah / Lepas Jabatan
                    </button>
                  )}
                </div>
              );
            })}
          </div>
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
            <button type="submit" form="admin-field-form" className="px-6 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold">
              Simpan Bidang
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
            <label className="font-semibold text-wine-950">Kode Singkat</label>
            <input type="text" value={fieldCode} onChange={(e) => setFieldCode(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono" />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Deskripsi Singkat</label>
            <textarea rows={2} value={fieldDesc} onChange={(e) => setFieldDesc(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs resize-none" />
          </div>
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
            <button type="submit" form="admin-comp-form" className="px-6 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold">
              Simpan Kompartemen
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
            <button type="submit" form="admin-pos-form" className="px-6 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold">
              Simpan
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
                <option value="BPH">BPH</option>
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
            <textarea rows={2} value={posDesc} onChange={(e) => setPosDesc(e.target.value)} className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs resize-none" />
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
              disabled={!selectedCandidate}
              className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold disabled:opacity-40 shadow-sm"
            >
              Simpan Penempatan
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
                <option value="kader">Kader Biasa (Lepas Jabatan)</option>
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
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
