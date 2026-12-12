"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { formatRoleLabel } from "@/lib/personal/labels";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { User, AccountStatus, CadreStatus } from "@/types/domain";
import {
  Search,
  Plus,
  Edit3,
  Trash2,
  UserCheck,
  CheckCircle2,
  ChevronRight,
  FolderKanban,
  CalendarCheck,
  Store,
  Award,
} from "lucide-react";

const CADRE_STATUS_MAP: Record<string, { label: string; tone: string }> = {
  verified: { label: "Kader Terverifikasi", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  pending_verification: { label: "Menunggu Verifikasi", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  candidate: { label: "Calon Anggota", tone: "bg-sky-50 text-sky-800 border-sky-200" },
  not_verified: { label: "Mahasiswa Biasa", tone: "bg-neutral-100 text-neutral-700 border-neutral-200" },
  rejected: { label: "Ditolak", tone: "bg-rose-50 text-rose-700 border-rose-200" },
};

export default function AdminUsersAndCadresPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, currentUser, refresh } = useAppData();

  const [searchTerm, setSearchTerm] = useState("");
  const [cadreFilter, setCadreFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form states (Add / Edit / Verify / Correct NIM)
  const [name, setName] = useState("");
  const [nim, setNim] = useState("");
  const [email, setEmail] = useState("");
  const [studyProgram, setStudyProgram] = useState("S1 Informatika");
  const [batchYear, setBatchYear] = useState("2024");
  const [accountStatus, setAccountStatus] = useState<AccountStatus>("active");
  const [cadreStatus, setCadreStatus] = useState<CadreStatus>("verified");
  const [memberId, setMemberId] = useState("");

  const filteredUsers = store.users.filter((u) => {
    if (cadreFilter !== "all" && u.cadre_status !== cadreFilter) return false;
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

  const getTrackRecord = (u: User) => {
    const prokerCount = store.roster.filter(
      (r) => r.user_id === u.id || (u.nim && r.nim === u.nim)
    ).length;
    const eventCount = store.tickets.filter(
      (t) => (u.nim && t.participant_nim === u.nim) || t.participant_email === u.email
    ).length;
    const businessCount = store.businesses.filter((b) => b.owner_user_id === u.id).length;
    const achievementCount = store.achievements.filter(
      (a) =>
        a.linked_cadre_ids.includes(u.id) ||
        a.cadre_names.some((cn) => cn.toLowerCase().includes(u.name.toLowerCase()))
    ).length;
    return { prokerCount, eventCount, businessCount, achievementCount };
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setName("");
    setNim("");
    setEmail("");
    setStudyProgram("S1 Informatika");
    setBatchYear("2024");
    setAccountStatus("active");
    setCadreStatus("verified");
    setMemberId("");
    setModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setName(u.name);
    setNim(u.nim || "");
    setEmail(u.email);
    setStudyProgram(u.study_program || "S1 Informatika");
    setBatchYear(u.batch_year || "2024");
    setAccountStatus(u.account_status);
    setCadreStatus(u.cadre_status);
    setMemberId(u.member_id || "");
    setModalOpen(true);
  };

  const handleQuickPromoteToCadre = async (u: User) => {
    try {
      const res = await apiFetch<{ member_id?: string }>(
        `/api/v1/cadres/${encodeURIComponent(u.id)}/verify`,
        { method: "POST" }
      );
      await refresh();
      setFeedback(
        `${u.name} resmi berubah menjadi Kader Terverifikasi${res.member_id ? ` dengan e-KTA ${res.member_id}` : ""}.`
      );
    } catch (err) {
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal memverifikasi kader.");
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !nim.trim()) return;

    try {
      if (editingUser) {
        if (nim.trim() !== (editingUser.nim || "") || accountStatus !== editingUser.account_status) {
          await apiFetch(`/api/v1/admin/users/${encodeURIComponent(editingUser.id)}`, {
            method: "PATCH",
            body: {
              nim: nim.trim(),
              account_status: accountStatus,
            },
          });
        }
        await apiFetch(`/api/v1/cadres/${encodeURIComponent(editingUser.id)}`, {
          method: "PATCH",
          body: {
            cadre_status: cadreStatus,
            member_id: memberId.trim() || undefined,
          },
        });
        setFeedback(`Data akun & kader "${name.trim()}" berhasil diperbarui.`);
      } else {
        await apiFetch("/api/v1/cadres/registry", {
          method: "POST",
          body: {
            nim: nim.trim(),
            name: name.trim(),
            study_program: studyProgram.trim(),
            batch_year: batchYear.trim(),
            preset_member_id: memberId.trim() || undefined,
          },
        });
        setFeedback(`NIM kader "${name.trim()}" (${nim.trim()}) berhasil ditambahkan ke Database Kader.`);
      }
      await refresh();
      setModalOpen(false);
    } catch (err) {
      setFeedback(err instanceof ClientApiError ? err.message : "Gagal menyimpan data akun/kader.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const removedName = deleteTarget.name;
    try {
      await apiFetch(`/api/v1/admin/users/${encodeURIComponent(deleteTarget.id)}`, {
        method: "PATCH",
        body: { account_status: "inactive" },
      });
      await refresh();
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Sumber Data Tunggal (Global Lintas Kabinet)
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Pengguna, Database Kader &amp; Rekam Jejak
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Kelola seluruh akun, ubah mahasiswa biasa menjadi Kader Terverifikasi beserta e-KTA, koreksi NIM, dan pantau rekam jejak proker, kegiatan, bisnis, serta prestasi kader.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Data Kader</span>
        </button>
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
      <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama, NIM Telkom, email, atau nomor e-KTA..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
          />
        </div>
        <select
          value={cadreFilter}
          onChange={(e) => setCadreFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Akun ({store.users.length})</option>
          <option value="verified">Kader Terverifikasi</option>
          <option value="pending_verification">Menunggu Verifikasi</option>
          <option value="candidate">Calon Anggota</option>
          <option value="not_verified">Mahasiswa Biasa</option>
        </select>
      </div>

      {/* Users & Cadres List with Inline Track-Record Summary */}
      <div className="space-y-3">
        {filteredUsers.map((u) => {
          const st = CADRE_STATUS_MAP[u.cadre_status] || CADRE_STATUS_MAP.not_verified;
          const tr = getTrackRecord(u);

          return (
            <div
              key={u.id}
              className="p-4 sm:p-5 rounded-3xl bg-white border border-[#E9E1DC] shadow-xs hover:border-brand-burgundy/40 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${st.tone}`}>
                    {st.label}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950">
                    {formatRoleLabel(u.base_role)}
                  </span>
                  <span className="text-[10px] font-mono text-neutral-light">
                    NIM: {u.nim || "-"}
                  </span>
                  {u.member_id && (
                    <span className="text-[10px] font-mono font-bold text-brand-burgundy bg-brand-burgundy/10 px-2 py-0.5 rounded-md">
                      {u.member_id}
                    </span>
                  )}
                </div>

                <strong className="font-serif text-base text-wine-950 block">{u.name}</strong>

                {/* Inline Track Record Strip (Proker, Kegiatan, Bisnis, Prestasi!) */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-dark pt-0.5">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <FolderKanban className="w-3.5 h-3.5 text-brand-burgundy" />
                    <span>{tr.prokerCount} Proker</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    <CalendarCheck className="w-3.5 h-3.5 text-[#AF7D66]" />
                    <span>{tr.eventCount} Kegiatan</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Store className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{tr.businessCount} Bisnis</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Award className="w-3.5 h-3.5 text-amber-600" />
                    <span>{tr.achievementCount} Prestasi</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {u.cadre_status !== "verified" && (
                  <button
                    type="button"
                    onClick={() => handleQuickPromoteToCadre(u)}
                    className="px-3.5 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1 shadow-xs"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Jadikan Kader + e-KTA</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openEditModal(u)}
                  className="px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit / NIM</span>
                </button>

                {u.id !== currentUser?.id && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(u)}
                    className="p-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100"
                    title="Hapus akun"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}

                <Link
                  href={`/admin/cabinets/${cabinetId}/users/${u.id}`}
                  className="px-3.5 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-1 shadow-xs"
                >
                  <span>Rekam Jejak</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Tambah / Edit Kader & Koreksi NIM */}
      <EditorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        badge="Manajemen Pengguna & Kader Global"
        title={editingUser ? "Edit Akun, Koreksi NIM & Status Kader" : "Tambah Data Kader Baru"}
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
            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">Nama Lengkap *</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">NIM (Koreksi khusus Admin) *</label>
              <input type="text" required value={nim} onChange={(e) => setNim(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm font-mono" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Program Studi</label>
              <input type="text" value={studyProgram} onChange={(e) => setStudyProgram(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Angkatan</label>
              <input type="text" value={batchYear} onChange={(e) => setBatchYear(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Status Kader</label>
              <select value={cadreStatus} onChange={(e) => setCadreStatus(e.target.value as CadreStatus)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                <option value="verified">Kader Terverifikasi</option>
                <option value="pending_verification">Menunggu Verifikasi</option>
                <option value="candidate">Calon Anggota</option>
                <option value="not_verified">Mahasiswa Biasa</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Status Akun</label>
              <select value={accountStatus} onChange={(e) => setAccountStatus(e.target.value as AccountStatus)} className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs">
                <option value="active">Aktif</option>
                <option value="verification_pending">Menunggu Verifikasi Email</option>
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
