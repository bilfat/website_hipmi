"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { apiFetch } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import { upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import type { CabinetLeadershipProfile } from "@/types/bootstrap";

export type LeadershipRoleKey = "ketum" | "waketum";

export interface LeadershipFormState {
  display_name: string;
  role_title: string;
  sub_role: string;
  tag: string;
  faculty_name: string;
  study_program_name: string;
  photo_key: string;
  photo_preview_url: string;
  is_full_body_photo: boolean;
  quote: string;
  duties: string;
  achievements: string;
  official_email: string;
  instagram_url: string;
}

export interface LeadershipApiProfile {
  leader_role: LeadershipRoleKey;
  display_name?: string;
  name?: string;
  role_title?: string;
  sub_role?: string;
  tag?: string;
  faculty_name?: string;
  faculty?: string;
  study_program_name?: string;
  major?: string;
  photo_key?: string | null;
  photo_url?: string | null;
  photo?: string | null;
  is_full_body_photo?: boolean;
  quote?: string;
  duties?: string[];
  achievements?: string[];
  official_email?: string | null;
  email?: string | null;
  instagram_url?: string | null;
  linkedin_url?: string | null;
  linkedin?: string | null;
}

export const emptyLeadershipForm = (role: LeadershipRoleKey): LeadershipFormState => ({
  display_name: "",
  role_title: role === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum",
  sub_role: "",
  tag: role === "ketum" ? "KETUA UMUM" : "WAKIL KETUA UMUM",
  faculty_name: "",
  study_program_name: "",
  photo_key: "",
  photo_preview_url: "",
  is_full_body_photo: false,
  quote: "",
  duties: "",
  achievements: "",
  official_email: "",
  instagram_url: "",
});

export const toLeadershipForm = (
  role: LeadershipRoleKey,
  profile?: LeadershipApiProfile | null,
): LeadershipFormState => {
  if (!profile) return emptyLeadershipForm(role);
  return {
    display_name: profile.display_name || profile.name || "",
    role_title: profile.role_title || (role === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum"),
    sub_role: profile.sub_role || "",
    tag: profile.tag || "",
    faculty_name: profile.faculty_name || profile.faculty || "",
    study_program_name: profile.study_program_name || profile.major || "",
    photo_key: profile.photo_key || "",
    photo_preview_url: profile.photo_url || profile.photo || "",
    is_full_body_photo: Boolean(profile.is_full_body_photo),
    quote: profile.quote || "",
    duties: (profile.duties || []).join("\n"),
    achievements: (profile.achievements || []).join("\n"),
    official_email: profile.official_email || profile.email || "",
    instagram_url:
      profile.instagram_url || profile.linkedin_url || profile.linkedin || "",
  };
};

export function normalizeInstagramInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("@")) {
    const handle = trimmed.slice(1).replace(/^\/+/, "");
    return handle ? `https://instagram.com/${handle}` : null;
  }
  if (/^(www\.)?instagram\.com\//i.test(trimmed)) {
    return `https://${trimmed.replace(/^\/+/, "")}`;
  }
  const cleanHandle = trimmed.replace(/^\/+/, "");
  return `https://instagram.com/${cleanHandle}`;
}

interface LeadershipProfileEditorProps {
  cabinetId: string;
  isArchived?: boolean;
  allowedRoles?: LeadershipRoleKey[];
  initialRole?: LeadershipRoleKey;
  onSaved?: (role: LeadershipRoleKey, message: string) => Promise<void> | void;
  onError?: (message: string) => void;
  onCancel?: () => void;
}

export function LeadershipProfileEditor({
  cabinetId,
  isArchived = false,
  allowedRoles = ["ketum", "waketum"],
  initialRole,
  onSaved,
  onError,
  onCancel,
}: LeadershipProfileEditorProps) {
  const { store, patchPayload } = useAppData();
  const defaultRole: LeadershipRoleKey =
    initialRole && allowedRoles.includes(initialRole)
      ? initialRole
      : allowedRoles[0] || "ketum";

  const [leadershipRole, setLeadershipRole] = useState<LeadershipRoleKey>(defaultRole);
  const [ketumForm, setKetumForm] = useState<LeadershipFormState>(() =>
    emptyLeadershipForm("ketum"),
  );
  const [waketumForm, setWaketumForm] = useState<LeadershipFormState>(() =>
    emptyLeadershipForm("waketum"),
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (initialRole && allowedRoles.includes(initialRole)) {
      setLeadershipRole(initialRole);
    } else if (!allowedRoles.includes(leadershipRole)) {
      setLeadershipRole(allowedRoles[0] || "ketum");
    }
  }, [initialRole, allowedRoles, leadershipRole]);

  const loadProfiles = useCallback(async () => {
    if (!cabinetId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{
        ketum: LeadershipApiProfile | null;
        waketum: LeadershipApiProfile | null;
      }>(`/api/v1/cabinets/${encodeURIComponent(cabinetId)}/leadership`);
      setKetumForm(toLeadershipForm("ketum", res.ketum));
      setWaketumForm(toLeadershipForm("waketum", res.waketum));
    } catch {
      setKetumForm(emptyLeadershipForm("ketum"));
      setWaketumForm(emptyLeadershipForm("waketum"));
    } finally {
      setLoading(false);
    }
  }, [cabinetId]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const activeForm = leadershipRole === "ketum" ? ketumForm : waketumForm;
  const setActiveForm = (patch: Partial<LeadershipFormState>) => {
    if (leadershipRole === "ketum") {
      setKetumForm((prev) => ({ ...prev, ...patch }));
    } else {
      setWaketumForm((prev) => ({ ...prev, ...patch }));
    }
  };

  const canEditSelectedRole = !isArchived && allowedRoles.includes(leadershipRole);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSelectedRole) return;
    if (!activeForm.display_name.trim()) {
      const msg = "Nama pimpinan wajib diisi.";
      setLocalError(msg);
      onError?.(msg);
      return;
    }

    setSaving(true);
    setLocalError(null);
    try {
      const normalizedIg = normalizeInstagramInput(activeForm.instagram_url);
      const res = await apiFetch<{ profile: CabinetLeadershipProfile }>(
        `/api/v1/cabinets/${encodeURIComponent(cabinetId)}/leadership`,
        {
          method: "PUT",
          skipGlobalMutationEvent: true,
          body: {
            leader_role: leadershipRole,
            display_name: activeForm.display_name.trim(),
            role_title:
              activeForm.role_title.trim() ||
              (leadershipRole === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum"),
            sub_role: activeForm.sub_role.trim(),
            tag: activeForm.tag.trim(),
            faculty_name: activeForm.faculty_name.trim(),
            study_program_name: activeForm.study_program_name.trim(),
            photo_key: activeForm.photo_key || null,
            is_full_body_photo: activeForm.is_full_body_photo,
            quote: activeForm.quote.trim(),
            duties: activeForm.duties
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
            achievements: activeForm.achievements
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
            official_email: activeForm.official_email.trim() || null,
            instagram_url: normalizedIg,
          },
        },
      );
      if (res.profile) {
        const linkedAssignment = (store.cabinet_assignments || []).find(
          (a) =>
            a.cabinet_id === cabinetId &&
            a.base_role === leadershipRole &&
            a.status === "active",
        );
        const targetProfileId = res.profile.profile_id || linkedAssignment?.user_id || null;
        patchPayload(
          (prev) => ({
            ...prev,
            leadershipProfiles: upsertEntityInSlice(prev.leadershipProfiles, res.profile),
            currentUser:
              prev.currentUser && prev.currentUser.id === targetProfileId
                ? {
                    ...prev.currentUser,
                    name: res.profile.display_name || prev.currentUser.name,
                    full_name: res.profile.display_name || prev.currentUser.full_name,
                    study_program:
                      res.profile.study_program_name || prev.currentUser.study_program,
                    avatar_key: res.profile.photo_key || prev.currentUser.avatar_key,
                    avatar_url: res.profile.photo_url || prev.currentUser.avatar_url,
                  }
                : prev.currentUser,
            users: targetProfileId
              ? prev.users.map((u) =>
                  u.id === targetProfileId
                    ? {
                        ...u,
                        name: res.profile.display_name || u.name,
                        full_name: res.profile.display_name || u.full_name,
                        study_program:
                          res.profile.study_program_name || u.study_program,
                        avatar_key: res.profile.photo_key || u.avatar_key,
                        avatar_url: res.profile.photo_url || u.avatar_url,
                      }
                    : u,
                )
              : prev.users,
          }),
          { touchesPublicSlice: true },
        );
      }
      if (normalizedIg) {
        setActiveForm({ instagram_url: normalizedIg });
      }
      const successMessage = `Profil ${
        leadershipRole === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum"
      } berhasil disimpan.`;
      await onSaved?.(leadershipRole, successMessage);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan profil pimpinan.";
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {allowedRoles.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E9E1DC]">
          <div>
            <h3 className="font-serif text-base sm:text-lg font-bold text-wine-950">
              Pilih Jabatan Pimpinan
            </h3>
            <p className="text-[11px] text-neutral-dark">
              Data tampil langsung pada spotlight Ketum &amp; Waketum di halaman publik kabinet.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC]">
            {allowedRoles.includes("ketum") && (
              <button
                type="button"
                onClick={() => setLeadershipRole("ketum")}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  leadershipRole === "ketum"
                    ? "bg-brand-burgundy text-white shadow-xs"
                    : "text-neutral-dark hover:text-wine-950"
                }`}
              >
                Ketua Umum
              </button>
            )}
            {allowedRoles.includes("waketum") && (
              <button
                type="button"
                onClick={() => setLeadershipRole("waketum")}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  leadershipRole === "waketum"
                    ? "bg-brand-burgundy text-white shadow-xs"
                    : "text-neutral-dark hover:text-wine-950"
                }`}
              >
                Wakil Ketua Umum
              </button>
            )}
          </div>
        </div>
      )}

      {localError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {localError}
        </div>
      )}

      {(() => {
        const linkedAsg = (store.cabinet_assignments || []).find(
          (a) =>
            a.cabinet_id === cabinetId &&
            a.base_role === leadershipRole &&
            a.status === "active",
        );
        const linkedAcc = linkedAsg
          ? store.users.find((u) => u.id === linkedAsg.user_id)
          : null;
        if (!linkedAcc) return null;
        return (
          <div className="p-3 rounded-xl bg-emerald-50/90 border border-emerald-200 text-emerald-900 text-[11px] leading-relaxed">
            <strong>Tersinkron 2-Arah dengan Akun:</strong> {linkedAcc.name}
            {linkedAcc.nim ? ` (NIM: ${linkedAcc.nim})` : ""}. Perubahan nama, prodi, fakultas, atau foto R2 di sini maupun di halaman Profil Saya akan otomatis saling memperbarui.
          </div>
        );
      })()}

      {loading ? (
        <p className="text-neutral-dark py-6 text-center">Memuat profil pimpinan...</p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Nama Lengkap *</label>
              <input
                type="text"
                required
                disabled={!canEditSelectedRole || saving}
                value={activeForm.display_name}
                onChange={(e) => setActiveForm({ display_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Judul Jabatan *</label>
              <input
                type="text"
                required
                disabled={!canEditSelectedRole || saving}
                value={activeForm.role_title}
                onChange={(e) => setActiveForm({ role_title: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Sub-peran</label>
              <input
                type="text"
                disabled={!canEditSelectedRole || saving}
                value={activeForm.sub_role}
                onChange={(e) => setActiveForm({ sub_role: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Tag</label>
              <input
                type="text"
                disabled={!canEditSelectedRole || saving}
                value={activeForm.tag}
                onChange={(e) => setActiveForm({ tag: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Fakultas</label>
              <select
                disabled={!canEditSelectedRole || saving}
                value={activeForm.faculty_name}
                onChange={(e) => setActiveForm({ faculty_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              >
                <option value="">-- Pilih Fakultas --</option>
                {store.faculties.map((f) => (
                  <option key={f.id} value={f.name}>
                    {f.name}
                  </option>
                ))}
                {activeForm.faculty_name &&
                  !store.faculties.some((f) => f.name === activeForm.faculty_name) && (
                    <option value={activeForm.faculty_name}>
                      {activeForm.faculty_name}
                    </option>
                  )}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Program Studi</label>
              <input
                type="text"
                disabled={!canEditSelectedRole || saving}
                value={activeForm.study_program_name}
                onChange={(e) => setActiveForm({ study_program_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Email Resmi</label>
              <input
                type="email"
                disabled={!canEditSelectedRole || saving}
                value={activeForm.official_email}
                onChange={(e) => setActiveForm({ official_email: e.target.value })}
                placeholder="ketum@hipmitelkom.org"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Link Instagram</label>
              <input
                type="text"
                disabled={!canEditSelectedRole || saving}
                value={activeForm.instagram_url}
                onChange={(e) => setActiveForm({ instagram_url: e.target.value })}
                placeholder="https://instagram.com/username atau @username"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              />
            </div>
          </div>

          <div className="space-y-1">
            <FileUploadField
              category="leadership_photo"
              entityId={`${cabinetId}-${leadershipRole}`}
              label="Foto Pimpinan (maks. 5 MB, dikompres otomatis ke ≤ 1 MB)"
              previewUrl={activeForm.photo_preview_url || undefined}
              value={activeForm.photo_key || undefined}
              disabled={!canEditSelectedRole || saving}
              onUploaded={(res) => {
                setActiveForm({
                  photo_key: res.objectKey,
                  photo_preview_url: res.publicUrl || "",
                });
              }}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-wine-950 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSelectedRole || saving}
              checked={activeForm.is_full_body_photo}
              onChange={(e) => setActiveForm({ is_full_body_photo: e.target.checked })}
            />
            <span>Foto menggunakan format full-body</span>
          </label>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Kutipan / Visi Singkat</label>
            <textarea
              rows={2}
              disabled={!canEditSelectedRole || saving}
              value={activeForm.quote}
              onChange={(e) => setActiveForm({ quote: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs resize-none disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Tugas Utama (satu per baris)</label>
              <textarea
                rows={3}
                disabled={!canEditSelectedRole || saving}
                value={activeForm.duties}
                onChange={(e) => setActiveForm({ duties: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Pencapaian (satu per baris)</label>
              <textarea
                rows={3}
                disabled={!canEditSelectedRole || saving}
                value={activeForm.achievements}
                onChange={(e) => setActiveForm({ achievements: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs disabled:opacity-60"
              />
            </div>
          </div>

          {canEditSelectedRole && (
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={saving}
                  className="min-h-[42px] px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950 hover:bg-[#FCF8F6]"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? "Menyimpan..."
                    : `Simpan Profil ${leadershipRole === "ketum" ? "Ketum" : "Waketum"}`}
                </span>
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
