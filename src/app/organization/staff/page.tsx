"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { UserAvatar } from "@/components/ui/user-avatar";
import { buildStaffAppointmentBlockedMap } from "@/lib/assignment-eligibility";
import {
  getCabinetServiceAssignment,
  SPECIAL_SERVICES_CATALOG,
} from "@/lib/admin/service-catalog";
import type { CabinetAssignment, User } from "@/types/domain";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Layers,
  Search,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";

export default function OrganizationCompartmentStaffPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 rounded-xl bg-white border border-[#E6DCD6] text-xs text-[#5E524E]">
          Memuat data Staff Kompartemen...
        </div>
      }
    >
      <OrganizationCompartmentStaffContent />
    </Suspense>
  );
}

function OrganizationCompartmentStaffContent() {
  const searchParams = useSearchParams();
  const { store, currentUser, permissions, patchPayload, refreshMeOnly } = useAppData();

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<User | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeCabinet =
    store.cabinets.find((c) => c.status === "active") || store.cabinets[0] || null;

  const requestedCompId = searchParams.get("compartmentId");

  const targetCompartment = useMemo(() => {
    const cabComps = store.compartments.filter(
      (c) => !activeCabinet || c.cabinet_id === activeCabinet.id,
    );
    if (requestedCompId) {
      const found = cabComps.find((c) => c.id === requestedCompId);
      if (found) return found;
    }
    if (permissions?.managedCompartmentId) {
      const own = cabComps.find((c) => c.id === permissions.managedCompartmentId);
      if (own) return own;
    }
    if (permissions?.managedFieldId) {
      return cabComps.find((c) => c.field_id === permissions.managedFieldId) ?? null;
    }
    if (permissions?.isTopManagement || permissions?.isSystemAdmin || permissions?.isSekum) {
      return cabComps[0] ?? null;
    }
    return null;
  }, [
    store.compartments,
    activeCabinet,
    requestedCompId,
    permissions?.managedCompartmentId,
    permissions?.managedFieldId,
    permissions?.isTopManagement,
    permissions?.isSystemAdmin,
    permissions?.isSekum,
  ]);

  const parentField = useMemo(
    () =>
      targetCompartment
        ? store.fields.find((f) => f.id === targetCompartment.field_id) ?? null
        : null,
    [store.fields, targetCompartment],
  );

  const canManageCompartment = Boolean(
    targetCompartment &&
      permissions?.isKakom &&
      (!permissions.managedCompartmentId ||
        permissions.managedCompartmentId === targetCompartment.id),
  );

  const canSwitchCompartment = Boolean(
    permissions?.isKabid || permissions?.isTopManagement || permissions?.isSystemAdmin || permissions?.isSekum,
  );

  const selectableCompartments = useMemo(() => {
    const cabComps = store.compartments.filter(
      (c) => !activeCabinet || c.cabinet_id === activeCabinet.id,
    );
    if (permissions?.isKabid && permissions.managedFieldId) {
      return cabComps.filter((c) => c.field_id === permissions.managedFieldId);
    }
    return cabComps;
  }, [store.compartments, activeCabinet, permissions?.isKabid, permissions?.managedFieldId]);

  const activeCompartmentStaff = useMemo(() => {
    if (!targetCompartment) return [];
    return (store.cabinet_assignments || []).filter(
      (a) =>
        a.cabinet_id === targetCompartment.cabinet_id &&
        a.compartment_id === targetCompartment.id &&
        a.base_role === "staff" &&
        a.status === "active",
    );
  }, [store.cabinet_assignments, targetCompartment]);

  const activeStaffUserIds = useMemo(
    () => activeCompartmentStaff.map((a) => a.user_id),
    [activeCompartmentStaff],
  );

  const staffRows = useMemo(() => {
    const userById = new Map(store.users.map((u) => [u.id, u]));
    return activeCompartmentStaff
      .map((asg) => ({
        assignment: asg,
        user: userById.get(asg.user_id) ?? null,
      }))
      .filter((row): row is { assignment: CabinetAssignment; user: User } => Boolean(row.user));
  }, [activeCompartmentStaff, store.users]);

  const filteredStaffRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return staffRows;
    return staffRows.filter(
      ({ user, assignment }) =>
        user.name.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        (user.nim || "").toLowerCase().includes(q) ||
        (user.study_program || "").toLowerCase().includes(q) ||
        (assignment.position_title || "").toLowerCase().includes(q),
    );
  }, [staffRows, searchQuery]);

  const inheritedServices = useMemo(() => {
    if (!targetCompartment) return [];
    const cfg = getCabinetServiceAssignment(store);
    return SPECIAL_SERVICES_CATALOG.filter(
      (svc) => cfg.service_owners[svc.key] === targetCompartment.id,
    );
  }, [store, targetCompartment]);

  const handleAppointStaff = async () => {
    if (!targetCompartment || !selectedCandidate) return;
    setIsBusy(true);
    setErrorMsg(null);
    setToastMsg(null);
    try {
      const res = await apiFetch<{ assignment: CabinetAssignment }>(
        "/api/v1/assignments/staff",
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            cabinet_id: targetCompartment.cabinet_id,
            compartment_id: targetCompartment.id,
            user_id: selectedCandidate.id,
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
      if (selectedCandidate.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setToastMsg(
        `${selectedCandidate.name} resmi ditunjuk sebagai Staff ${targetCompartment.name}.`,
      );
      setSelectedCandidate(null);
      setStaffModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menunjuk staff kompartemen.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevokeStaff = async (assignmentId: string, staffName: string) => {
    if (!targetCompartment) return;
    if (!window.confirm(`Cabut penugasan Staff ${staffName} pada ${targetCompartment.name}?`)) {
      return;
    }
    setIsBusy(true);
    setErrorMsg(null);
    setToastMsg(null);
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
      setToastMsg(`Penugasan Staff ${staffName} pada ${targetCompartment.name} telah diakhiri.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mencabut penugasan staff.");
    } finally {
      setIsBusy(false);
    }
  };

  if (!permissions?.canAccessOrganization || !targetCompartment) {
    return (
      <div className="max-w-3xl mx-auto py-8">
        <div className="p-6 rounded-xl bg-white border border-[#E6DCD6] text-center space-y-3">
          <Users className="w-8 h-8 text-brand-burgundy mx-auto" />
          <h1 className="font-serif text-lg sm:text-xl font-bold text-wine-950">
            Data Kompartemen Tidak Tersedia
          </h1>
          <p className="text-xs sm:text-sm text-[#5E524E] max-w-md mx-auto">
            Halaman Staff Kompartemen hanya dapat diakses oleh pengurus unit kompartemen, Kepala Bidang, atau pimpinan organisasi.
          </p>
          <Link
            href="/organization/dashboard"
            className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5 pb-12">
      {/* Header Section */}
      <section className="p-4 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {parentField && (
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#FAF6F3] border border-[#EDE4DF] text-[#5E524E]">
                  {parentField.name}
                </span>
              )}
              <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy">
                {targetCompartment.code} • {targetCompartment.name}
              </span>
              {!canManageCompartment && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 inline-flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  <span>Mode Lihat</span>
                </span>
              )}
            </div>

            <h1 className="font-serif text-xl sm:text-2xl font-bold text-wine-950 tracking-tight">
              Staff Kompartemen
            </h1>

            <p className="text-xs sm:text-sm text-[#5E524E] max-w-3xl leading-relaxed">
              {canManageCompartment
                ? `Kelola daftar staff aktif ${targetCompartment.name}. Penunjukan wajib kader terverifikasi melalui NIM dan otomatis mewarisi akses operasional proker, surat, kas, event, serta layanan unit.`
                : `Daftar staff aktif yang bertugas pada ${targetCompartment.name} beserta hak akses operasional unit yang berjalan bersama Ketua Kompartemen.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canSwitchCompartment && selectableCompartments.length > 1 && (
              <div className="relative">
                <label htmlFor="select-comp-staff" className="sr-only">
                  Pilih Kompartemen
                </label>
                <select
                  id="select-comp-staff"
                  value={targetCompartment.id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    if (typeof window !== "undefined") {
                      const url = new URL(window.location.href);
                      url.searchParams.set("compartmentId", nextId);
                      window.history.replaceState({}, "", url.toString());
                    }
                    window.location.search = `?compartmentId=${encodeURIComponent(nextId)}`;
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#FAF6F3] border border-[#E6DCD6] text-xs font-semibold text-wine-950 focus:outline-none focus:border-brand-burgundy"
                >
                  {selectableCompartments.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {canManageCompartment && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCandidate(null);
                  setStaffModalOpen(true);
                }}
                className="min-h-[42px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer w-full sm:w-auto"
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Tunjuk Staff via NIM</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Grid (2 cols mobile, 3 cols desktop) */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 pt-3 border-t border-[#EDE4DF]">
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#FCF8F6] border border-[#EDE4DF]">
            <span className="text-[11px] font-mono uppercase font-bold text-brand-burgundy flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Staff Aktif</span>
            </span>
            <strong className="font-serif text-lg sm:text-xl font-bold text-wine-950 block mt-1 tabular-nums">
              {staffRows.length} Orang
            </strong>
          </div>

          <div className="p-3 sm:p-3.5 rounded-xl bg-[#FCF8F6] border border-[#EDE4DF]">
            <span className="text-[11px] font-mono uppercase font-bold text-[#225E44] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Hak Operasional</span>
            </span>
            <strong className="text-xs sm:text-sm font-semibold text-wine-950 block mt-1.5 leading-snug">
              Proker, Surat, Kas &amp; Event
            </strong>
          </div>

          <div className="col-span-2 lg:col-span-1 p-3 sm:p-3.5 rounded-xl bg-[#FCF8F6] border border-[#EDE4DF]">
            <span className="text-[11px] font-mono uppercase font-bold text-[#7E4725] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Layanan Khusus Unit</span>
            </span>
            <strong className="text-xs sm:text-sm font-semibold text-wine-950 block mt-1.5 leading-snug">
              {inheritedServices.length > 0
                ? inheritedServices.map((s) => s.shortLabel).join(", ")
                : "Tidak ada layanan khusus"}
            </strong>
          </div>
        </div>
      </section>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-[11px] font-semibold text-rose-700 hover:underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Active Staff Table Card */}
      <section className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-[#EDE4DF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-base sm:text-lg font-bold text-wine-950">
              Daftar Staff Aktif ({filteredStaffRows.length})
            </h2>
            <p className="text-[11px] sm:text-xs text-[#5E524E]">
              {targetCompartment.name} • Hanya menampilkan penugasan staff yang sedang aktif.
            </p>
          </div>

          {staffRows.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#8C563E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, NIM, atau prodi..."
                aria-label="Cari staff kompartemen"
                className="w-full min-h-[38px] pl-8 pr-8 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E6DCD6] text-xs text-wine-950 placeholder:text-[#8A7D79] focus:outline-none focus:border-brand-burgundy"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Reset pencarian staff"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#6B6260] hover:text-wine-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {staffRows.length === 0 ? (
          <div className="p-6 sm:p-10 text-center space-y-3 bg-[#FCF8F6]/60">
            <div className="w-11 h-11 rounded-full bg-white border border-[#E6DCD6] flex items-center justify-center mx-auto text-brand-burgundy">
              <Users className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="font-serif text-base font-bold text-wine-950">
                Belum ada Staff Kompartemen aktif
              </p>
              <p className="text-xs text-[#5E524E] leading-relaxed">
                {canManageCompartment
                  ? `Gunakan tombol Tunjuk Staff via NIM untuk menetapkan kader terverifikasi ke ${targetCompartment.name} agar dapat membantu mengelola proker, persuratan, kas, dan event.`
                  : `Belum ada penugasan staff aktif pada ${targetCompartment.name} saat ini.`}
              </p>
            </div>
            {canManageCompartment && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCandidate(null);
                  setStaffModalOpen(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tunjuk Staff via NIM</span>
              </button>
            )}
          </div>
        ) : filteredStaffRows.length === 0 ? (
          <div className="p-6 text-center space-y-2.5 bg-[#FCF8F6]/60">
            <p className="text-xs sm:text-sm font-semibold text-wine-950">
              Tidak ada staff yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="min-h-[36px] px-4 py-1.5 rounded-full bg-white border border-[#E6DCD6] hover:border-brand-burgundy/40 text-xs font-semibold text-brand-burgundy cursor-pointer"
            >
              Tampilkan Semua Staff
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5C5350] font-bold">
                  <th className="py-2.5 px-3 sm:py-3 sm:px-4 w-12">No</th>
                  <th className="py-2.5 px-3 sm:py-3 sm:px-4">Nama &amp; Email</th>
                  <th className="py-2.5 px-3 sm:py-3 sm:px-4">NIM &amp; Prodi</th>
                  <th className="py-2.5 px-3 sm:py-3 sm:px-4">Jabatan</th>
                  {canManageCompartment && (
                    <th className="py-2.5 px-3 sm:py-3 sm:px-4 text-right">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7E1] text-xs bg-white">
                {filteredStaffRows.map(({ assignment, user }, index) => (
                  <tr key={assignment.id} className="hover:bg-[#FAF6F3]/80 transition-colors">
                    <td className="py-2.5 px-3 sm:py-3 sm:px-4 font-mono text-[#6B6260] tabular-nums">
                      {index + 1}
                    </td>
                    <td className="py-2.5 px-3 sm:py-3 sm:px-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          src={user.avatar_url}
                          name={user.name}
                          className="w-8 h-8 rounded-full shrink-0"
                          textClassName="text-xs"
                        />
                        <div className="min-w-0">
                          <strong className="font-semibold text-sm text-wine-950 block truncate">
                            {user.name}
                          </strong>
                          <span className="text-[11px] text-[#5E524E] block truncate">
                            {user.email}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 sm:py-3 sm:px-4 whitespace-nowrap">
                      <span className="font-mono font-semibold text-wine-950 block tabular-nums">
                        {user.nim || "-"}
                      </span>
                      <span className="text-[11px] text-[#5E524E] block truncate max-w-[180px]">
                        {user.study_program || "-"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 sm:py-3 sm:px-4 whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6F3] border border-[#E7DDD5] text-brand-burgundy text-[11px] font-semibold inline-block">
                        {assignment.position_title || "Staff Kompartemen"}
                      </span>
                    </td>
                    {canManageCompartment && (
                      <td className="py-2.5 px-3 sm:py-3 sm:px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRevokeStaff(assignment.id, user.name)}
                          className="min-h-[36px] px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
                          title={`Cabut penugasan ${user.name}`}
                        >
                          <UserMinus className="w-3.5 h-3.5 shrink-0" />
                          <span>Cabut</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Appoint Staff Modal (Kakom Only) */}
      {canManageCompartment && (
        <EditorialModal
          isOpen={staffModalOpen}
          onClose={() => setStaffModalOpen(false)}
          badge="Kewenangan Kepala Kompartemen"
          title={`Tunjuk Staff ${targetCompartment.name}`}
          subtitle="Cari Kader Terverifikasi berdasarkan NIM atau nama untuk bergabung menjadi Staff Kompartemen pada periode kabinet aktif."
          maxWidth="md"
          footer={
            <>
              <button
                type="button"
                onClick={() => setStaffModalOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!selectedCandidate || isBusy}
                onClick={() => void handleAppointStaff()}
                className="min-h-[40px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                {isBusy ? "Menyimpan..." : "Tetapkan Staff Kompartemen"}
              </button>
            </>
          }
        >
          <CadreNimLookup
            users={store.users}
            assignedUserIds={activeStaffUserIds}
            blockedReasonsByUserId={buildStaffAppointmentBlockedMap(
              store.cabinet_assignments,
              targetCompartment.cabinet_id,
              targetCompartment.id,
            )}
            selectedUserId={selectedCandidate?.id}
            mode="select"
            onSelect={(u) => setSelectedCandidate(u)}
            onClearSelection={() => setSelectedCandidate(null)}
          />
        </EditorialModal>
      )}
    </div>
  );
}
