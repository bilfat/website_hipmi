"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import { formatRoleLabel } from "@/lib/personal/labels";
import type { BootstrapUser } from "@/types/bootstrap";
import { CadreStatus } from "@/types/domain";
import {
  ChevronLeft,
  User as UserIcon,
  Award,
  Briefcase,
  FolderKanban,
  CalendarCheck,
  Store,
  History,
  CheckCircle2,
  AlertCircle,
  Save,
} from "lucide-react";

type DetailTab = "identitas" | "keanggotaan" | "jabatan" | "proker" | "agenda" | "bisnis_prestasi" | "riwayat";

export default function AdminUserTrackRecordPage({
  params,
}: {
  params: Promise<{ cabinetId: string; userId: string }>;
}) {
  const { cabinetId, userId } = use(params);
  const { store, currentUser, patchPayload, refreshMeOnly } = useAppData();

  const user = store.users.find((u) => u.id === userId);
  const [activeTab, setActiveTab] = useState<DetailTab>("identitas");
  const [nim, setNim] = useState(user?.nim || "");
  const [cadreStatus, setCadreStatus] = useState<CadreStatus>(user?.cadre_status || "not_verified");
  const [memberId, setMemberId] = useState(user?.member_id || "");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setNim(user.nim || "");
    setCadreStatus(user.cadre_status || "not_verified");
    setMemberId(user.member_id || "");
  }, [user]);

  if (!user) {
    return (
      <div className="p-12 text-center rounded-3xl bg-white border border-[#E9E1DC] space-y-4">
        <AlertCircle className="w-10 h-10 text-brand-burgundy mx-auto" />
        <h2 className="font-serif text-xl font-bold text-wine-950">Akun Tidak Ditemukan</h2>
        <Link
          href={`/admin/cabinets/${cabinetId}/users`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
        >
          <ChevronLeft className="w-4 h-4" /> Kembali ke Pengguna &amp; Kader
        </Link>
      </div>
    );
  }

  const userRoster = store.roster.filter(
    (r) => r.user_id === user.id
  );
  const userReservationIds = new Set(
    store.reservations
      .filter((reservation) => reservation.user_id === user.id)
      .map((reservation) => reservation.id),
  );
  const userTickets = store.tickets.filter(
    (ticket) => userReservationIds.has(ticket.reservation_id),
  );
  const userBusinesses = store.businesses.filter((b) => b.owner_user_id === user.id);
  const userAchievements = store.achievements.filter(
    (achievement) => achievement.linked_cadre_ids.includes(user.id)
  );
  const userActivities = store.activity_history.filter((a) =>
    a.actor_user_id === user.id
  );

  const handleSaveCadreVerification = async () => {
    try {
      const nextNim = nim.trim();
      let latestUser: BootstrapUser | undefined;
      if (nextNim && nextNim !== (user.nim || "")) {
        const uRes = await apiFetch<{ user: BootstrapUser }>(
          `/api/v1/admin/users/${encodeURIComponent(user.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: { nim: nextNim },
          },
        );
        latestUser = uRes.user;
      }
      let matchedRegistryId: string | null = null;
      if (cadreStatus === "verified" && user.cadre_status !== "verified") {
        const vRes = await apiFetch<{
          cadre?: BootstrapUser;
          matched_registry_id?: string | null;
        }>(`/api/v1/cadres/${encodeURIComponent(user.id)}/verify`, {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: memberId.trim() ? { member_id: memberId.trim() } : undefined,
        });
        latestUser = vRes.cadre ?? latestUser;
        matchedRegistryId = vRes.matched_registry_id ?? null;
      } else {
        const cRes = await apiFetch<{ cadre?: BootstrapUser }>(
          `/api/v1/cadres/${encodeURIComponent(user.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              cadre_status: cadreStatus,
              member_id: memberId.trim() || undefined,
            },
          },
        );
        latestUser = cRes.cadre ?? latestUser;
      }
      if (latestUser) {
        const finalizedUser = latestUser;
        patchPayload((prev) => ({
          ...prev,
          users: upsertEntityInSlice(prev.users, finalizedUser),
          cadreRegistry: matchedRegistryId
            ? prev.cadreRegistry.map((reg) =>
                reg.id === matchedRegistryId
                  ? { ...reg, matched_profile_id: user.id }
                  : reg,
              )
            : prev.cadreRegistry,
        }));
      }
      if (user.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setNotice("NIM, status kader, dan nomor e-KTA berhasil diperbarui.");
    } catch (err) {
      setNotice(err instanceof ClientApiError ? err.message : "Gagal memperbarui data kader.");
    }
  };

  const tabs: { id: DetailTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "identitas", label: "Identitas", icon: UserIcon },
    { id: "keanggotaan", label: "Keanggotaan & e-KTA", icon: Award },
    { id: "jabatan", label: "Jabatan", icon: Briefcase },
    { id: "proker", label: `Proker (${userRoster.length})`, icon: FolderKanban },
    { id: "agenda", label: `Kegiatan (${userTickets.length})`, icon: CalendarCheck },
    { id: "bisnis_prestasi", label: `Bisnis & Prestasi (${userBusinesses.length + userAchievements.length})`, icon: Store },
    { id: "riwayat", label: "Riwayat", icon: History },
  ];

  return (
    <div className="space-y-6 pb-14">
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] space-y-1.5">
        <Link
          href={`/admin/cabinets/${cabinetId}/users`}
          className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Pengguna &amp; Database Kader</span>
        </Link>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
          Rekam Jejak: {user.name}
        </h1>
        <p className="text-xs text-neutral-dark">
          NIM: <strong className="font-mono text-wine-950">{user.nim || "-"}</strong> •{" "}
          {formatRoleLabel(user.base_role)} •{" "}
          {user.member_id ? `e-KTA: ${user.member_id}` : "Belum memiliki e-KTA"}
        </p>
      </div>

      {/* 4 Summary Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-4 rounded-2xl bg-[#FBF2F4] border border-[#E6CCD3] border-t-[3px] border-t-[#5A1722] shadow-[0_4px_14px_rgba(90,23,34,0.05)]">
          <span className="text-[10px] font-mono uppercase font-bold text-brand-burgundy block">Proker Diikuti</span>
          <strong className="font-serif text-2xl text-wine-950 mt-0.5 block">{userRoster.length}</strong>
        </div>
        <div className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E2D7D0] border-t-[3px] border-t-[#3D0F16] shadow-[0_4px_14px_rgba(61,15,22,0.04)]">
          <span className="text-[10px] font-mono uppercase font-bold text-[#5C5350] block">Kegiatan / Event</span>
          <strong className="font-serif text-2xl text-wine-950 mt-0.5 block">{userTickets.length}</strong>
        </div>
        <div className="p-4 rounded-2xl bg-[#F2F9F5] border border-[#C6E2D3] border-t-[3px] border-t-[#2F7A59] shadow-[0_4px_14px_rgba(47,122,89,0.05)]">
          <span className="text-[10px] font-mono uppercase font-bold text-[#225E44] block">Bisnis Kader</span>
          <strong className="font-serif text-2xl text-[#153B2A] mt-0.5 block">{userBusinesses.length}</strong>
        </div>
        <div className="p-4 rounded-2xl bg-[#FDF7EE] border border-[#EAD5B7] border-t-[3px] border-t-[#B8734E] shadow-[0_4px_14px_rgba(184,115,78,0.05)]">
          <span className="text-[10px] font-mono uppercase font-bold text-[#7E4725] block">Prestasi</span>
          <strong className="font-serif text-2xl text-wine-950 mt-0.5 block">{userAchievements.length}</strong>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-[11px] font-semibold text-emerald-700 hover:underline">
            Tutup
          </button>
        </div>
      )}

      {/* 7 Non-Wrapping Scrollable Tabs */}
      <div className="p-1.5 rounded-2xl bg-white border border-[#E9E1DC] shadow-xs flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full max-w-full">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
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

      {/* Tab Content */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm text-xs space-y-4">
        {activeTab === "identitas" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[
              { label: "Nama Lengkap", value: user.name },
              { label: "NIM", value: user.nim || "-" },
              { label: "Email", value: user.email },
              { label: "Program Studi", value: user.study_program || "-" },
              { label: "Status Akun", value: user.account_status },
              { label: "Jabatan Saat Ini", value: formatRoleLabel(user.base_role) },
            ].map((item) => (
              <div key={item.label} className="p-4 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5]">
                <span className="text-[10px] font-mono uppercase font-semibold text-[#6B6260] block">{item.label}</span>
                <strong className="text-sm text-wine-950 mt-0.5 block">{item.value}</strong>
              </div>
            ))}
          </div>
        )}

        {activeTab === "keanggotaan" && (
          <div className="space-y-4 max-w-xl">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">NIM Mahasiswa (Koreksi khusus Admin)</label>
              <input
                type="text"
                value={nim}
                onChange={(e) => setNim(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Status Keanggotaan Kader</label>
              <select
                value={cadreStatus}
                onChange={(e) => setCadreStatus(e.target.value as CadreStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs"
              >
                <option value="verified">Kader Terverifikasi (Aktifkan e-KTA)</option>
                <option value="pending_verification">Menunggu Verifikasi</option>
                <option value="candidate">Calon Anggota</option>
                <option value="not_verified">Mahasiswa Biasa</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Nomor e-KTA Resmi</label>
              <input
                type="text"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                placeholder="Terbit otomatis bila dikosongkan"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] font-mono text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveCadreVerification}
              className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Verifikasi &amp; e-KTA</span>
            </button>
          </div>
        )}

        {activeTab === "jabatan" && (() => {
          const userAssignments = (store.cabinet_assignments || []).filter((a) => a.user_id === user.id);
          return userAssignments.length > 0 ? (
            <div className="space-y-2.5">
              {userAssignments.map((asg) => {
                const cab = store.cabinets.find((c) => c.id === asg.cabinet_id);
                const comp = asg.compartment_id ? store.compartments.find((c) => c.id === asg.compartment_id) : null;
                const fld = asg.field_id ? store.fields.find((f) => f.id === asg.field_id) : null;
                return (
                  <div key={asg.id} className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3">
                    <div>
                      <strong className="font-serif text-sm text-wine-950 block">{asg.position_title || formatRoleLabel(asg.base_role)}</strong>
                      <span className="text-[11px] text-neutral-dark">
                        {cab?.name || asg.cabinet_id}
                        {comp ? ` • ${comp.name}` : fld ? ` • ${fld.name}` : ""}
                        {asg.sk_number ? ` • ${asg.sk_number}` : ""}
                      </span>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase ${
                      asg.status === "active"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-neutral-100 border-neutral-200 text-neutral-600"
                    }`}>
                      {asg.status === "active" ? "Aktif" : "Demisioner / Berakhir"}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] text-neutral-dark">
              Belum ada riwayat penugasan struktural pada tabel cabinet_assignments.
            </div>
          );
        })()}

        {activeTab === "proker" && (
          <div className="space-y-2.5">
            {userRoster.length > 0 ? (
              userRoster.map((r) => {
                const proj = store.projects.find((p) => p.id === r.project_id);
                return (
                  <div key={r.id} className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3">
                    <div>
                      <strong className="font-serif text-sm text-wine-950 block">{proj?.name || r.project_id}</strong>
                      <span className="text-[11px] text-neutral-dark">{r.role_title} ({r.access_level})</span>
                    </div>
                    <Link href={`/workspace/projects/${r.project_id}`} className="text-brand-burgundy font-semibold hover:underline">
                      Lihat Proker →
                    </Link>
                  </div>
                );
              })
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">Belum tercatat mengikuti program kerja.</p>
            )}
          </div>
        )}

        {activeTab === "agenda" && (
          <div className="space-y-2.5">
            {userTickets.length > 0 ? (
              userTickets.map((t) => {
                const evt = store.events.find((e) => e.id === t.event_id);
                return (
                  <div key={t.id} className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3">
                    <div>
                      <strong className="font-serif text-sm text-wine-950 block">{evt?.title || t.event_id}</strong>
                      <span className="text-[11px] font-mono text-neutral-dark">{t.ticket_token}</span>
                    </div>
                    <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${t.is_checked_in ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-amber-50 text-amber-800 border-amber-200"}`}>
                      {t.is_checked_in ? "Hadir" : "Terdaftar"}
                    </span>
                  </div>
                );
              })
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">Belum ada riwayat keikutsertaan event.</p>
            )}
          </div>
        )}

        {activeTab === "bisnis_prestasi" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <h3 className="font-serif text-sm font-bold text-wine-950">Bisnis Kader ({userBusinesses.length})</h3>
              {userBusinesses.length > 0 ? (
                userBusinesses.map((b) => (
                  <div key={b.id} className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                    <strong className="text-wine-950 block">{b.name}</strong>
                    <span className="text-[11px] text-neutral-dark">{b.category} • {b.publication_status}</span>
                  </div>
                ))
              ) : (
                <p className="text-neutral-dark p-4 rounded-2xl bg-[#FCF8F6]">Belum ada bisnis terdaftar.</p>
              )}
            </div>
            <div className="space-y-2.5">
              <h3 className="font-serif text-sm font-bold text-wine-950">Prestasi Kader ({userAchievements.length})</h3>
              {userAchievements.length > 0 ? (
                userAchievements.map((a) => (
                  <div key={a.id} className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                    <strong className="text-wine-950 block">{a.title}</strong>
                    <span className="text-[11px] text-neutral-dark">{a.level} • {a.year}</span>
                  </div>
                ))
              ) : (
                <p className="text-neutral-dark p-4 rounded-2xl bg-[#FCF8F6]">Belum ada prestasi tercatat.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "riwayat" && (
          <div className="space-y-2.5">
            {userActivities.length > 0 ? (
              userActivities.map((a) => (
                <div key={a.id} className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] flex items-center justify-between gap-2">
                  <span>
                    <strong>{a.actor_name}</strong> {a.action}{" "}
                    <span className="text-brand-burgundy font-semibold">{a.target}</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#6B6260] shrink-0">
                    {new Date(a.timestamp).toLocaleDateString("id-ID")}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">Belum ada riwayat aktivitas sistem.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
