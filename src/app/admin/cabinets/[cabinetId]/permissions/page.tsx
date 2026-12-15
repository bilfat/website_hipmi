"use client";

import { use, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { patchEntityInSlice } from "@/lib/client/app-data-patchers";
import { formatRoleLabel } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { User } from "@/types/domain";
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  UserPlus,
  UserMinus,
  CheckCircle2,
  Info,
  Check,
  X,
  Lock,
} from "lucide-react";

const GOVERNANCE_MATRIX = [
  {
    capability: "Kelola Kabinet, Struktur, Master Jabatan & Penempatan BPH/Kabid/Kakom",
    admin: true,
    topMgmt: false,
    sekum: false,
    bendum: false,
    kakom: false,
  },
  {
    capability: "Atur Distribusi 7 Layanan Khusus & Reviewer LPJ",
    admin: true,
    topMgmt: false,
    sekum: false,
    bendum: false,
    kakom: false,
  },
  {
    capability: "Koreksi NIM & Kelola Hak Akses Admin Sistem (is_system_admin)",
    admin: true,
    topMgmt: false,
    sekum: false,
    bendum: false,
    kakom: false,
  },
  {
    capability: "Verifikasi & Penomoran Surat Organisasi",
    admin: false,
    topMgmt: false,
    sekum: true,
    bendum: false,
    kakom: false,
  },
  {
    capability: "Persetujuan Pengajuan Dana, Pencairan, Settlement & Kas",
    admin: false,
    topMgmt: false,
    sekum: false,
    bendum: true,
    kakom: false,
  },
  {
    capability: "Tunjuk Staff Kompartemen, Project Manager & Tutup Program Kerja",
    admin: false,
    topMgmt: false,
    sekum: false,
    bendum: false,
    kakom: true,
  },
  {
    capability: "Review & Persetujuan LPJ Organisasi (Sesuai Pengaturan)",
    admin: false,
    topMgmt: true,
    sekum: true,
    bendum: false,
    kakom: false,
  },
  {
    capability: "Pemantauan Lintas Bidang, Proker & 7 Layanan (Read-Only)",
    admin: true,
    topMgmt: true,
    sekum: true,
    bendum: true,
    kakom: false,
  },
];

export default function AdminAccessPermissionsPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, currentUser, patchPayload, refreshMeOnly } = useAppData();

  const cab = store.cabinets.find((c) => c.id === cabinetId) || store.cabinets[0];

  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<User | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const systemAdmins = store.users.filter(
    (u) =>
      u.is_system_admin === true ||
      u.base_role === "system_admin" ||
      u.additional_permissions?.includes("system:superadmin")
  );
  const systemAdminIds = systemAdmins.map((u) => u.id);

  const handleGrantAdmin = async () => {
    if (!selectedUser) return;
    if (systemAdminIds.includes(selectedUser.id)) {
      setGrantModalOpen(false);
      return;
    }

    try {
      await apiFetch("/api/v1/admin/system-admins", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: { user_id: selectedUser.id },
      });
      patchPayload((prev) => ({
        ...prev,
        users: patchEntityInSlice(prev.users, selectedUser.id, {
          is_system_admin: true,
        }),
      }));
      if (selectedUser.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setFeedback(`Hak akses Admin Sistem berhasil diberikan kepada ${selectedUser.name}.`);
      setSelectedUser(null);
      setGrantModalOpen(false);
    } catch (err) {
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal memberikan akses Admin Sistem.");
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget || !currentUser) return;
    if (revokeTarget.id === currentUser.id) return;

    const targetName = revokeTarget.name;
    try {
      await apiFetch(`/api/v1/admin/system-admins?user_id=${encodeURIComponent(revokeTarget.id)}`, {
        method: "DELETE",
        skipGlobalMutationEvent: true,
      });
      patchPayload((prev) => ({
        ...prev,
        users: patchEntityInSlice(prev.users, revokeTarget.id, (u) => ({
          ...u,
          is_system_admin: false,
          base_role: u.base_role === "system_admin" ? "kader" : u.base_role,
          additional_permissions: (u.additional_permissions ?? []).filter(
            (p) => p !== "system:superadmin",
          ),
        })),
      }));
      setRevokeTarget(null);
      setFeedback(`Hak akses Admin Sistem untuk ${targetName} berhasil dicabut.`);
    } catch (err) {
      setRevokeTarget(null);
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal mencabut akses Admin Sistem.");
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
            Keamanan &amp; Tata Kelola • {cab?.name}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Hak Akses Admin Sistem
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Kelola akun yang memiliki izin masuk ke Panel Admin untuk mengelola kabinet, struktur, database kader, dan distribusi 7 paket layanan khusus.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedUser(null);
            setGrantModalOpen(true);
          }}
          className="min-h-[42px] px-4 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center justify-center gap-1.5 w-full sm:w-auto shrink-0 transition-colors"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Tambah Admin Sistem</span>
        </button>
      </div>

      {/* Segregation of Duties Banner */}
      <div className="p-4 rounded-2xl bg-amber-50/85 border border-amber-200/90 text-xs text-amber-950 flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <strong className="font-semibold block">
            Prinsip Pemisahan Wewenang (Segregation of Duties)
          </strong>
          <p>
            Jabatan struktural (Ketua Umum, BPH, Kabid, maupun Kakom) <strong>tidak otomatis</strong> membuka akses Panel Admin. Hanya akun yang ditunjuk secara eksplisit di daftar ini yang mendapatkan tombol <strong>Admin</strong> di Topbar. Sebaliknya, Admin Sistem tidak mengambil alih persetujuan surat Sekum, pencairan dana Bendum, atau penunjukan Project Manager oleh Kakom.
          </p>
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
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Active System Admins List */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E7DDD5]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold text-wine-950">
                Pemegang Akses Admin Sistem ({systemAdmins.length})
              </h2>
              <p className="text-[11px] text-neutral-dark">
                Setiap penambahan atau pencabutan izin langsung tercatat permanen di Log Audit.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {systemAdmins.map((admin) => {
            const isSelf = admin.id === currentUser?.id;
            const isPrimaryBaseAdmin = admin.base_role === "system_admin";

            return (
              <div
                key={admin.id}
                className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-brand-darkWine text-[#F5D6A8] font-serif text-base font-bold flex items-center justify-center shrink-0">
                    {admin.name.charAt(0)}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className="font-serif text-base text-wine-950">
                        {admin.name}
                      </strong>
                      {isSelf && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F8EFF1] text-brand-burgundy border border-[#EBD8DD]">
                          Akun Anda Saat Ini
                        </span>
                      )}
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {isPrimaryBaseAdmin ? "Admin Sistem Utama" : "Izin Tambahan Admin"}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-dark truncate">
                      <span className="font-mono">NIM: {admin.nim || "-"}</span> •{" "}
                      <span>{admin.email}</span> •{" "}
                      <span>Peran Struktural: {formatRoleLabel(admin.base_role)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                  {isSelf ? (
                    <span className="min-h-[38px] max-w-full px-3.5 py-1.5 rounded-full bg-white border border-[#E2D7D0] text-[#5C5350] text-[11px] font-medium inline-flex items-center gap-1.5">
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>Dilindungi (Tidak dapat cabut diri sendiri)</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRevokeTarget(admin)}
                      className="min-h-[42px] px-4 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>Cabut Akses Admin</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Governance Separation Matrix */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FAF6F3] border border-[#E7DDD5] text-wine-950 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-brand-burgundy" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-bold text-wine-950">
              Peta Batas Wewenang Organisasi
            </h2>
            <p className="text-[11px] text-neutral-dark">
              Ringkasan otoritas baku HIPMI PT Telkom University agar tidak terjadi tumpang tindih kewenangan.
            </p>
          </div>
        </div>

        {/* Mobile Capability Cards (< md) */}
        <div className="md:hidden space-y-2.5 text-xs">
          {GOVERNANCE_MATRIX.map((row) => {
            const roles = [
              { label: "Admin Sistem", ok: row.admin },
              { label: "Top Mgmt", ok: row.topMgmt },
              { label: "Sekum", ok: row.sekum },
              { label: "Bendum", ok: row.bendum },
              { label: "Kakom", ok: row.kakom },
            ].filter((r) => r.ok);

            return (
              <div key={row.capability} className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-2">
                <p className="font-semibold text-wine-950 leading-snug">{row.capability}</p>
                <div className="flex flex-wrap gap-1.5">
                  {roles.map((r) => (
                    <span
                      key={r.label}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold"
                    >
                      <Check className="w-3 h-3" />
                      <span>{r.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Matrix Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-[#FAF6F3] border-b border-[#E2D7D0] text-[10px] font-mono uppercase text-[#5C5350] font-bold">
                <th className="py-3 px-3 min-w-[260px]">Kewenangan / Aksi</th>
                <th className="py-3 px-2 text-center">Admin Sistem</th>
                <th className="py-3 px-2 text-center">Top Mgmt</th>
                <th className="py-3 px-2 text-center">Sekum</th>
                <th className="py-3 px-2 text-center">Bendum</th>
                <th className="py-3 px-2 text-center">Kakom</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DDD5]">
              {GOVERNANCE_MATRIX.map((row) => (
                <tr key={row.capability} className="hover:bg-[#FAF6F3]/80">
                  <td className="py-3 px-3 font-medium text-wine-950">
                    {row.capability}
                  </td>
                  {[row.admin, row.topMgmt, row.sekum, row.bendum, row.kakom].map(
                    (allowed, idx) => (
                      <td key={idx} className="py-3 px-2 text-center">
                        {allowed ? (
                          <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                            <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
                            <X className="w-3 h-3" />
                          </div>
                        )}
                      </td>
                    )
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Tambah Admin Sistem */}
      <EditorialModal
        isOpen={grantModalOpen}
        onClose={() => setGrantModalOpen(false)}
        badge="Otorisasi Panel Admin"
        title="Tambah Admin Sistem"
        subtitle="Cari pengguna berdasarkan NIM atau nama untuk memberikan hak akses penuh ke Panel Admin."
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setGrantModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!selectedUser}
              onClick={handleGrantAdmin}
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-40 text-white text-xs font-semibold shadow-sm"
            >
              Berikan Akses Admin
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Pastikan hanya pengurus inti yang bertanggung jawab atas sistem &amp; struktur data yang diberikan akses Admin Sistem.
            </span>
          </div>

          <CadreNimLookup
            users={store.users}
            assignedUserIds={systemAdminIds}
            selectedUserId={selectedUser?.id}
            mode="select"
            onSelect={(u) => setSelectedUser(u)}
            onClearSelection={() => setSelectedUser(null)}
          />
        </div>
      </EditorialModal>

      {/* Modal Konfirmasi Cabut Akses */}
      <EditorialModal
        isOpen={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        badge="Konfirmasi Pencabutan Akses"
        title={`Cabut Akses Admin ${revokeTarget?.name || ""}?`}
        subtitle="Pengguna tidak lagi dapat membuka Panel Admin, namun jabatan struktural dan riwayat kadernya tetap utuh."
        maxWidth="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRevokeTarget(null)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmRevoke}
              className="px-5 py-2 rounded-full bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold shadow-sm"
            >
              Ya, Cabut Akses
            </button>
          </>
        }
      >
        <p className="text-xs text-neutral-dark leading-relaxed">
          Tindakan ini akan mencabut izin <strong className="font-mono text-wine-950">system:superadmin</strong> dari akun{" "}
          <strong className="text-wine-950">{revokeTarget?.name}</strong> (NIM: {revokeTarget?.nim || "-"}) dan mencatatnya pada Log Audit Sistem.
        </p>
      </EditorialModal>
    </div>
  );
}
