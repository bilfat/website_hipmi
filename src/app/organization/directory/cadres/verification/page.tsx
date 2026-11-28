"use client";

import { useState } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useMockStore, mutateStore, addAuditEvent, addActivityHistory } from "@/lib/mock/store";
import { resolveUserPermissions } from "@/lib/auth/permission-resolver";
import {
  UserCheck,
  ChevronLeft,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Plus,
  Database,
  Sparkles,
} from "lucide-react";

/**
 * DIR-03 Cadre Verification Desk (Decision #7):
 * - Mahasiswa does NOT upload DPO proof in Personal Area.
 * - PSDM / Admin inputs official cadre NIMs into `cadre_registry`.
 * - Registered accounts whose NIM matches `cadre_registry` are auto-flagged `pending_verification`
 *   so PSDM/Admin clicks "Jadikan Akun Kader" -> status `verified`, e-KTA issued, Keanggotaan unlocked.
 */
export default function CadreVerificationDeskPage() {
  const { store, currentUser } = useMockStore();
  const permissions = resolveUserPermissions(currentUser, store);
  const canVerify = permissions.canVerifyCadres;

  const registry = store.cadre_registry || [];
  const registryNimSet = new Set(registry.map((r) => r.nim.trim().toLowerCase()));

  // Candidates: explicitly pending/candidate OR registered mahasiswa whose NIM matches official cadre_registry
  const candidates = store.users.filter((u) => {
    if (u.cadre_status === "verified") return false;
    const nimMatched = !!u.nim && registryNimSet.has(u.nim.trim().toLowerCase());
    return (
      u.cadre_status === "pending_verification" ||
      u.cadre_status === "candidate" ||
      nimMatched
    );
  });

  const [newNim, setNewNim] = useState("");
  const [newName, setNewName] = useState("");
  const [newCohort, setNewCohort] = useState("DPO 2026");
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const handleAddRegistryNim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canVerify || !newNim.trim() || !newName.trim()) return;

    const cleanNim = newNim.trim();
    const cleanName = newName.trim();
    let matchedUserName: string | null = null;

    mutateStore((draft) => {
      if (!draft.cadre_registry) draft.cadre_registry = [];
      const exists = draft.cadre_registry.some(
        (r) => r.nim.trim().toLowerCase() === cleanNim.toLowerCase()
      );
      if (!exists) {
        draft.cadre_registry.unshift({
          id: `creg-${Date.now()}`,
          nim: cleanNim,
          name: cleanName,
          cohort_label: newCohort.trim() || "DPO 2026",
          imported_by: currentUser.id,
          imported_at: new Date().toISOString(),
        });
      }

      // Auto-flag existing registered mahasiswa account with matching NIM as pending_verification
      const matchedUser = draft.users.find(
        (u) =>
          u.nim &&
          u.nim.trim().toLowerCase() === cleanNim.toLowerCase() &&
          u.cadre_status === "not_verified"
      );
      if (matchedUser) {
        matchedUser.cadre_status = "pending_verification";
        matchedUserName = matchedUser.name;
      }

      addActivityHistory(
        currentUser.name,
        "menginput NIM kader resmi ke Database Kader",
        `${cleanName} (NIM: ${cleanNim})`,
        "Verifikasi Kader"
      );
    });

    setNewNim("");
    setNewName("");
    setActionNotice(
      matchedUserName
        ? `NIM ${cleanNim} ditambahkan & langsung cocok dengan akun terdaftar "${matchedUserName}" (ditandai Menunggu Konfirmasi).`
        : `NIM resmi ${cleanNim} (${cleanName}) disimpan. Saat mahasiswa mendaftar dengan NIM ini, sistem otomatis menandai untuk konfirmasi.`
    );
  };

  const handleVerifyCadre = (userId: string) => {
    if (!canVerify) return;
    const user = store.users.find((u) => u.id === userId);
    if (!user) return;

    const displayName = user.name || user.full_name || "Kader";
    const matchedReg = registry.find(
      (r) => user.nim && r.nim.trim().toLowerCase() === user.nim.trim().toLowerCase()
    );
    const nimPrefix = user.nim ? user.nim.slice(0, 4) : "2026";
    const newMemberId =
      matchedReg?.member_id ||
      user.member_id ||
      `HIPMI-PT-${nimPrefix}-${Math.floor(1000 + Math.random() * 9000)}`;

    mutateStore((draft) => {
      const target = draft.users.find((u) => u.id === userId);
      if (target) {
        target.cadre_status = "verified";
        target.member_id = newMemberId;
        if (target.base_role === "mahasiswa") {
          target.base_role = "kader";
        }
      }
      draft.notifications.unshift({
        id: `notif-${Date.now()}`,
        user_id: user.id,
        category: "cadre",
        title: `Keanggotaan Kader Terverifikasi: ${displayName}`,
        message: `Selamat! Akun Anda telah dikonfirmasi sebagai Kader Resmi HIPMI PT. Nomor e-KTA: ${newMemberId}. Menu Keanggotaan kini aktif.`,
        source_route: "/personal/keanggotaan",
        read: false,
        created_at: new Date().toISOString(),
      });
      addAuditEvent(
        currentUser.id,
        currentUser.name,
        "CONFIRM_NIM_MATCHED_CADRE",
        "User",
        user.id,
        user.cadre_status,
        `verified (${newMemberId})`
      );
    });

    setActionNotice(`${displayName} resmi dikonfirmasi sebagai Kader Terverifikasi! Nomor e-KTA: ${newMemberId}.`);
  };

  const handleRejectCadre = (userId: string) => {
    if (!canVerify) return;
    const user = store.users.find((u) => u.id === userId);
    if (!user) return;
    const displayName = user.name || user.full_name || "Kandidat";

    mutateStore((draft) => {
      const target = draft.users.find((u) => u.id === userId);
      if (target) target.cadre_status = "rejected";
      addAuditEvent(
        currentUser.id,
        currentUser.name,
        "REJECT_CADRE_VERIFICATION",
        "User",
        user.id,
        user.cadre_status,
        "rejected"
      );
    });

    setActionNotice(`Konfirmasi kader untuk ${displayName} ditolak.`);
  };

  return (
    <OrganizationShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href="/organization/directory/cadres"
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Database Kader
              </Link>
              <span className="text-xs text-wine-300">/</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-brand-burgundy/10 text-brand-burgundy border border-brand-burgundy/20">
                DIR-03
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950">
              Verifikasi &amp; Pencocokan NIM Kader (PSDM / Admin)
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              PSDM/Admin menginput data NIM resmi lulusan DPO; sistem otomatis menandai akun mahasiswa yang cocok agar dikonfirmasi menjadi Kader Resmi + e-KTA.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-surface-base border border-wine-100 flex items-center gap-2 text-xs">
            <ShieldCheck className="w-4 h-4 text-brand-burgundy" />
            <span className="text-wine-700 font-medium">Pencocokan NIM Otomatis</span>
          </div>
        </div>

        {actionNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionNotice}</span>
            </div>
            <button type="button" onClick={() => setActionNotice(null)} className="underline text-[11px]">
              Tutup
            </button>
          </div>
        )}

        {/* Input / Impor NIM Kader Resmi (cadre_registry) */}
        {canVerify && (
          <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-wine-950 flex items-center gap-2">
                <Database className="w-4 h-4 text-brand-burgundy" />
                Input NIM Lulusan DPO Resmi ({registry.length} NIM tercatat)
              </h3>
              <span className="text-xs text-wine-500">Auto-match saat registrasi mahasiswa</span>
            </div>

            <form onSubmit={handleAddRegistryNim} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input
                type="text"
                required
                value={newNim}
                onChange={(e) => setNewNim(e.target.value)}
                placeholder="NIM Resmi (mis. 1301220123)"
                className="px-3.5 py-2.5 rounded-xl border border-wine-200 font-mono text-wine-950"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama Lengkap Kader"
                className="px-3.5 py-2.5 rounded-xl border border-wine-200 text-wine-950"
              />
              <input
                type="text"
                value={newCohort}
                onChange={(e) => setNewCohort(e.target.value)}
                placeholder="Angkatan DPO (mis. DPO 2026)"
                className="px-3.5 py-2.5 rounded-xl border border-wine-200 text-wine-950"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan NIM Resmi</span>
              </button>
            </form>
          </div>
        )}

        {/* Candidates Queue */}
        <div className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-wine-950 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              Akun Menunggu Konfirmasi Kader ({candidates.length})
            </h3>
            <span className="text-xs text-wine-500">Konfirmasi membuka e-KTA &amp; menu Keanggotaan</span>
          </div>

          {candidates.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-surface-base border border-wine-100 text-wine-500 text-xs">
              Tidak ada akun mahasiswa menunggu konfirmasi kader saat ini.
            </div>
          ) : (
            <div className="space-y-3">
              {candidates.map((c) => {
                const displayName = c.name || c.full_name || "Mahasiswa";
                const isNimMatched = !!c.nim && registryNimSet.has(c.nim.trim().toLowerCase());
                return (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl border border-wine-100 bg-surface-base flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                          {c.cadre_status}
                        </span>
                        {isNimMatched && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> NIM Cocok Database Kader
                          </span>
                        )}
                        <span className="text-xs font-mono font-semibold text-brand-burgundy">
                          NIM: {c.nim || "-"}
                        </span>
                      </div>

                      <h4 className="font-bold text-wine-900 font-display text-sm">
                        {displayName}
                      </h4>
                      <p className="text-xs text-wine-600">
                        {c.study_program || "Telkom University"} • {c.email} • {c.phone}
                      </p>
                    </div>

                    {canVerify && (
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <button
                          type="button"
                          onClick={() => handleRejectCadre(c.id)}
                          className="px-3 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Tolak
                        </button>

                        <button
                          type="button"
                          onClick={() => handleVerifyCadre(c.id)}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Jadikan Akun Kader
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </OrganizationShell>
  );
}
