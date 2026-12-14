"use client";

import React, { useState, useMemo } from "react";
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

interface CabinetRosterItem {
  id: string;
  name: string;
  role: string;
  department: string;
  departmentKey: "all" | "top_management" | "b-01" | "b-02" | "b-03" | "b-04";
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

const DEPARTMENT_TABS = [
  { key: "all", label: "Semua Fungsionaris" },
  { key: "top_management", label: "Top Management" },
  { key: "b-01", label: "Bidang 1: OKK" },
  { key: "b-02", label: "Bidang 2: Ekraf" },
  { key: "b-03", label: "Bidang 3: Eksternal" },
  { key: "b-04", label: "Bidang 4: Medkominfo" },
];

export const CabinetMembersDirectory: React.FC = () => {
  const { data, store } = useAppData();
  const [selectedDept, setSelectedDept] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedMember, setSelectedMember] = useState<CabinetRosterItem | null>(null);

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
        realPhoto: p.photo_url || linkedUser?.avatar_url || undefined,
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
      const departmentKey: CabinetRosterItem["departmentKey"] =
        codeLower === "b-01" || codeLower === "b-02" || codeLower === "b-03" || codeLower === "b-04"
          ? codeLower
          : "top_management";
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
        "avatar_url" in a ? a.avatar_url : linkedUser?.avatar_url || "";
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
    <section className="relative w-full py-12 sm:py-16 select-none">
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12 space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-surface-ivory border border-gold-300 text-brand-burgundy text-xs font-semibold uppercase tracking-wider shadow-sm">
          <Users className="w-3.5 h-3.5 text-gold-600" />
          <span>Direktori Lengkap Kepengurusan</span>
        </div>
        <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-extrabold text-wine-950 tracking-tight">
          Jajaran Pengurus &amp; Anggota Kabinet
        </h2>
        <p className="font-ui text-xs sm:text-sm text-neutral-dark max-w-xl mx-auto leading-relaxed">
          Kader-kader terpilih yang mendedikasikan komitmen, gagasan, dan energinya dalam mengemban amanah Kabinet ARTHAKARSA.
        </p>
      </div>

      {/* Control Bar: Tabs & Search */}
      <div className="space-y-4 max-w-6xl mx-auto mb-6 sm:mb-8">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-gold-400/40 shadow-sm">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama, jabatan, atau fakultas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-9 py-2.5 text-xs rounded-xl sm:rounded-full bg-surface-ivory border border-gold-300/60 focus:outline-none focus:border-brand-burgundy text-wine-950 placeholder:text-neutral-light"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Hapus pencarian"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-dark hover:text-brand-burgundy"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="text-[11px] sm:text-xs font-mono text-neutral-dark font-medium self-end sm:self-center">
            Menampilkan <span className="font-bold text-brand-burgundy">{filteredMembers.length}</span> dari {rosterMembers.length} Fungsionaris
          </div>
        </div>

        {/* Department Filter Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {DEPARTMENT_TABS.map((tab) => {
            const isActive = selectedDept === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedDept(tab.key)}
                className={`px-3.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-brand-burgundy text-white shadow-md"
                    : "bg-white text-wine-950 hover:bg-gold-50 border border-gold-300/70"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Roster Portrait Cards Grid */}
      {filteredMembers.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 max-w-6xl mx-auto">
          {filteredMembers.map((member) => (
            <motion.button
              key={member.id}
              type="button"
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-white border border-gold-400/40 hover:border-gold-400 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between text-center group cursor-pointer w-full"
              onClick={() => setSelectedMember(member)}
            >
              <div className="space-y-3 w-full">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9px] sm:text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-md bg-gold-100 text-brand-burgundy border border-gold-300 truncate">
                    {member.tier}
                  </span>
                  {member.isVerified && (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-700 bg-emerald-50 p-1 sm:px-2 sm:py-0.5 rounded-full border border-emerald-200 shrink-0"
                      title="Kader Terverifikasi"
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span className="hidden sm:inline">Terverifikasi</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col items-center space-y-2.5 pt-1">
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-surface-warm-white via-surface-ivory to-surface-blush border-2 border-gold-400/50 flex items-center justify-center shrink-0 shadow-sm overflow-hidden text-brand-burgundy font-serif font-bold text-lg sm:text-xl group-hover:scale-105 transition-transform">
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
                    <h4 className="font-serif font-bold text-xs sm:text-sm text-wine-950 group-hover:text-brand-burgundy transition-colors line-clamp-2 leading-snug">
                      {member.name}
                    </h4>
                    <p className="text-[11px] sm:text-xs font-semibold text-brand-burgundy line-clamp-1">
                      {member.role}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 pt-2.5 border-t border-wine-950/10 text-[10px] sm:text-[11px] font-ui text-neutral-dark">
                  <p className="truncate font-medium text-wine-950">
                    {member.department}
                  </p>
                  <div className="flex items-center justify-center gap-1 text-neutral-muted">
                    <GraduationCap className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gold-600 shrink-0" />
                    <span className="truncate">{member.program}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-wine-950/10 w-full">
                <span className="w-full py-1.5 px-2 rounded-xl bg-surface-ivory group-hover:bg-gold-100/80 text-brand-burgundy text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors">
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
        <div className="text-center py-16 max-w-md mx-auto space-y-3 bg-white p-8 rounded-3xl border border-gold-300">
          <p className="font-serif text-lg font-bold text-wine-950">
            {rosterMembers.length === 0
              ? "Belum ada fungsionaris terdaftar"
              : "Tidak ada fungsionaris ditemukan"}
          </p>
          <p className="text-xs text-neutral-dark">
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
              className="px-4 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold shadow"
            >
              Reset Pencarian
            </button>
          )}
        </div>
      )}

      {/* Member Detail Dialog */}
      <AnimatePresence>
        {selectedMember && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-wine-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              className="bg-white rounded-3xl max-w-md w-full border-2 border-gold-400 shadow-2xl overflow-hidden relative"
            >
              <div className="p-6 bg-gradient-to-r from-brand-darkWine to-brand-burgundy text-white flex items-start justify-between">
                <div className="space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded bg-gold-500/20 text-gold-200 border border-gold-400/40 text-[10px] font-mono font-bold uppercase tracking-wider">
                    {selectedMember.tier} • KABINET ARTHAKARSA
                  </span>
                  <h3 className="font-serif text-xl sm:text-2xl font-bold">
                    {selectedMember.name}
                  </h3>
                  <p className="text-xs text-gold-200/90 font-ui font-medium">
                    {selectedMember.role}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMember(null)}
                  className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="p-4 rounded-2xl bg-surface-ivory border border-gold-300/60 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-dark font-medium">Unit Kerja:</span>
                    <span className="font-bold text-wine-950">{selectedMember.department}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-dark font-medium">Program Studi:</span>
                    <span className="font-bold text-wine-950">{selectedMember.program}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-dark font-medium">Fakultas:</span>
                    <span className="font-bold text-wine-950">{selectedMember.faculty}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-brand-burgundy font-bold">
                    Fokus Tugas &amp; Portofolio
                  </span>
                  <p className="text-xs text-wine-950 bg-white p-3 rounded-xl border border-gold-300/40 leading-relaxed">
                    {selectedMember.bio}
                  </p>
                </div>

                <div className="pt-2 border-t border-wine-950/10 flex items-center justify-between">
                  {selectedMember.email && selectedMember.email !== "-" ? (
                    <a
                      href={`mailto:${selectedMember.email}`}
                      className="inline-flex items-center gap-1.5 text-xs text-brand-burgundy font-semibold hover:underline"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{selectedMember.email}</span>
                    </a>
                  ) : (
                    <span className="text-xs text-neutral-dark">Fungsionaris Aktif</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedMember(null)}
                    className="px-4 py-1.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold shadow"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
};
