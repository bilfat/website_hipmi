"use client";

import { use, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import { ProjectCardGrid } from "@/components/organization/project-card-grid";
import { CreateProjectModal } from "@/components/organization/create-project-modal";
import { ActivityCalendarPanel } from "@/components/organization/activity-calendar-panel";
import { UnitActivityFinancePanel } from "@/components/organization/unit-activity-finance-panel";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { CabinetAssignment, User } from "@/types/domain";
import {
  Layers,
  FolderKanban,
  Calendar,
  CalendarCheck,
  Mail,
  Wallet,
  Plus,
  CheckCircle2,
  ClipboardList,
  ArrowRight,
  Building,
  Eye,
  Handshake,
  Users,
  UserPlus,
  UserMinus,
  AlertCircle,
  Sparkles,
  FileText,
} from "lucide-react";

type UnitTab =
  | "proker"
  | "progress"
  | "roster"
  | "letters"
  | "finance"
  | "events"
  | "internal";

export default function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = use(params);
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const { store, currentUser, permissions, patchPayload, refreshMeOnly } = useAppData();

  const [activeTab, setActiveTab] = useState<UnitTab>("proker");
  const [createProjOpen, setCreateProjOpen] = useState(false);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [selectedStaffCandidate, setSelectedStaffCandidate] = useState<User | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const field = store.fields.find((f) => f.id === workspaceId);
  const compartment = store.compartments.find((c) => c.id === workspaceId);
  const project = store.projects.find((p) => p.id === workspaceId);

  useEffect(() => {
    if (project) {
      router.replace(`/workspace/projects/${project.id}`);
    }
  }, [project, router]);

  if (project) {
    return null;
  }

  const contextType: "field" | "compartment" = field ? "field" : "compartment";
  const currentUnit = field || compartment || store.compartments[0];

  if (!currentUnit) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center text-xs text-neutral-dark">
        Unit workspace tidak ditemukan.
      </div>
    );
  }

  const unitProjects =
    contextType === "field" && field
      ? store.projects.filter((p) => p.field_id === field.id)
      : compartment
      ? store.projects.filter((p) => p.compartment_id === compartment.id)
      : [];

  const fieldComps = field
    ? store.compartments.filter((c) => c.field_id === field.id)
    : [];

  const parentField = compartment
    ? store.fields.find((f) => f.id === compartment.field_id)
    : null;

  const canManageCompartment =
    contextType === "compartment" &&
    Boolean(permissions?.isKakom) &&
    (!permissions?.managedCompartmentId ||
      permissions.managedCompartmentId === compartment?.id);

  const isCompartmentStaff =
    contextType === "compartment" &&
    Boolean(permissions?.isStaff) &&
    Boolean(compartment && permissions?.managedCompartmentIds.includes(compartment.id));

  const activeCompartmentStaff = compartment
    ? (store.cabinet_assignments || []).filter(
        (a) =>
          a.cabinet_id === compartment.cabinet_id &&
          a.compartment_id === compartment.id &&
          a.base_role === "staff" &&
          a.status === "active",
      )
    : [];
  const activeStaffUserIds = activeCompartmentStaff.map((a) => a.user_id);

  const handleAppointStaff = async () => {
    if (!compartment || !selectedStaffCandidate) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ assignment: CabinetAssignment }>(
        "/api/v1/assignments/staff",
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            cabinet_id: compartment.cabinet_id,
            compartment_id: compartment.id,
            user_id: selectedStaffCandidate.id,
          },
        },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          cabinetAssignments: upsertEntityInSlice(prev.cabinetAssignments, res.assignment),
        }),
        { touchesPublicSlice: true },
      );
      if (selectedStaffCandidate.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setToastMsg(
        `${selectedStaffCandidate.name} resmi ditunjuk sebagai Staff ${compartment.name} (otomatis mewarisi paket layanan unit).`,
      );
      setSelectedStaffCandidate(null);
      setStaffModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menunjuk staff kompartemen.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevokeStaff = async (assignmentId: string, staffName: string) => {
    if (!compartment) return;
    if (!window.confirm(`Cabut penugasan Staff ${staffName} pada ${compartment.name}?`)) return;
    setIsBusy(true);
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
      if (res.assignment?.user_id === currentUser?.id) {
        await refreshMeOnly();
      }
      setToastMsg(`Penugasan Staff ${staffName} pada ${compartment.name} telah diakhiri.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mencabut penugasan staff.");
    } finally {
      setIsBusy(false);
    }
  };

  const unitProjectIds = unitProjects.map((p) => p.id);
  const unitProjectSet = new Set(unitProjectIds);
  const unitLetters = store.correspondence.filter(
    (c) => c.project_id && unitProjectSet.has(c.project_id),
  );
  const unitLpjs = store.lpjs.filter(
    (l) => l.project_id && unitProjectSet.has(l.project_id),
  );
  const unitUnitTransactions = (store.finance_transactions || []).filter(
    (t) =>
      (t.wallet_scope ?? "cabinet") === "unit" &&
      t.status !== "rejected" &&
      ((contextType === "compartment" && !t.project_id && (t.compartment_id === currentUnit?.id || t.unit_id === currentUnit?.id)) ||
        (contextType === "field" && !t.project_id && !t.compartment_id && (t.field_id === currentUnit?.id || t.unit_id === currentUnit?.id)) ||
        (t.project_id && unitProjectSet.has(t.project_id))),
  );
  const unitEvents = store.events.filter(
    (e) => e.project_id && unitProjectSet.has(e.project_id),
  );
  const unitRoster = store.roster.filter(
    (r) => r.project_id && unitProjectSet.has(r.project_id),
  );
  const unitProgressCount = unitProjects.reduce(
    (acc, p) => acc + (p.progress_notes?.length || 0),
    0,
  );
  const unitLettersCount = unitLetters.length;
  const unitFinanceCount = unitUnitTransactions.length;

  const unitTabs: {
    id: UnitTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: "proker", label: "Daftar Proker", icon: FolderKanban, count: unitProjects.length },
    { id: "progress", label: "Laporan Progres", icon: Sparkles, count: unitProgressCount },
    { id: "roster", label: "Tim & Roster", icon: Users, count: unitRoster.length },
    { id: "letters", label: "Persuratan & LPJ", icon: Mail, count: unitLetters.length + unitLpjs.length },
    { id: "finance", label: "Keuangan Unit & Proker", icon: Wallet, count: unitFinanceCount },
    { id: "events", label: "Event Proker", icon: CalendarCheck, count: unitEvents.length },
    { id: "internal", label: "Kegiatan & Kalender", icon: Calendar },
  ];

  return (
    <div className="space-y-6 pb-12">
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

      {toastMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 xl:gap-8 items-start">
        {/* Desktop Sticky Left Sidebar Menu (CeLOE LMS Style) */}
        <aside className="hidden lg:block lg:w-[270px] xl:w-[295px] shrink-0 sticky top-24 self-start">
          <div className="p-4 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_8px_28px_rgba(61,15,22,0.05)] space-y-3">
            <div className="px-2 pb-3 border-b border-[#E9E1DC]">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#AF7D66] font-bold block">
                Pengelolaan Proker
              </span>
              <strong className="font-serif text-base text-wine-950 block truncate mt-0.5">
                {currentUnit.name}
              </strong>
              <span className="text-xs text-[#6B6260]">
                {unitProjects.length} Program Kerja
              </span>
            </div>

            <nav aria-label="Menu pengelolaan proker unit" className="space-y-1">
              {unitTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl text-sm font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      isActive
                        ? "bg-brand-burgundy text-white shadow-sm"
                        : "text-neutral-dark hover:text-wine-950 hover:bg-[#FCF8F6]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </span>
                    {typeof tab.count === "number" && (
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded-full shrink-0 ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-[#FAF6F3] text-neutral-dark border border-[#E7DDD5]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Column */}
        <div className="w-full flex-1 min-w-0 space-y-6">
          <section className="p-5 sm:p-7 xl:p-8 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                {contextType === "field" ? "Workspace Bidang" : "Workspace Kompartemen"}
              </span>
              {parentField && (
                <span className="text-[10px] font-medium px-2.5 py-0.5 rounded-full bg-[#FAF6F3] border border-[#E7DDD5] text-neutral-dark">
                  {parentField.name}
                </span>
              )}
              {contextType === "field" && (
                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 inline-flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  Mode Pemantauan Kepala Bidang
                </span>
              )}
            </div>

            <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950 tracking-tight">
              {currentUnit.name}
            </h1>

            <p className="text-sm text-neutral-dark max-w-3xl leading-relaxed">
              {currentUnit.description ||
                "Ruang kerja terpadu untuk memantau kompartemen, program kerja, jadwal pleno, dan pengajuan operasional unit."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canManageCompartment && currentUser && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStaffCandidate(null);
                    setStaffModalOpen(true);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5 text-brand-burgundy" />
                  <span>Kelola Staff ({activeCompartmentStaff.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateProjOpen(true)}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Buat Proker Baru</span>
                </button>
              </>
            )}

            {contextType === "compartment" && (
              <Link
                href={`/workspace/${workspaceId}/pleno`}
                className="min-h-[42px] px-4 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <ClipboardList className="w-3.5 h-3.5 text-brand-burgundy" />
                <span>Pleno &amp; Aktivitas Unit</span>
              </Link>
            )}

            <Link
              href={`/workspace/${workspaceId}/calendar`}
              className="min-h-[42px] px-4 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Calendar className="w-3.5 h-3.5 text-[#8C563E]" />
              <span>Kalender Unit</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#E7DDD5]">
          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FBF2F4] border border-[#E6CCD3] border-t-[3px] border-t-[#5A1722]">
            <span className="text-[10px] font-mono uppercase font-bold text-brand-burgundy flex items-center gap-1.5">
              {contextType === "field" ? (
                <Layers className="w-3.5 h-3.5" />
              ) : (
                <Building className="w-3.5 h-3.5" />
              )}
              <span>{contextType === "field" ? "Kompartemen" : "Pemimpin Unit"}</span>
            </span>
            <strong className="font-serif text-lg sm:text-xl font-bold text-wine-950 block mt-1 truncate">
              {contextType === "field" ? fieldComps.length : currentUnit.leader_name || "-"}
            </strong>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FDF7EE] border border-[#EAD5B7] border-t-[3px] border-t-[#B8734E]">
            <span className="text-[10px] font-mono uppercase font-bold text-[#7E4725] flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Program Kerja</span>
            </span>
            <strong className="font-serif text-lg sm:text-xl font-bold text-wine-950 block mt-1">
              {unitProjects.length}
            </strong>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FAF6F3] border border-[#DFD2C8] border-t-[3px] border-t-[#3D0F16]">
            <span className="text-[10px] font-mono uppercase font-bold text-[#5C5350] flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-sky-700" />
              <span>Persuratan Terkait</span>
            </span>
            <strong className="font-serif text-lg sm:text-xl font-bold text-wine-950 block mt-1">
              {unitLettersCount}
            </strong>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F2F9F5] border border-[#C6E2D3] border-t-[3px] border-t-[#2F7A59]">
            <span className="text-[10px] font-mono uppercase font-bold text-[#225E44] flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5" />
              <span>Transaksi Unit</span>
            </span>
            <strong className="font-serif text-lg sm:text-xl font-bold text-[#153B2A] block mt-1">
              {unitFinanceCount}
            </strong>
          </div>
        </div>
      </section>

      {/* Mobile-only Sticky Horizontal Tabs Bar */}
      <div className="lg:hidden sticky top-[68px] z-20 -mx-4 px-4 py-2 bg-[#F4EDE8]/95 backdrop-blur-md border-b border-[#E2D7D0]/80">
        <div className="p-1 rounded-2xl bg-white border border-[#E2D7D0] shadow-xs flex items-center gap-1 overflow-x-auto no-scrollbar w-full">
          {unitTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? "bg-brand-burgundy text-white shadow-sm"
                    : "text-neutral-dark hover:text-wine-950 hover:bg-[#FAF6F3]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
          className="space-y-6"
        >
          {activeTab === "proker" && (
            <>

      {contextType === "compartment" && compartment && (
        <section className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2">
                <Users className="w-4 h-4 text-brand-burgundy" />
                <span>Staff {compartment.name} ({activeCompartmentStaff.length})</span>
              </h2>
              <p className="text-xs text-neutral-dark">
                Penunjukan &amp; pencabutan Staff Kompartemen merupakan wewenang Kepala Kompartemen (wajib Kader Terverifikasi). Staff aktif otomatis mewarisi hak penuh Paket Layanan Khusus unit ini.
              </p>
            </div>
            {canManageCompartment && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStaffCandidate(null);
                  setStaffModalOpen(true);
                }}
                className="min-h-[42px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tunjuk Staff via NIM</span>
              </button>
            )}
          </div>

          {activeCompartmentStaff.length > 0 ? (
            <div className="overflow-x-auto rounded-2xl border border-[#E7DDD5]">
              <table className="w-full text-left border-collapse min-w-[560px]">
                <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5C5350] font-bold">
                    <th className="py-3 px-4 w-12">No</th>
                    <th className="py-3 px-4">Nama Lengkap</th>
                    <th className="py-3 px-4">NIM</th>
                    <th className="py-3 px-4">Jabatan</th>
                    {canManageCompartment && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE7E1] text-xs bg-white">
                  {activeCompartmentStaff.map((asg, index) => {
                    const usr = store.users.find((u) => u.id === asg.user_id);
                    if (!usr) return null;
                    return (
                      <tr key={asg.id} className="hover:bg-[#FAF6F3]/80 transition-colors">
                        <td className="py-3 px-4 font-mono text-[#6B6260]">{index + 1}</td>
                        <td className="py-3 px-4">
                          <strong className="font-serif text-sm text-wine-950 block">{usr.name}</strong>
                          <span className="text-[11px] text-neutral-dark">{usr.email}</span>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-wine-950 whitespace-nowrap">
                          {usr.nim || "-"}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6F3] border border-[#E7DDD5] text-brand-burgundy text-[11px] font-semibold">
                            {asg.position_title || "Staff Kompartemen"}
                          </span>
                        </td>
                        {canManageCompartment && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRevokeStaff(asg.id, usr.name)}
                              className="min-h-[34px] px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
                              title="Cabut Penugasan Staff"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Cabut</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-neutral-dark p-4 rounded-2xl bg-[#FAF6F3] border border-dashed border-[#D8CAC1] text-center">
              Belum ada Staff Kompartemen aktif pada unit ini.
            </p>
          )}
        </section>
      )}

      {contextType === "field" && fieldComps.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-burgundy" />
            <span>Kompartemen di Bawah {field?.name}</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {fieldComps.map((c) => {
              const compProjs = store.projects.filter((p) => p.compartment_id === c.id);
              return (
                <Link
                  key={c.id}
                  href={`/workspace/${c.id}`}
                  className="p-5 rounded-3xl bg-white border border-[#E2D7D0] border-t-[3px] border-t-[#5A1722] shadow-[0_6px_22px_rgba(61,15,22,0.05)] hover:border-brand-burgundy/45 hover:shadow-md transition-all group space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-md bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                      {c.code}
                    </span>
                    <span className="text-[11px] font-mono text-neutral-dark">
                      {compProjs.length} Proker
                    </span>
                  </div>
                  <strong className="font-serif text-base text-wine-950 block group-hover:text-brand-burgundy transition-colors">
                    {c.name}
                  </strong>
                  <p className="text-[11px] text-neutral-dark line-clamp-2">{c.description}</p>
                  <div className="pt-2 border-t border-[#E7DDD5] flex items-center justify-between text-[11px]">
                    <span className="text-[#5C5350] truncate">Kakom: {c.leader_name || "Belum ditempatkan"}</span>
                    <span className="font-semibold text-brand-burgundy inline-flex items-center gap-1 shrink-0">
                      Pantau <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <ProjectCardGrid
        store={store}
        projects={unitProjects}
        defaultViewMode="table"
        showFieldFilter={false}
        showCompartmentFilter={contextType === "field"}
        canCreateProject={canManageCompartment}
        onCreateProject={() => setCreateProjOpen(true)}
        title={
          contextType === "field"
            ? `Seluruh Program Kerja di ${field?.name || "Bidang"}`
            : `Program Kerja ${compartment?.name || "Kompartemen"}`
        }
        subtitle={
          contextType === "field"
            ? "Gunakan filter kompartemen di atas untuk menyaring proker. Klik proker untuk inspeksi Project 360."
            : "Tampilan tabel program kerja di bawah naungan kompartemen. Klik Buka Proker untuk mengelola roster panitia, progres, surat, keuangan, dan LPJ."
        }
      />

      <section className="p-4 sm:p-5 rounded-3xl bg-white/90 border border-[#E9E1DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-700 flex items-center justify-center shrink-0">
            <Handshake className="w-5 h-5" />
          </div>
          <div>
            <strong className="font-serif text-sm text-wine-950 block">
              Butuh Referensi Sponsor atau Mitra Perusahaan?
            </strong>
            <p className="text-xs text-neutral-dark">
              Akses Direktori Sponsor &amp; Mitra untuk melihat daftar perusahaan dan riwayat kerja sama HIPMI.
            </p>
          </div>
        </div>
        <Link
          href="/organization/directory/companies"
          className="px-4 py-2 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 hover:text-brand-burgundy inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center transition-colors"
        >
          <span>Buka Direktori Mitra</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </section>
            </>
          )}

          {/* TAB 2: LAPORAN PROGRES SELURUH PROKER UNIT */}
          {activeTab === "progress" && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-sm space-y-4">
              <div className="pb-3 border-b border-[#E9E1DC]">
                <h2 className="font-serif text-lg font-bold text-wine-950">
                  Pantauan Laporan Progres Proker ({unitProgressCount})
                </h2>
                <p className="text-xs text-neutral-dark">
                  Ringkasan catatan perkembangan naratif dari seluruh program kerja di {currentUnit.name}.
                </p>
              </div>
              {unitProjects.some((p) => (p.progress_notes?.length || 0) > 0) ? (
                <div className="space-y-3">
                  {unitProjects.flatMap((p) =>
                    (p.progress_notes || []).map((note) => (
                      <div
                        key={note.id}
                        className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            href={`/workspace/projects/${p.id}?tab=overview`}
                            className="font-serif font-bold text-sm text-brand-burgundy hover:underline"
                          >
                            {p.name}
                          </Link>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white border border-[#E9E1DC] text-wine-950">
                            {note.stage}
                          </span>
                        </div>
                        <p className="text-wine-950">
                          <strong>Capaian:</strong> {note.achievements}
                        </p>
                        <p className="text-neutral-dark">
                          <strong>Kendala:</strong> {note.obstacles}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <p className="text-xs text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                  Belum ada catatan progres naratif dari proker di unit ini.
                </p>
              )}
            </div>
          )}

          {/* TAB 3: TIM & ROSTER PROKER UNIT */}
          {activeTab === "roster" && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-sm space-y-4">
              <div className="pb-3 border-b border-[#E9E1DC]">
                <h2 className="font-serif text-lg font-bold text-wine-950">
                  Tim &amp; Roster Proker Unit ({unitRoster.length})
                </h2>
                <p className="text-xs text-neutral-dark">
                  Daftar pengelola proker dan panitia yang aktif di {currentUnit.name}.
                </p>
              </div>
              {unitRoster.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {unitRoster.map((m) => {
                    const p = unitProjects.find((pr) => pr.id === m.project_id);
                    return (
                      <Link
                        key={m.id}
                        href={p ? `/workspace/projects/${p.id}?tab=roster` : "#"}
                        className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <strong className="font-serif text-sm text-wine-950 block truncate">
                            {m.name}
                          </strong>
                          <span className="text-[11px] text-neutral-dark block truncate">
                            {m.role_title} • {p?.name || "Proker"}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md shrink-0 ${
                            m.access_level === "Manager"
                              ? "bg-brand-burgundy text-white"
                              : "bg-white border border-[#E9E1DC] text-neutral-dark"
                          }`}
                        >
                          {m.access_level === "Manager" ? "Pengelola" : "Anggota"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                  Belum ada roster panitia terdaftar pada proker unit ini.
                </p>
              )}
            </div>
          )}

          {/* TAB 4: PERSURATAN & LPJ PROKER UNIT */}
          {activeTab === "letters" && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-sm space-y-5">
              <div className="pb-3 border-b border-[#E9E1DC]">
                <h2 className="font-serif text-lg font-bold text-wine-950">
                  Persuratan &amp; LPJ Proker Unit ({unitLetters.length + unitLpjs.length})
                </h2>
                <p className="text-xs text-neutral-dark">
                  Pantauan surat pengajuan dan LPJ seluruh program kerja di bawah {currentUnit.name}.
                </p>
              </div>
              {unitLetters.length > 0 || unitLpjs.length > 0 ? (
                <div className="space-y-3 text-xs">
                  {unitLetters.map((l) => {
                    const p = unitProjects.find((pr) => pr.id === l.project_id);
                    return (
                      <Link
                        key={l.id}
                        href={p ? `/workspace/projects/${p.id}?tab=letters` : "#"}
                        className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy">
                            SURAT • {l.status}
                          </span>
                          <strong className="font-serif text-sm text-wine-950 block truncate">
                            {l.title}
                          </strong>
                          <span className="text-[11px] text-neutral-dark">
                            {p?.name || l.unit_name}
                          </span>
                        </div>
                        <ArrowRight className="w-4 h-4 text-brand-burgundy shrink-0" />
                      </Link>
                    );
                  })}
                  {unitLpjs.map((lpj) => {
                    const p = unitProjects.find((pr) => pr.id === lpj.project_id);
                    return (
                      <Link
                        key={lpj.id}
                        href={`/organization/lpj/${lpj.id}`}
                        className="p-4 rounded-2xl bg-[#FDF7F2] border border-[#E8B577]/60 hover:border-brand-burgundy/40 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono font-bold uppercase text-[#8C563E]">
                            LPJ PROKER • {lpj.status}
                          </span>
                          <strong className="font-serif text-sm text-wine-950 block truncate">
                            {lpj.title}
                          </strong>
                          <span className="text-[11px] text-neutral-dark">
                            {p?.name || "Program Kerja"}
                          </span>
                        </div>
                        <FileText className="w-4 h-4 text-brand-burgundy shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                  Belum ada pengajuan surat atau LPJ dari proker unit ini.
                </p>
              )}
            </div>
          )}

          {/* TAB 5: KEUANGAN UNIT & PROKER */}
          {activeTab === "finance" && (
            <div className="space-y-6">
              <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-sm space-y-4">
                <div className="pb-3 border-b border-[#E9E1DC]">
                  <h2 className="font-serif text-lg font-bold text-wine-950">
                    Catatan Keuangan {currentUnit.name}
                  </h2>
                  <p className="text-xs text-neutral-dark">
                    Catat pemasukan &amp; pengeluaran kas unit per kegiatan, impor via Excel dengan Link Bukti, atau transfer ke/dari Bendum.
                  </p>
                </div>
                <UnitActivityFinancePanel
                  unitLabel={currentUnit.name}
                  cabinetId={currentUnit.cabinet_id}
                  compartmentId={contextType === "compartment" ? currentUnit.id : null}
                  fieldId={contextType === "field" ? currentUnit.id : null}
                  canWrite={
                    contextType === "compartment"
                      ? canManageCompartment || isCompartmentStaff
                      : Boolean(permissions?.isKabid)
                  }
                />
              </div>

              <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-sm space-y-4">
                <div className="pb-3 border-b border-[#E9E1DC]">
                  <h2 className="font-serif text-lg font-bold text-wine-950">
                    Ringkasan Saldo Program Kerja di {currentUnit.name} ({unitProjects.length})
                  </h2>
                  <p className="text-xs text-neutral-dark">
                    Klik program kerja untuk memantau detail catatan kegiatan keuangan proker tersebut.
                  </p>
                </div>
                {unitProjects.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {unitProjects.map((p) => {
                      const pTx = (store.finance_transactions || []).filter(
                        (t) =>
                          (t.wallet_scope ?? "cabinet") === "unit" &&
                          t.project_id === p.id &&
                          t.status !== "rejected",
                      );
                      const pInc = pTx
                        .filter((t) => t.type === "income")
                        .reduce((s, t) => s + t.amount, 0);
                      const pExp = pTx
                        .filter((t) => t.type === "expense")
                        .reduce((s, t) => s + t.amount, 0);
                      const pBal = pInc - pExp;
                      return (
                        <Link
                          key={p.id}
                          href={`/workspace/projects/${p.id}?tab=finance`}
                          className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <strong className="font-serif text-sm text-wine-950 block truncate">
                              {p.name}
                            </strong>
                            <span className="text-[11px] text-neutral-dark">
                              {pTx.length} transaksi • Masuk Rp {pInc.toLocaleString("id-ID")} • Keluar Rp {pExp.toLocaleString("id-ID")}
                            </span>
                          </div>
                          <strong className="font-mono text-sm text-brand-burgundy shrink-0">
                            Rp {pBal.toLocaleString("id-ID")}
                          </strong>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                    Belum ada program kerja di unit ini.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: EVENT PROKER UNIT */}
          {activeTab === "events" && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-sm space-y-4">
              <div className="pb-3 border-b border-[#E9E1DC]">
                <h2 className="font-serif text-lg font-bold text-wine-950">
                  Event Proker Unit ({unitEvents.length})
                </h2>
                <p className="text-xs text-neutral-dark">
                  Event yang diselenggarakan oleh program kerja di bawah {currentUnit.name}.
                </p>
              </div>
              {unitEvents.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {unitEvents.map((ev) => {
                    const p = unitProjects.find((pr) => pr.id === ev.project_id);
                    return (
                      <Link
                        key={ev.id}
                        href={p ? `/workspace/projects/${p.id}?tab=events` : `/organization/events/${ev.id}`}
                        className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 space-y-1.5"
                      >
                        <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy">
                          {ev.category}
                        </span>
                        <strong className="font-serif text-sm text-wine-950 block">
                          {ev.title}
                        </strong>
                        <p className="text-[11px] text-neutral-dark">
                          {p?.name || ev.organizer_unit} • {ev.location}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                  Belum ada event proker pada unit ini.
                </p>
              )}
            </div>
          )}

          {/* TAB 7: KEGIATAN & KALENDER UNIT */}
          {activeTab === "internal" && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-sm">
              <ActivityCalendarPanel scopedWorkspaceId={workspaceId} compact />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
        </div>
      </div>

      {canManageCompartment && compartment && (
        <EditorialModal
          isOpen={staffModalOpen}
          onClose={() => setStaffModalOpen(false)}
          badge="Kewenangan Kepala Kompartemen"
          title={`Tunjuk Staff ${compartment.name}`}
          subtitle="Cari Kader Terverifikasi berdasarkan NIM atau nama untuk bergabung menjadi Staff Kompartemen pada periode kabinet aktif."
          maxWidth="md"
          footer={
            <>
              <button
                type="button"
                onClick={() => setStaffModalOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!selectedStaffCandidate || isBusy}
                onClick={() => void handleAppointStaff()}
                className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-40 text-white text-xs font-semibold shadow-sm"
              >
                {isBusy ? "Menyimpan..." : "Tetapkan Staff Kompartemen"}
              </button>
            </>
          }
        >
          <CadreNimLookup
            users={store.users}
            assignedUserIds={activeStaffUserIds}
            selectedUserId={selectedStaffCandidate?.id}
            mode="select"
            onSelect={(u) => setSelectedStaffCandidate(u)}
            onClearSelection={() => setSelectedStaffCandidate(null)}
          />
        </EditorialModal>
      )}

      {canManageCompartment && currentUser && (
        <CreateProjectModal
          isOpen={createProjOpen}
          onClose={() => setCreateProjOpen(false)}
          store={store}
          currentUser={currentUser}
          defaultCompartmentId={compartment?.id}
          onCreated={(projName) =>
            setToastMsg(`Draf program kerja "${projName}" berhasil dibuat di ${compartment?.name}!`)
          }
        />
      )}
    </div>
  );
}
