"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { formatRoleLabel } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import {
  LeadershipProfileEditor,
  type LeadershipRoleKey,
} from "@/components/organization/leadership-profile-form";
import { ProjectCardGrid } from "@/components/organization/project-card-grid";
import {
  Building,
  Users,
  ChevronRight,
  FolderKanban,
  ShieldCheck,
  Edit3,
  CheckCircle2,
} from "lucide-react";

const BPH_ORDER = ["ketum", "waketum", "sekjen", "bendum", "sekum"] as const;

export default function OrganizationStructureOverviewPage() {
  const { store, currentUser, uiPermissions: permissions } = useAppData();

  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  const fields = activeCab ? store.fields.filter((f) => f.cabinet_id === activeCab.id) : [];
  const compartments = activeCab ? store.compartments.filter((c) => c.cabinet_id === activeCab.id) : [];
  const projects = activeCab ? store.projects.filter((p) => p.cabinet_id === activeCab.id) : [];

  const isKetumUser =
    currentUser?.base_role === "ketum" ||
    Boolean(
      activeCab &&
        store.cabinet_assignments?.some(
          (a) =>
            a.cabinet_id === activeCab.id &&
            a.user_id === currentUser?.id &&
            a.status === "active" &&
            a.base_role === "ketum",
        ),
    );
  const isWaketumUser =
    currentUser?.base_role === "waketum" ||
    Boolean(
      activeCab &&
        store.cabinet_assignments?.some(
          (a) =>
            a.cabinet_id === activeCab.id &&
            a.user_id === currentUser?.id &&
            a.status === "active" &&
            a.base_role === "waketum",
        ),
    );

  const editableLeadershipRoles: LeadershipRoleKey[] = permissions.isSystemAdmin
    ? ["ketum", "waketum"]
    : [
        ...(isKetumUser ? (["ketum"] as const) : []),
        ...(isWaketumUser ? (["waketum"] as const) : []),
      ];
  const canEditLeadership = editableLeadershipRoles.length > 0 && activeCab?.status !== "archived";

  const [leaderModalOpen, setLeaderModalOpen] = useState(false);
  const [leaderModalRole, setLeaderModalRole] = useState<LeadershipRoleKey>(
    editableLeadershipRoles[0] || "ketum",
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !canEditLeadership) return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("editLeadership") === "true") {
      setLeaderModalRole(editableLeadershipRoles[0] || "ketum");
      setLeaderModalOpen(true);
    }
  }, [canEditLeadership]);

  if (!activeCab) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center text-xs text-neutral-dark">
        Belum ada data kabinet aktif.
      </div>
    );
  }

  // Dynamically pull BPH from store.users
  const bphMembers = BPH_ORDER.map((roleKey) => {
    const user = store.users.find((u) => u.base_role === roleKey);
    return {
      roleKey,
      roleLabel: formatRoleLabel(roleKey),
      user,
    };
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Hierarki &amp; Monitoring Unit • {activeCab.period}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Struktur Organisasi {activeCab.name}
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Pantau susunan Top Management (Ketum, Waketum, Sekjen, Bendum, Sekum), Bidang Koordinasi, Kompartemen, serta akses cepat ke Workspace masing-masing unit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {canEditLeadership && (
            <button
              type="button"
              onClick={() => {
                setLeaderModalRole(editableLeadershipRoles[0] || "ketum");
                setLeaderModalOpen(true);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>
                {permissions.isSystemAdmin
                  ? "Edit Profil Ketum & Waketum"
                  : `Edit Profil Publik ${isKetumUser ? "Ketum" : "Waketum"}`}
              </span>
            </button>
          )}

          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950 shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>
              {fields.length} Bidang • {compartments.length} Kompartemen • {projects.length} Proker
            </span>
          </span>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* BPH Grid (Dynamic from store.users: Ketum, Waketum, Sekjen, Sekum, Bendum) */}
      <section className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-3.5">
        <div className="pb-2.5 border-b border-[#EDE4DF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950">
              Top Management Kabinet (BPH)
            </h2>
            <p className="text-xs text-[#5E524E]">
              Jajaran Top Management Kabinet: Ketua Umum, Wakil Ketua Umum, Sekretaris Jenderal, Bendahara Umum, dan Sekretaris Umum.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3 text-xs">
          {bphMembers.map(({ roleKey, roleLabel, user }) => {
            const isTopman = ["ketum", "waketum", "sekjen", "bendum", "sekum"].includes(roleKey);
            return (
              <div
                key={roleKey}
                className={`p-3 sm:p-3.5 rounded-xl border space-y-1.5 ${
                  roleKey === "ketum"
                    ? "col-span-2 sm:col-span-1 bg-gradient-to-br from-[#3D0F16] to-[#5A1722] text-white border-[#E8B577]/40"
                    : "bg-[#FAF6F3] border-[#EDE4DF] text-wine-950"
                }`}
              >
                <span
                  className={`text-[10px] font-mono font-bold uppercase block ${
                    roleKey === "ketum"
                      ? "text-[#F5D6A8]"
                      : isTopman
                      ? "text-brand-burgundy"
                      : roleKey === "sekum"
                      ? "text-[#AF7D66]"
                      : "text-emerald-700"
                  }`}
                >
                  {roleLabel}
                </span>
                <strong
                  className={`font-serif text-sm block leading-snug ${
                    roleKey === "ketum" ? "text-white" : "text-wine-950"
                  }`}
                >
                  {user?.name || "Belum Ditentukan"}
                </strong>
                <span
                  className={`text-[11px] font-mono block truncate ${
                    roleKey === "ketum" ? "text-white/75" : "text-neutral-dark"
                  }`}
                >
                  {user?.nim || "-"} {user?.study_program ? `• ${user.study_program}` : ""}
                </span>
                {(roleKey === "ketum" || roleKey === "waketum") &&
                  editableLeadershipRoles.includes(roleKey) &&
                  activeCab?.status !== "archived" && (
                    <button
                      type="button"
                      onClick={() => {
                        setLeaderModalRole(roleKey);
                        setLeaderModalOpen(true);
                      }}
                      className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                        roleKey === "ketum"
                          ? "bg-white/15 hover:bg-white/25 border-white/25 text-white"
                          : "bg-white hover:bg-brand-burgundy hover:text-white border-brand-burgundy/25 text-brand-burgundy"
                      }`}
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit Profil Publik</span>
                    </button>
                  )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Fields & Compartments Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold text-wine-950 flex items-center gap-2">
            <Building className="w-5 h-5 text-brand-burgundy" />
            <span>Bidang Koordinasi &amp; Kompartemen</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {fields.map((f) => {
            const fieldLeader = store.users.find((u) => u.id === f.leader_user_id);
            const fieldComps = compartments.filter((c) => c.field_id === f.id);
            const fieldProkers = projects.filter((p) => p.field_id === f.id);

            return (
              <div
                key={f.id}
                className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] flex flex-col justify-between space-y-3"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E9E1DC]">
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy">
                        Bidang Koordinasi
                      </span>
                      <h3 className="font-serif text-lg font-bold text-wine-950 leading-snug">
                        {f.name}
                      </h3>
                      <p className="text-xs text-neutral-dark">
                        Kepala Bidang:{" "}
                        <strong className="text-wine-950">
                          {fieldLeader?.name || "Belum Ditentukan"}
                        </strong>
                      </p>
                    </div>
                    <Link
                      href={`/workspace/${f.id}`}
                      className="px-3.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-[11px] font-semibold text-wine-950 hover:text-brand-burgundy inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <span>Workspace</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {/* Compartments under this field */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-neutral-light block">
                      Kompartemen ({fieldComps.length}) • Total Proker ({fieldProkers.length})
                    </span>
                    {fieldComps.map((comp) => {
                      const compLeader = store.users.find((u) => u.id === comp.leader_user_id);
                      const compProkers = projects.filter((p) => p.compartment_id === comp.id);
                      return (
                        <Link
                          key={comp.id}
                          href={`/workspace/${comp.id}`}
                          className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 transition-all flex items-center justify-between gap-3 text-xs group"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <strong className="text-wine-950 group-hover:text-brand-burgundy transition-colors block truncate">
                              {comp.name}
                            </strong>
                            <span className="text-[11px] text-neutral-dark inline-flex items-center gap-1.5">
                              <Users className="w-3 h-3 text-[#AF7D66]" />
                              <span>Kakom: {compLeader?.name || "-"}</span>
                            </span>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-white border border-[#E9E1DC] text-[10px] font-mono font-bold text-brand-burgundy inline-flex items-center gap-1 shrink-0">
                            <FolderKanban className="w-3 h-3" />
                            <span>{compProkers.length} Proker</span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pantau Seluruh Program Kerja & Catatan Progres */}
      <ProjectCardGrid
        store={store}
        projects={projects}
        showFieldFilter={true}
        showCompartmentFilter={true}
        canCreateProject={Boolean(permissions?.isKakom)}
        title="Pantau Program Kerja & Progres Kabinet"
        subtitle="Klik program kerja untuk membuka workspace Project 360 dan memantau catatan perkembangan, tim, persuratan, keuangan & agenda."
      />

      {/* Modal Edit Profil Publik Ketum / Waketum */}
      {canEditLeadership && activeCab && (
        <EditorialModal
          isOpen={leaderModalOpen}
          onClose={() => setLeaderModalOpen(false)}
          badge="Profil Mandataris Kabinet"
          title="Edit Profil Publik Ketum & Waketum"
          subtitle="Perubahan nama, kutipan, foto resmi, email, dan tautan Instagram akan tampil langsung pada halaman publik kabinet."
          maxWidth="xl"
        >
          <LeadershipProfileEditor
            cabinetId={activeCab.id}
            isArchived={activeCab.status === "archived"}
            allowedRoles={editableLeadershipRoles}
            initialRole={leaderModalRole}
            onCancel={() => setLeaderModalOpen(false)}
            onSaved={(_role, message) => {
              setLeaderModalOpen(false);
              setFeedback(message);
            }}
          />
        </EditorialModal>
      )}
    </div>
  );
}
