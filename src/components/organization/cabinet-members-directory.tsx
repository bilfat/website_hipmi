"use client";

import React, { useEffect, useState, useMemo } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  Search,
  CheckCircle2,
  GraduationCap,
  Mail,
  X,
} from "lucide-react";
import { useAppData } from "@/lib/client/app-data";
import { UserAvatar } from "@/components/ui/user-avatar";
import { ModalPortal } from "@/components/ui/modal-portal";

interface CabinetRosterItem {
  id: string;
  name: string;
  role: string;
  department: string;
  departmentKey: string;
  faculty: string;
  program: string;
  nim: string;
  email: string;
  avatarUrl?: string;
  realPhoto?: string;
  isFullBodyPhoto?: boolean;
  isVerified: boolean;
  tier: "Top Management" | "Kabid" | "Kakom" | "Staff";
  bio: string;
}

const FALLBACK_FIELD_TABS = [
  { key: "b-01", label: "Bidang 1: OKK" },
  { key: "b-02", label: "Bidang 2: Medkominfo" },
  { key: "b-03", label: "Bidang 3: Eksternal" },
  { key: "b-04", label: "Bidang 4: Ekraf" },
];

function getFieldTabLabel(code: string, name: string): string {
  const numMatch = code.match(/0?(\d+)/);
  const num = numMatch ? numMatch[1] : code;
  const cleaned = name.replace(/^bidang\s+\d+:?\s*/i, "").trim();
  const short = cleaned
    .replace(/organisasi,?\s*kaderisasi,?\s*(dan\s*)?keanggotaan/i, "OKK")
    .replace(/media\s+komunikasi\s*(&|dan)\s*informasi/i, "Medkominfo")
    .replace(/ekonomi\s+kreatif/i, "Ekraf");
  return short ? `Bidang ${num}: ${short}` : code;
}

export const CabinetMembersDirectory: React.FC = () => {
  const { data, store } = useAppData();
  const [selectedDept, setSelectedDept] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedMember, setSelectedMember] = useState<CabinetRosterItem | null>(null);

  useEffect(() => {
    if (!selectedMember) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedMember(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedMember]);

  const departmentTabs = useMemo(() => {
    const activeCabId = data.activeCabinetId;
    const activeFields = store.fields
      .filter((f) => !activeCabId || f.cabinet_id === activeCabId)
      .sort((a, b) => a.code.localeCompare(b.code));
    const fieldTabs =
      activeFields.length > 0
        ? activeFields.map((f) => ({
            key: f.code.toLowerCase(),
            label: getFieldTabLabel(f.code, f.name),
          }))
        : FALLBACK_FIELD_TABS;
    return [
      { key: "all", label: "Semua Fungsionaris" },
      { key: "top_management", label: "Top Management" },
      ...fieldTabs,
    ];
  }, [data.activeCabinetId, store.fields]);

  const rosterMembers = useMemo<CabinetRosterItem[]>(() => {
    const activeCabId = data.activeCabinetId;
    const items: CabinetRosterItem[] = [];
    const seenLeaderRoles = new Set<string>();

    const activeLeaders = data.leadershipProfiles
      .filter((p) => !activeCabId || p.cabinet_id === activeCabId)
      .sort((a, b) => (a.leader_role === "ketum" ? -1 : b.leader_role === "ketum" ? 1 : 0));

    const activeAssignments = data.cabinetAssignments.filter(
      (a) => a.status === "active" && (!activeCabId || a.cabinet_id === activeCabId)
    );

    for (const p of activeLeaders) {
      seenLeaderRoles.add(p.leader_role);
      const roleTitle =
        p.leader_role === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum";
      const cleanSubRole =
        p.sub_role && !/presidium/i.test(p.sub_role)
          ? p.sub_role
          : "Top Management Kabinet";
      const linkedAsg = activeAssignments.find((a) => a.base_role === p.leader_role);
      const linkedUser =
        linkedAsg && "user_id" in linkedAsg
          ? store.users.find((u) => u.id === linkedAsg.user_id)
          : undefined;
      const leaderAsgAvatar =
        linkedAsg && "avatar_url" in linkedAsg && linkedAsg.avatar_url
          ? linkedAsg.avatar_url
          : undefined;
      items.push({
        id: `leader-${p.id}`,
        name: p.display_name,
        role:
          p.role_title && !/presidium/i.test(p.role_title)
            ? p.role_title
            : roleTitle,
        department: cleanSubRole,
        departmentKey: "top_management",
        faculty: p.faculty_name || "Universitas Telkom",
        program: p.study_program_name || "-",
        nim: linkedUser?.nim || "-",
        email: p.official_email || linkedUser?.email || "-",
        realPhoto: p.photo_url || linkedUser?.avatar_url || leaderAsgAvatar || undefined,
        isFullBodyPhoto: p.is_full_body_photo,
        isVerified: true,
        tier: "Top Management",
        bio: p.quote || roleTitle,
      });
    }

    for (const a of activeAssignments) {
      if ((a.base_role === "ketum" || a.base_role === "waketum") && seenLeaderRoles.has(a.base_role)) {
        continue;
      }
      const field = store.fields.find((f) => f.id === a.field_id);
      const comp = store.compartments.find((c) => c.id === a.compartment_id);
      const codeLower = field?.code?.toLowerCase() ?? "";
      const departmentKey: string = codeLower || "top_management";
      const tier: CabinetRosterItem["tier"] =
        a.base_role === "kabid"
          ? "Kabid"
          : a.base_role === "kakom"
          ? "Kakom"
          : a.base_role === "staff"
          ? "Staff"
          : "Top Management";

      const linkedUser = "user_id" in a ? store.users.find((u) => u.id === a.user_id) : undefined;
      const displayName =
        "display_name" in a ? a.display_name : linkedUser?.name || "Fungsionaris HIPMI";
      const avatar =
        ("avatar_url" in a && a.avatar_url ? a.avatar_url : "") ||
        linkedUser?.avatar_url ||
        "";
      const facultyName =
        "faculty_name" in a
          ? a.faculty_name
          : store.faculties.find((f) => f.id === linkedUser?.faculty_id)?.name || "Universitas Telkom";
      const studyProgram =
        "study_program_name" in a ? a.study_program_name : linkedUser?.study_program || "-";

      items.push({
        id: a.id,
        name: displayName,
        role: a.position_title,
        department: comp?.name || field?.name || "Top Management Kabinet",
        departmentKey,
        faculty: facultyName || "Universitas Telkom",
        program: studyProgram || "-",
        nim: linkedUser?.nim || "-",
        email: linkedUser?.email || "-",
        avatarUrl: avatar || undefined,
        realPhoto: avatar || undefined,
        isVerified: true,
        tier,
        bio: a.position_title,
      });
    }

    const hierarchyRank = (item: CabinetRosterItem): number => {
      const roleLower = item.role.toLowerCase();
      if (item.tier === "Top Management") {
        if (roleLower === "ketua umum") return 0;
        if (roleLower === "wakil ketua umum") return 1;
        if (roleLower.includes("jenderal") || roleLower === "sekjen") return 2;
        if (roleLower.includes("bendahara")) return /\bwakil\b/i.test(roleLower) ? 4 : 3;
        if (roleLower.includes("sekretaris")) return /\bwakil\b/i.test(roleLower) ? 6 : 5;
        return 7;
      }
      if (item.tier === "Kabid") return 8;
      if (item.tier === "Kakom") return 9;
      return 10;
    };

    return items.sort((a, b) => hierarchyRank(a) - hierarchyRank(b));
  }, [data.activeCabinetId, data.leadershipProfiles, data.cabinetAssignments, store.fields, store.compartments, store.users, store.faculties]);

  const filteredMembers = useMemo(() => {
    return rosterMembers.filter((m) => {
      const matchDept = selectedDept === "all" || m.departmentKey === selectedDept;
      const query = searchQuery.toLowerCase().trim();
      const matchSearch =
        !query ||
        m.name.toLowerCase().includes(query) ||
        m.role.toLowerCase().includes(query) ||
        m.department.toLowerCase().includes(query) ||
        m.faculty.toLowerCase().includes(query) ||
        m.nim.toLowerCase().includes(query);

      return matchDept && matchSearch;
    });
  }, [rosterMembers, selectedDept, searchQuery]);

  return (
    <section className="relative w-full py-10 sm:py-14">
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10 space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-surface-ivory border border-gold-300 text-brand-burgundy text-xs font-ui font-semibold uppercase tracking-wider shadow-sm">
          <Users className="w-3.5 h-3.5 text-gold-700" />
          <span>Direktori Lengkap Kepengurusan</span>
        </div>
        <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-wine-950 tracking-tight">
          Jajaran Pengurus &amp; Anggota Kabinet
        </h2>
        <p className="font-ui text-xs sm:text-sm text-neutral-dark max-w-xl mx-auto leading-relaxed">
          Kader-kader terpilih yang mendedikasikan komitmen, gagasan, dan energinya dalam mengemban amanah Kabinet ARTHAKARSA.
        </p>
      </div>

      {/* Control Bar: Tabs & Search */}
      <div className="space-y-4 max-w-6xl mx-auto mb-6 sm:mb-8">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-surface-white p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border border-neutral-border shadow-card">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-neutral-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama, jabatan, atau fakultas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-12 py-2.5 text-xs font-ui rounded-xl sm:rounded-full bg-surface-ivory border border-neutral-border focus:outline-none focus:border-brand-burgundy text-wine-950 placeholder:text-neutral-muted"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Hapus pencarian"
                className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-neutral-dark hover:text-brand-burgundy"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="text-[11px] sm:text-xs font-ui tabular-nums text-neutral-dark font-medium self-end sm:self-center">
            Menampilkan <span className="font-bold text-brand-burgundy">{filteredMembers.length}</span> dari {rosterMembers.length} Fungsionaris
          </div>
        </div>

        {/* Department Filter Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {departmentTabs.map((tab) => {
            const isActive = selectedDept === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedDept(tab.key)}
                className={`min-h-[44px] sm:min-h-0 px-3.5 sm:px-4 py-2 rounded-full text-xs font-ui font-semibold transition-all ${
                  isActive
                    ? "bg-brand-burgundy text-white shadow-sm"
                    : "bg-surface-white text-wine-950 hover:bg-gold-50 border border-neutral-border"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Roster Portrait Cards Grid (1 | 1 on mobile) */}
      {filteredMembers.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5 max-w-6xl mx-auto">
          {filteredMembers.map((member) => (
            <motion.button
              key={member.id}
              type="button"
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="p-2.5 sm:p-5 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border hover:border-brand-antique-gold/60 shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col justify-between text-center group cursor-pointer w-full min-w-0"
              onClick={() => setSelectedMember(member)}
            >
              <div className="space-y-2 sm:space-y-3 w-full min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-ui font-bold uppercase px-1.5 sm:px-2 py-0.5 rounded-md bg-gold-100 text-brand-burgundy border border-gold-300 truncate min-w-0">
                    {member.tier}
                  </span>
                  {member.isVerified && (
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-ui text-status-success bg-status-success-surface p-0.5 sm:px-2 sm:py-0.5 rounded-full border border-status-success/25 shrink-0"
                      title="Kader Terverifikasi"
                    >
                      <CheckCircle2 className="w-3 h-3 text-status-success" />
                      <span className="hidden sm:inline">Terverifikasi</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col items-center space-y-1.5 sm:space-y-2.5 pt-0.5 sm:pt-1">
                  <div className="relative w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl bg-gradient-to-br from-surface-warm-white via-surface-ivory to-surface-blush border border-neutral-border flex items-center justify-center shrink-0 shadow-sm overflow-hidden text-brand-burgundy font-display font-bold text-base sm:text-xl group-hover:scale-105 transition-transform">
                    {member.realPhoto ? (
                      <Image
                        src={member.realPhoto}
                        alt={member.name}
                        fill
                        unoptimized
                        sizes="80px"
                        className={
                          member.isFullBodyPhoto
                            ? "object-cover object-top scale-[1.12] origin-top"
                            : "object-cover object-center"
                        }
                      />
                    ) : (
                      <span>
                        {member.name
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")}
                      </span>
                    )}
                  </div>

                  <div className="w-full min-w-0 space-y-0.5">
                    <h3 className="font-display font-bold text-xs sm:text-sm text-wine-950 group-hover:text-brand-burgundy transition-colors line-clamp-2 leading-snug">
                      {member.name}
                    </h3>
                    <p className="text-[11px] sm:text-xs font-ui font-semibold text-brand-burgundy line-clamp-1">
                      {member.role}
                    </p>
                  </div>
                </div>

                <div className="space-y-0.5 sm:space-y-1 pt-2 sm:pt-2.5 border-t border-neutral-border text-[11px] font-ui text-neutral-dark">
                  <p className="truncate font-medium text-wine-950">
                    {member.department}
                  </p>
                  <div className="flex items-center justify-center gap-1 text-neutral-muted">
                    <GraduationCap className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gold-700 shrink-0" />
                    <span className="truncate">{member.program}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 sm:pt-3 mt-2 sm:mt-3 border-t border-neutral-border w-full">
                <span className="w-full min-h-[38px] py-1.5 px-2 rounded-lg sm:rounded-xl bg-surface-ivory group-hover:bg-gold-100/80 text-brand-burgundy text-[11px] font-ui font-semibold inline-flex items-center justify-center gap-1 transition-colors">
                  <span>Lihat Rincian</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </motion.button>
          ))}
        </div>
      )}

      {/* Empty State */}
      {filteredMembers.length === 0 && (
        <div className="text-center py-12 sm:py-16 max-w-md mx-auto space-y-3 bg-surface-white p-6 sm:p-8 rounded-xl sm:rounded-2xl border border-neutral-border">
          <p className="font-display text-lg font-bold text-wine-950">
            {rosterMembers.length === 0
              ? "Belum ada fungsionaris terdaftar"
              : "Tidak ada fungsionaris ditemukan"}
          </p>
          <p className="font-ui text-xs text-neutral-dark">
            {rosterMembers.length === 0
              ? "Penempatan pengurus kabinet yang aktif akan tampil otomatis di direktori ini."
              : `Tidak ada hasil yang sesuai dengan kata kunci "${searchQuery}".`}
          </p>
          {rosterMembers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedDept("all");
              }}
              className="min-h-[44px] px-4 py-2 rounded-full bg-brand-burgundy text-white text-xs font-ui font-semibold shadow-sm"
            >
              Reset Pencarian
            </button>
          )}
        </div>
      )}

      {/* Member Detail Dialog */}
      <ModalPortal isOpen={Boolean(selectedMember)} onClose={() => setSelectedMember(null)}>
      <AnimatePresence>
        {selectedMember && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-wine-950/60"
            onClick={() => setSelectedMember(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="member-modal-title"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              className="bg-surface-white rounded-2xl max-w-md w-full max-h-[90dvh] flex flex-col border border-brand-antique-gold/60 shadow-modal overflow-hidden relative"
            >
              <div className="p-4 sm:p-6 bg-gradient-to-r from-brand-dark-wine to-brand-burgundy text-white flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  {(selectedMember.realPhoto || selectedMember.avatarUrl) &&
                  selectedMember.isFullBodyPhoto ? (
                    <img
                      src={selectedMember.realPhoto || selectedMember.avatarUrl}
                      alt={`Foto profil ${selectedMember.name}`}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover object-top shrink-0 border-2 border-brand-antique-gold/75 bg-surface-white shadow-md"
                    />
                  ) : (
                    <UserAvatar
                      src={selectedMember.realPhoto || selectedMember.avatarUrl}
                      name={selectedMember.name}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-brand-antique-gold/75 object-top"
                      textClassName="text-lg sm:text-xl font-display"
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                    <span className="inline-block px-2.5 py-0.5 rounded bg-gold-500/20 text-gold-200 border border-brand-antique-gold/40 text-[11px] font-ui font-bold uppercase tracking-wider">
                      {selectedMember.tier} • KABINET ARTHAKARSA
                    </span>
                    <h3 id="member-modal-title" className="font-display text-lg sm:text-2xl font-bold leading-tight">
                      {selectedMember.name}
                    </h3>
                    <p className="text-xs text-gold-200/90 font-ui font-medium">
                      {selectedMember.role}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMember(null)}
                  aria-label="Tutup"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4 font-ui overflow-y-auto flex-1 min-h-0">
                <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-neutral-dark font-medium">Unit Kerja:</span>
                    <span className="font-bold text-wine-950 text-right">{selectedMember.department}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-neutral-dark font-medium">Program Studi:</span>
                    <span className="font-bold text-wine-950 text-right">{selectedMember.program}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-neutral-dark font-medium">Fakultas:</span>
                    <span className="font-bold text-wine-950 text-right">{selectedMember.faculty}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold">
                    Fokus Tugas &amp; Portofolio
                  </span>
                  <p className="text-xs text-wine-950 bg-surface-white p-3 rounded-xl border border-neutral-border leading-relaxed">
                    {selectedMember.bio}
                  </p>
                </div>

                <div className="pt-2 border-t border-neutral-border flex flex-wrap items-center justify-between gap-2">
                  {selectedMember.email && selectedMember.email !== "-" ? (
                    <a
                      href={`mailto:${selectedMember.email}`}
                      className="inline-flex items-center gap-1.5 text-xs text-brand-burgundy font-semibold hover:underline break-all"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span>{selectedMember.email}</span>
                    </a>
                  ) : (
                    <span className="text-xs text-neutral-dark">Fungsionaris Aktif</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedMember(null)}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold shadow-sm"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </ModalPortal>
    </section>
  );
};
