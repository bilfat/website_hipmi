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
  Trophy,
  CheckCircle2,
  AlertCircle,
  Save,
} from "lucide-react";

type CadreTab = "identitas" | "keanggotaan" | "jabatan" | "proker" | "agenda" | "prestasi" | "bisnis" | "riwayat";

export default function CadreDetailPage({
  params,
}: {
  params: Promise<{ cadreId: string }>;
}) {
  const { cadreId } = use(params);
  const { store, currentUser, uiPermissions: permissions, patchPayload, refreshMeOnly } = useAppData();
  const canManage = permissions.canManageCadres || permissions.canVerifyCadres;

  const user = store.users.find((u) => u.id === cadreId);

  const [activeTab, setActiveTab] = useState<CadreTab>("identitas");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (
      requested === "identitas" ||
      requested === "keanggotaan" ||
      requested === "jabatan" ||
      requested === "proker" ||
      requested === "agenda" ||
      requested === "prestasi" ||
      requested === "bisnis" ||
      requested === "riwayat"
    ) {
      setActiveTab(requested);
    }
  }, []);
  const [cadreStatus, setCadreStatus] = useState<CadreStatus>(user?.cadre_status || "candidate");
  const [memberId, setMemberId] = useState(user?.member_id || "");
  const [notice, setNotice] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="p-12 text-center rounded-3xl bg-white/95 border border-[#E9E1DC] space-y-4">
        <AlertCircle className="w-10 h-10 text-brand-burgundy mx-auto" />
        <h2 className="font-serif text-xl font-bold text-wine-950">Kader Tidak Ditemukan</h2>
        <Link
          href="/organization/directory/cadres"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
        >
          <ChevronLeft className="w-4 h-4" /> Kembali ke Database Kader
        </Link>
      </div>
    );
  }

  // Pull real relational data across modules for the 7 tabs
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
  const userNimLower = (user.nim || "").trim().toLowerCase();
  const userAchievements = (store.achievements || []).filter(
    (ach) =>
      (ach.linked_cadre_ids ?? []).includes(user.id) ||
      (Boolean(userNimLower) &&
        (ach.cadre_nims ?? []).some((n) => n.trim().toLowerCase() === userNimLower)) ||
      (ach.achievement_cadres ?? []).some(
        (ref) =>
          ref.profile_id === user.id ||
          (Boolean(userNimLower) &&
            (ref.cadre_nim_snapshot ?? "").trim().toLowerCase() === userNimLower),
      ),
  );
  const userActivities = store.activity_history.filter((a) =>
    a.actor_user_id === user.id
  );

  const tabs: { id: CadreTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "identitas", label: "1. Identitas", icon: UserIcon },
    { id: "keanggotaan", label: "2. Keanggotaan", icon: Award },
    { id: "jabatan", label: "3. Jabatan", icon: Briefcase },
    { id: "proker", label: "4. Proker", icon: FolderKanban },
    { id: "agenda", label: "5. Agenda", icon: CalendarCheck },
    { id: "prestasi", label: `6. Prestasi (${userAchievements.length})`, icon: Trophy },
    { id: "bisnis", label: "7. Bisnis", icon: Store },
    { id: "riwayat", label: "8. Riwayat", icon: History },
  ];

  const handleSaveMembership = async () => {
    try {
      const res = await apiFetch<{ cadre?: BootstrapUser }>(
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
      if (res.cadre) {
        patchPayload((prev) => ({
          ...prev,
          users: upsertEntityInSlice(prev.users, res.cadre!),
        }));
      }
      if (user.id === currentUser?.id) {
        await refreshMeOnly();
      }
      setNotice("Status keanggotaan dan nomor e-KTA berhasil diperbarui.");
    } catch (err) {
      setNotice(err instanceof ClientApiError ? err.message : "Gagal memperbarui keanggotaan.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="space-y-1">
        <Link
          href="/organization/directory/cadres"
          className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Database Kader</span>
        </Link>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
          {user.name || user.full_name}
        </h1>
        <p className="text-xs text-neutral-dark">
          NIM: <span className="font-mono font-semibold text-wine-950">{user.nim || "-"}</span> •{" "}
          {user.study_program || "Telkom University"} • {formatRoleLabel(user.base_role)}
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 7 Non-Wrapping Scrollable Tabs */}
      <div className="p-1.5 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full max-w-full">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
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
      <section className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6] text-xs space-y-3.5">
        {activeTab === "identitas" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 border border-[#EDE4DF] rounded-lg overflow-hidden">
            {[
              { label: "Nama Lengkap", value: user.name || user.full_name || "-" },
              { label: "NIM Telkom University", value: user.nim || "-" },
              { label: "Email Resmi", value: user.email || "-" },
              { label: "Program Studi", value: user.study_program || "-" },
              { label: "Angkatan", value: user.batch_year || "-" },
              { label: "Status Akun", value: user.account_status },
            ].map((item) => (
              <div key={item.label} className="p-3 bg-[#FAF6F3]/40 sm:border-b border-[#EDE4DF]">
                <span className="text-[11px] font-mono uppercase text-[#5E524E] block">
                  {item.label}
                </span>
                <strong className="text-xs sm:text-sm text-wine-950 mt-0.5 block break-words">{item.value}</strong>
              </div>
            ))}
          </div>
        )}

        {activeTab === "keanggotaan" && (
          <div className="space-y-4 max-w-xl">
            <div className="space-y-1.5">
              <label className="font-semibold text-wine-950 block">Status Kaderisasi</label>
              <select
                disabled={!canManage}
                value={cadreStatus}
                onChange={(e) => setCadreStatus(e.target.value as CadreStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 disabled:opacity-70"
              >
                <option value="verified">Kader Terverifikasi</option>
                <option value="not_verified">Mahasiswa Biasa</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-wine-950 block">Nomor e-KTA Resmi</label>
              <input
                type="text"
                disabled={!canManage}
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                placeholder="Terbit otomatis saat diset Terverifikasi"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs font-mono text-wine-950 disabled:opacity-70"
              />
            </div>
            {canManage && (
              <button
                type="button"
                onClick={handleSaveMembership}
                className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Keanggotaan</span>
              </button>
            )}
          </div>
        )}

        {activeTab === "jabatan" && (() => {
          const userAssignments = (store.cabinet_assignments || []).filter(
            (a) => a.user_id === user.id
          );
          return (
            <div className="space-y-3">
              <h2 className="font-serif text-base font-bold text-wine-950">
                Riwayat Jabatan Struktural (Tetap Tersimpan Lintas Kabinet)
              </h2>
              {userAssignments.length > 0 ? (
                userAssignments.map((asg) => {
                  const cab = store.cabinets.find((c) => c.id === asg.cabinet_id);
                  return (
                    <div
                      key={asg.id}
                      className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between"
                    >
                      <div>
                        <strong className="font-serif text-sm text-wine-950 block">
                          {asg.position_title || formatRoleLabel(asg.base_role)}
                        </strong>
                        <span className="text-[11px] text-neutral-dark">
                          {cab ? `${cab.name} (${cab.period})` : asg.cabinet_id} •{" "}
                          {asg.status === "active" ? "Aktif" : "Demisioner"}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase ${
                          asg.status === "active"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : "bg-neutral-100 border-neutral-200 text-neutral-600"
                        }`}
                      >
                        {asg.status === "active" ? "Aktif" : "Selesai"}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-neutral-dark">
                  Belum tercatat penugasan jabatan struktural kabinet (Status peran saat ini:{" "}
                  <strong className="text-wine-950">{formatRoleLabel(user.base_role)}</strong>).
                </div>
              )}
            </div>
          );
        })()}

        {activeTab === "proker" && (
          <div className="space-y-3">
            <h2 className="font-serif text-base font-bold text-wine-950">
              Keikutsertaan Program Kerja ({userRoster.length})
            </h2>
            {userRoster.length > 0 ? (
              userRoster.map((r) => {
                const proj = store.projects.find((p) => p.id === r.project_id);
                return (
                  <div
                    key={r.id}
                    className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3"
                  >
                    <div>
                      <strong className="font-serif text-sm text-wine-950 block">
                        {proj?.name || r.project_id}
                      </strong>
                      <span className="text-[11px] text-neutral-dark">
                        Peran: {r.role_title} ({r.access_level})
                      </span>
                    </div>
                    <Link
                      href={`/workspace/projects/${r.project_id}`}
                      className="text-brand-burgundy font-semibold hover:underline"
                    >
                      Buka Proker →
                    </Link>
                  </div>
                );
              })
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                Belum tercatat dalam kepanitiaan program kerja.
              </p>
            )}
          </div>
        )}

        {activeTab === "agenda" && (
          <div className="space-y-3">
            <h2 className="font-serif text-base font-bold text-wine-950">
              Riwayat Kehadiran &amp; Tiket Event ({userTickets.length})
            </h2>
            {userTickets.length > 0 ? (
              userTickets.map((t) => {
                const evt = store.events.find((e) => e.id === t.event_id);
                return (
                  <div
                    key={t.id}
                    className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3"
                  >
                    <div>
                      <strong className="font-serif text-sm text-wine-950 block">
                        {evt?.title || t.event_id}
                      </strong>
                      <span className="text-[11px] font-mono text-neutral-dark">
                        Kode Tiket: {t.ticket_token}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        t.is_checked_in
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {t.is_checked_in ? "Hadir (Check-in)" : "Terdaftar"}
                    </span>
                  </div>
                );
              })
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                Belum ada riwayat kehadiran agenda tercatat.
              </p>
            )}
          </div>
        )}

        {activeTab === "prestasi" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-base font-bold text-wine-950">
                Rekam Jejak Prestasi Kader ({userAchievements.length})
              </h2>
              <Link
                href="/organization/cms/achievements"
                className="text-xs font-semibold text-brand-burgundy hover:underline"
              >
                Kelola Prestasi Kader →
              </Link>
            </div>
            {userAchievements.length > 0 ? (
              userAchievements.map((ach) => (
                <div
                  key={ach.id}
                  className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-brand-burgundy/10 text-brand-burgundy">
                        {ach.level} • {ach.year}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E2D7D0] text-wine-950">
                        {ach.category}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          ach.status === "published"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-neutral-100 text-neutral-700"
                        }`}
                      >
                        {ach.status === "published" ? "Tayang Publik" : "Draf"}
                      </span>
                    </div>
                    <strong className="font-serif text-sm text-wine-950 block">
                      {ach.title}
                    </strong>
                    {ach.description && (
                      <p className="text-[11px] text-neutral-dark line-clamp-2">
                        {ach.description}
                      </p>
                    )}
                    {ach.achievement_cadres && ach.achievement_cadres.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {ach.achievement_cadres.map((ref, idx) => (
                          <span
                            key={`${ach.id}-c-${idx}`}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#E2D7D0] text-wine-950"
                          >
                            {ref.cadre_nim_snapshot ? (
                              <span className="font-mono font-bold text-brand-burgundy mr-1">
                                {ref.cadre_nim_snapshot}
                              </span>
                            ) : null}
                            {ref.cadre_name_snapshot}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                Belum ada catatan prestasi terhubung dengan NIM atau akun kader ini.
              </p>
            )}
          </div>
        )}

        {activeTab === "bisnis" && (
          <div className="space-y-3">
            <h2 className="font-serif text-base font-bold text-wine-950">
              Portofolio Bisnis Kader ({userBusinesses.length})
            </h2>
            {userBusinesses.length > 0 ? (
              userBusinesses.map((b) => (
                <div
                  key={b.id}
                  className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3"
                >
                  <div>
                    <strong className="font-serif text-sm text-wine-950 block">{b.name}</strong>
                    <span className="text-[11px] text-neutral-dark">
                      {b.category} • Publikasi: {b.publication_status}
                    </span>
                  </div>
                  <Link
                    href="/organization/directory/businesses"
                    className="text-brand-burgundy font-semibold hover:underline"
                  >
                    Lihat di Direktori →
                  </Link>
                </div>
              ))
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                Kader ini belum mendaftarkan usaha / bisnis.
              </p>
            )}
          </div>
        )}

        {activeTab === "riwayat" && (
          <div className="space-y-3">
            <h2 className="font-serif text-base font-bold text-wine-950">
              Riwayat Aktivitas Sistem ({userActivities.length})
            </h2>
            {userActivities.length > 0 ? (
              userActivities.map((a) => (
                <div
                  key={a.id}
                  className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3"
                >
                  <span>
                    <strong>{a.actor_name}</strong> {a.action}{" "}
                    <span className="text-brand-burgundy font-semibold">{a.target}</span>
                  </span>
                  <span className="text-[10px] font-mono text-neutral-light shrink-0">
                    {new Date(a.timestamp).toLocaleDateString("id-ID")}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-neutral-dark p-6 rounded-2xl bg-[#FCF8F6] text-center">
                Belum ada riwayat aktivitas terekam.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
