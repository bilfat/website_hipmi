"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import type { BootstrapUser } from "@/types/bootstrap";
import { formatRoleLabel } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { UserAvatar } from "@/components/ui/user-avatar";
import { User, AccountStatus, CadreStatus } from "@/types/domain";
import {
  Search,
  Edit3,
  Trash2,
  UserCheck,
  CheckCircle2,
  Database,
} from "lucide-react";

const CADRE_STATUS_MAP: Record<string, { label: string; tone: string }> = {
  verified: { label: "Kader Terverifikasi", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  pending_verification: { label: "Mahasiswa Biasa", tone: "bg-neutral-100 text-neutral-700 border-neutral-200" },
  candidate: { label: "Mahasiswa Biasa", tone: "bg-neutral-100 text-neutral-700 border-neutral-200" },
  not_verified: { label: "Mahasiswa Biasa", tone: "bg-neutral-100 text-neutral-700 border-neutral-200" },
  rejected: { label: "Ditolak", tone: "bg-rose-50 text-rose-700 border-rose-200" },
};

export default function AdminUsersAndCadresPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, currentUser, patchPayload, refreshMeOnly } = useAppData();

  const [searchTerm, setSearchTerm] = useState("");
  const [cadreFilter, setCadreFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form states (Edit / Verify / Correct NIM)
  const [name, setName] = useState("");
  const [nim, setNim] = useState("");
  const [email, setEmail] = useState("");
  const [accountStatus, setAccountStatus] = useState<AccountStatus>("active");
  const [cadreStatus, setCadreStatus] = useState<CadreStatus>("verified");
  const [memberId, setMemberId] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const f = new URLSearchParams(window.location.search).get("filter");
    if (f && ["all", "verified", "not_verified", "email_pending", "rejected"].includes(f)) {
      setCadreFilter(f);
    }
  }, []);

  const filteredUsers = store.users.filter((u) => {
    if (cadreFilter === "email_pending") {
      if (u.account_status !== "verification_pending") return false;
    } else if (cadreFilter !== "all" && u.cadre_status !== cadreFilter) {
      return false;
    }
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (
        !u.name.toLowerCase().includes(q) &&
        !(u.nim || "").toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q) &&
        !(u.member_id || "").toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setName(u.name);
    setNim(u.nim || "");
    setEmail(u.email);
    setAccountStatus(u.account_status);
    setCadreStatus(u.cadre_status);
    setMemberId(u.member_id || "");
    setModalOpen(true);
  };

  const handleQuickPromoteToCadre = async (u: User) => {
    try {
      const res = await apiFetch<{
        cadre?: BootstrapUser;
        member_id?: string;
        matched_registry_id?: string | null;
      }>(
        `/api/v1/cadres/${encodeURIComponent(u.id)}/verify`,
        { method: "POST", skipGlobalMutationEvent: true }
      );
      patchPayload((prev) => ({
        ...prev,
        users: res.cadre
          ? upsertEntityInSlice(prev.users, res.cadre)
          : prev.users,
        cadreRegistry: res.matched_registry_id
          ? prev.cadreRegistry.map((reg) =>
              reg.id === res.matched_registry_id
                ? { ...reg, matched_profile_id: u.id }
                : reg,
            )
          : prev.cadreRegistry,
      }));
      if (u.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setFeedback(
        `${u.name} resmi berubah menjadi Kader Terverifikasi${res.member_id ? ` dengan e-KTA ${res.member_id}` : ""}.`
      );
    } catch (err) {
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal memverifikasi kader.");
    }
  };

  const handleQuickActivateEmail = async (u: User) => {
    try {
      const res = await apiFetch<{ user?: BootstrapUser }>(
        `/api/v1/admin/users/${encodeURIComponent(u.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { account_status: "active" },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        users: res.user
          ? upsertEntityInSlice(prev.users, res.user)
          : prev.users.map((item) =>
              item.id === u.id ? { ...item, account_status: "active" } : item,
            ),
      }));
      setFeedback(`Akun email "${u.name}" telah diaktifkan oleh Admin.`);
      if (u.id === currentUser?.id) {
        await refreshMeOnly();
      }
    } catch (err) {
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal mengaktifkan akun.");
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !nim.trim()) return;

    try {
      let latestUser: BootstrapUser | undefined;
      if (nim.trim() !== (editingUser.nim || "") || accountStatus !== editingUser.account_status) {
        const uRes = await apiFetch<{ user: BootstrapUser }>(
          `/api/v1/admin/users/${encodeURIComponent(editingUser.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              nim: nim.trim(),
              account_status: accountStatus,
            },
          },
        );
        latestUser = uRes.user;
      }
      const nextCadreStatus =
        latestUser?.cadre_status === "verified" && cadreStatus === editingUser.cadre_status
          ? "verified"
          : cadreStatus;
      const shouldPatchCadre =
        nextCadreStatus !== (latestUser?.cadre_status ?? editingUser.cadre_status) ||
        memberId.trim() !== (latestUser?.member_id ?? editingUser.member_id ?? "");
      let updatedUser = latestUser;
      if (shouldPatchCadre) {
        const cRes = await apiFetch<{ cadre: BootstrapUser }>(
          `/api/v1/cadres/${encodeURIComponent(editingUser.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              cadre_status: nextCadreStatus,
              member_id: memberId.trim() || undefined,
            },
          },
        );
        updatedUser = cRes.cadre ?? latestUser;
      }
      if (updatedUser) {
        patchPayload((prev) => ({
          ...prev,
          users: upsertEntityInSlice(prev.users, updatedUser),
        }));
      }
      if (editingUser.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setFeedback(`Data akun & status kader "${name.trim() || editingUser.name}" berhasil diperbarui.`);
      setModalOpen(false);
    } catch (err) {
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal menyimpan data akun.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const removedName = deleteTarget.name;
    try {
      const res = await apiFetch<{ user?: BootstrapUser }>(
        `/api/v1/admin/users/${encodeURIComponent(deleteTarget.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { account_status: "inactive" },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        users: res.user
          ? upsertEntityInSlice(prev.users, res.user)
          : prev.users.map((item) =>
              item.id === deleteTarget.id
                ? { ...item, account_status: "inactive" }
                : item,
            ),
      }));
      setDeleteTarget(null);
      setFeedback(`Akun "${removedName}" telah dinonaktifkan.`);
    } catch (err) {
      setDeleteTarget(null);
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal menonaktifkan akun.");
    }
  };

  return (
    <div className="space-y-6 pb-14">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
            Sumber Data Tunggal (Global Lintas Kabinet)
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Manajemen Pengguna
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Lihat seluruh akun pengguna terdaftar beserta status akun, NIM, e-KTA, dan jabatannya, serta lakukan koreksi NIM atau aktivasi/verifikasi kader manual. Untuk input atau impor NIM kader baru, gunakan menu <strong>Database Kader</strong>.
          </p>
        </div>

        <Link
          href={`/admin/cabinets/${cabinetId}/cadres`}
          className="min-h-[42px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center justify-center gap-1.5 w-full sm:w-auto shrink-0 transition-colors"
        >
          <Database className="w-4 h-4" />
          <span>Database Kader (Input NIM / Excel)</span>
        </Link>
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

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-white border border-[#E2D7D0] shadow-[0_4px_16px_rgba(61,15,22,0.04)] flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#6B6260] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama, NIM Telkom, email, atau nomor e-KTA..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full min-h-[42px] pl-9 pr-3.5 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20"
          />
        </div>
        <select
          value={cadreFilter}
          onChange={(e) => setCadreFilter(e.target.value)}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-xs text-wine-950 font-medium"
        >
          <option value="all">Semua Akun ({store.users.length})</option>
          <option value="verified">Kader Terverifikasi</option>
          <option value="not_verified">Mahasiswa Biasa</option>
          <option value="email_pending">Email Belum Aktif</option>
        </select>
      </div>

      {/* Users List (Mobile Cards + Clean 4-Column Desktop Table) */}
      <div className="rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] overflow-hidden">
        {filteredUsers.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-dark">
            Tidak ada akun pengguna yang cocok dengan filter pencarian.
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E7DDD5] text-xs">
              {filteredUsers.map((u) => {
                const st = CADRE_STATUS_MAP[u.cadre_status] || CADRE_STATUS_MAP.not_verified;
                return (
                  <div key={u.id} className="p-4 space-y-3 min-w-0">
                    <div className="flex items-start justify-between gap-2.5 min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={u.avatar_url}
                          name={u.name}
                          className="w-9 h-9 rounded-xl shrink-0"
                          textClassName="text-xs"
                        />
                        <div className="min-w-0">
                          <p className="font-serif font-bold text-sm text-wine-950 truncate">{u.name}</p>
                          <p className="text-[11px] text-neutral-dark truncate">{u.email}</p>
                        </div>
                      </div>
                      <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${st.tone}`}>
                        {st.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] text-[11px]">
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono uppercase text-[#6B6260] block">NIM</span>
                        <strong className="font-mono text-wine-950 block truncate">{u.nim || "-"}</strong>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono uppercase text-[#6B6260] block">Jabatan</span>
                        <strong className="text-wine-950 block truncate">{formatRoleLabel(u.base_role)}</strong>
                      </div>
                      <div className="col-span-2 flex flex-wrap items-center gap-1.5 pt-0.5">
                        {u.member_id ? (
                          <span className="text-[10px] font-mono font-bold text-brand-burgundy bg-white border border-[#EBD8DD] px-2 py-0.5 rounded-md">
                            {u.member_id}
                          </span>
                        ) : (
                          <span className="text-[10px] text-[#6B6260] font-mono">Belum ada e-KTA</span>
                        )}
                        {u.account_status === "verification_pending" && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                            Email Belum Aktif
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {u.account_status === "verification_pending" && (
                        <button
                          type="button"
                          onClick={() => handleQuickActivateEmail(u)}
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Aktifkan Email</span>
                        </button>
                      )}
                      {u.cadre_status !== "verified" && (
                        <button
                          type="button"
                          onClick={() => handleQuickPromoteToCadre(u)}
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Jadikan Kader</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] text-wine-950 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3 shrink-0" />
                        <span>Edit / NIM</span>
                      </button>
                      {u.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-rose-50 border border-rose-200 text-rose-700"
                          title="Hapus akun"
                          aria-label={`Hapus akun ${u.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead className="bg-[#FAF6F3] border-b border-[#E2D7D0]">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5C5350] font-bold">
                    <th className="py-3.5 px-4 sm:px-5 font-semibold min-w-[220px]">Akun &amp; Identitas</th>
                    <th className="py-3.5 px-4 font-semibold min-w-[180px]">NIM &amp; e-KTA</th>
                    <th className="py-3.5 px-4 font-semibold min-w-[175px]">Status &amp; Jabatan</th>
                    <th className="py-3.5 px-4 sm:px-5 text-right font-semibold min-w-[190px]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7DDD5] text-xs">
                  {filteredUsers.map((u) => {
                    const st = CADRE_STATUS_MAP[u.cadre_status] || CADRE_STATUS_MAP.not_verified;

                    return (
                      <tr key={u.id} className="hover:bg-[#FAF6F3]/80 transition-colors align-middle">
                        <td className="py-3.5 px-4 sm:px-5">
                          <div className="flex items-center gap-3 min-w-[200px] max-w-[280px]">
                            <UserAvatar
                              src={u.avatar_url}
                              name={u.name}
                              className="w-9 h-9 rounded-xl shrink-0"
                              textClassName="text-xs"
                            />
                            <div className="min-w-0">
                              <p className="font-serif font-bold text-sm text-wine-950 truncate">{u.name}</p>
                              <p className="text-[11px] text-neutral-dark truncate">{u.email}</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap space-y-1">
                          <div className="font-mono text-wine-950 font-medium">{u.nim || "-"}</div>
                          {u.member_id ? (
                            <span className="inline-block text-[10px] font-mono font-bold text-brand-burgundy bg-[#F8EFF1] border border-[#EBD8DD] px-2 py-0.5 rounded-md">
                              {u.member_id}
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#6B6260] font-mono">Belum ada e-KTA</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${st.tone}`}>
                              {st.label}
                            </span>
                            {u.account_status === "verification_pending" && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                                Email Belum Aktif
                              </span>
                            )}
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#FAF6F3] border border-[#E7DDD5] text-wine-950">
                              {formatRoleLabel(u.base_role)}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 sm:px-5 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {u.account_status === "verification_pending" && (
                              <button
                                type="button"
                                onClick={() => handleQuickActivateEmail(u)}
                                className="min-h-[36px] px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs transition-colors whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Aktifkan Email</span>
                              </button>
                            )}
                            {u.cadre_status !== "verified" && (
                              <button
                                type="button"
                                onClick={() => handleQuickPromoteToCadre(u)}
                                className="min-h-[36px] px-3 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs transition-colors whitespace-nowrap"
                              >
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>Jadikan Kader</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="w-3 h-3 shrink-0" />
                              <span>Edit / NIM</span>
                            </button>

                            {u.id !== currentUser?.id && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 transition-colors shrink-0"
                                title="Hapus akun"
                                aria-label={`Hapus akun ${u.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          </>
        )}
      </div>

      {/* Modal Edit Akun & Koreksi NIM */}
      <EditorialModal
        isOpen={modalOpen && Boolean(editingUser)}
        onClose={() => setModalOpen(false)}
        badge="Manajemen Akun Pengguna"
        title="Edit Akun, Koreksi NIM & Status Kader"
        subtitle="Status Terverifikasi otomatis menerbitkan e-KTA dan membuka akses fitur Keanggotaan bagi akun tersebut."
        maxWidth="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950">
              Batal
            </button>
            <button type="submit" form="admin-user-crud-form" className="px-6 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold shadow-sm">
              Simpan Data
            </button>
          </>
        }
      >
        <form id="admin-user-crud-form" onSubmit={handleSaveUser} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 p-3 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5]">
              <span className="text-[10px] font-mono uppercase text-[#6B6260] font-semibold block">Nama &amp; Email Akun</span>
              <strong className="text-sm text-wine-950 block">{name || "-"}</strong>
              <span className="text-[11px] text-neutral-dark">{email || "-"}</span>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">NIM (Koreksi khusus Admin) *</label>
              <input type="text" required value={nim} onChange={(e) => setNim(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm font-mono" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Status Kader</label>
              <select value={cadreStatus} onChange={(e) => setCadreStatus(e.target.value as CadreStatus)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                <option value="verified">Kader Terverifikasi</option>
                <option value="not_verified">Mahasiswa Biasa</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Status Akun</label>
              <select value={accountStatus} onChange={(e) => setAccountStatus(e.target.value as AccountStatus)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                <option value="active">Aktif (Email Terkonfirmasi)</option>
                <option value="verification_pending">Email Belum Aktif</option>
                <option value="inactive">Nonaktif</option>
                <option value="suspended">Ditangguhkan (Suspended)</option>
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">Nomor e-KTA (otomatis jika dikosongkan saat Terverifikasi)</label>
              <input type="text" value={memberId} onChange={(e) => setMemberId(e.target.value)} placeholder="HIPMI-PT-2024-XXXX" className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono" />
            </div>
          </div>
        </form>
      </EditorialModal>

      {/* Modal Konfirmasi Hapus */}
      <EditorialModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        badge="Konfirmasi Hapus"
        title={`Hapus Akun ${deleteTarget?.name || ""}?`}
        maxWidth="sm"
        footer={
          <>
            <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950">
              Batal
            </button>
            <button type="button" onClick={handleConfirmDelete} className="px-5 py-2 rounded-full bg-rose-700 text-white text-xs font-semibold">
              Ya, Hapus
            </button>
          </>
        }
      >
        <p className="text-xs text-neutral-dark">
          Penghapusan akun akan dicatat secara permanen pada Log Audit Sistem.
        </p>
      </EditorialModal>
    </div>
  );
}
