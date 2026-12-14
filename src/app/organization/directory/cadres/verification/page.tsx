"use client";

import { useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import type { BootstrapUser } from "@/types/bootstrap";
import type { CadreRegistryEntry } from "@/types/domain";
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
  const { store, currentUser, uiPermissions: permissions, patchPayload, refreshMeOnly } = useAppData();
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
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const handleAddRegistryNim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canVerify || !currentUser || !newNim.trim()) return;

    const cleanNim = newNim.trim();
    setIsBusy(true);
    try {
      const res = await apiFetch<{
        saved: boolean;
        autoVerifiedCount?: number;
        validation?: { issues?: Array<{ message: string }> };
      }>("/api/v1/cadres/registry", {
        method: "POST",
        body: {
          nims: [cleanNim],
          strictDuplicateCheck: true,
        },
      });
      if (!res.saved) {
        setActionNotice(
          res.validation?.issues?.[0]?.message ||
            `NIM ${cleanNim} duplikat atau tidak valid.`
        );
        return;
      }
      const regRes = await apiFetch<{ entries?: CadreRegistryEntry[] }>("/api/v1/cadres/registry");
      if (Array.isArray(regRes.entries)) {
        patchPayload((prev) => ({
          ...prev,
          cadreRegistry: regRes.entries!,
        }));
      }
      if (res.autoVerifiedCount && res.autoVerifiedCount > 0) {
        await refreshMeOnly();
      }
      setNewNim("");
      setActionNotice(
        res.autoVerifiedCount && res.autoVerifiedCount > 0
          ? `NIM resmi ${cleanNim} disimpan & akun mahasiswa yang cocok langsung otomatis menjadi Kader Terverifikasi + e-KTA!`
          : `NIM resmi ${cleanNim} disimpan ke Database Kader. Akun mahasiswa dengan NIM cocok akan otomatis terverifikasi saat mendaftar & konfirmasi email.`
      );
    } catch (err) {
      setActionNotice(err instanceof ClientApiError ? err.message : "Gagal menyimpan NIM resmi.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyCadre = async (userId: string) => {
    if (!canVerify) return;
    setIsBusy(true);
    try {
      const res = await apiFetch<{
        cadre?: BootstrapUser;
        member_id?: string;
        matched_registry_id?: string | null;
      }>(`/api/v1/cadres/${encodeURIComponent(userId)}/verify`, {
        method: "POST",
        skipGlobalMutationEvent: true,
      });
      patchPayload((prev) => ({
        ...prev,
        users: res.cadre
          ? upsertEntityInSlice(prev.users, res.cadre)
          : prev.users,
        cadreRegistry: res.matched_registry_id
          ? prev.cadreRegistry.map((reg) =>
              reg.id === res.matched_registry_id
                ? { ...reg, matched_profile_id: userId }
                : reg,
            )
          : prev.cadreRegistry,
      }));
      if (userId === currentUser?.id) {
        await refreshMeOnly();
      }
      setActionNotice(
        `Akun resmi dikonfirmasi sebagai Kader Terverifikasi!${res.member_id ? ` Nomor e-KTA: ${res.member_id}.` : ""}`
      );
    } catch (err) {
      setActionNotice(err instanceof ClientApiError ? err.message : "Gagal memverifikasi kader.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleRejectCadre = async (userId: string) => {
    if (!canVerify) return;
    setIsBusy(true);
    try {
      const res = await apiFetch<{ cadre?: BootstrapUser }>(
        `/api/v1/cadres/${encodeURIComponent(userId)}/reject`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
        },
      );
      patchPayload((prev) => ({
        ...prev,
        users: res.cadre
          ? upsertEntityInSlice(prev.users, res.cadre)
          : prev.users.map((item) =>
              item.id === userId ? { ...item, cadre_status: "rejected" } : item,
            ),
      }));
      setActionNotice("Konfirmasi kader ditolak. NIM akun mahasiswa tetap tersimpan untuk menjaga riwayat tiket.");
    } catch (err) {
      setActionNotice(err instanceof ClientApiError ? err.message : "Gagal menolak verifikasi kader.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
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

            <form onSubmit={(e) => void handleAddRegistryNim(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                required
                value={newNim}
                onChange={(e) => setNewNim(e.target.value)}
                placeholder="NIM Resmi (mis. 1301220123)"
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-wine-200 font-mono text-wine-950"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2.5 rounded-xl bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan NIM &amp; Auto-Verif</span>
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
                          disabled={isBusy}
                          onClick={() => void handleRejectCadre(c.id)}
                          className="px-3 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Tolak
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleVerifyCadre(c.id)}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs disabled:opacity-50"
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
  );
}
