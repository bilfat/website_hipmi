"use client";

import { useMemo, useState } from "react";
import { Plus, Search, UserCheck, Users, X } from "lucide-react";
import { useAppData } from "@/lib/client/app-data";
import { AchievementItem, User } from "@/types/domain";

export interface SelectedAchievementCadre {
  profile_id?: string | null;
  nim: string;
  name: string;
}

function normalizeNim(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function buildInitialCadreEntries(
  achievement: AchievementItem | null | undefined,
  users: User[],
): SelectedAchievementCadre[] {
  if (!achievement) return [];
  const entries: SelectedAchievementCadre[] = [];
  const seenKey = new Set<string>();

  const pushUnique = (item: SelectedAchievementCadre) => {
    const nimKey = normalizeNim(item.nim);
    const idKey = item.profile_id ? `id:${item.profile_id}` : "";
    const nameKey = `name:${item.name.trim().toLowerCase()}`;
    const dedupeKey = idKey || (nimKey ? `nim:${nimKey}` : nameKey);
    if (!dedupeKey || seenKey.has(dedupeKey)) return;
    seenKey.add(dedupeKey);
    entries.push(item);
  };

  if (achievement.achievement_cadres && achievement.achievement_cadres.length > 0) {
    for (const ref of achievement.achievement_cadres) {
      const matchedUser =
        (ref.profile_id ? users.find((u) => u.id === ref.profile_id) : undefined) ||
        (ref.cadre_nim_snapshot
          ? users.find((u) => normalizeNim(u.nim) === normalizeNim(ref.cadre_nim_snapshot))
          : undefined);
      pushUnique({
        profile_id: ref.profile_id ?? matchedUser?.id ?? null,
        nim: (ref.cadre_nim_snapshot || matchedUser?.nim || "").trim(),
        name: (ref.cadre_name_snapshot || matchedUser?.name || "").trim(),
      });
    }
    return entries;
  }

  for (const id of achievement.linked_cadre_ids ?? []) {
    const u = users.find((candidate) => candidate.id === id);
    if (u) {
      pushUnique({
        profile_id: u.id,
        nim: (u.nim || "").trim(),
        name: (u.name || u.full_name || "").trim(),
      });
    }
  }

  for (const nim of achievement.cadre_nims ?? []) {
    const u = users.find((candidate) => normalizeNim(candidate.nim) === normalizeNim(nim));
    pushUnique({
      profile_id: u?.id ?? null,
      nim: u?.nim?.trim() || nim.trim(),
      name: u?.name || u?.full_name || nim.trim(),
    });
  }

  for (const name of achievement.cadre_names ?? []) {
    if (!entries.some((e) => e.name.toLowerCase() === name.trim().toLowerCase())) {
      const matchedByName = users.find(
        (u) => (u.name || u.full_name || "").trim().toLowerCase() === name.trim().toLowerCase(),
      );
      pushUnique({
        profile_id: matchedByName?.id ?? null,
        nim: matchedByName?.nim?.trim() || "",
        name: name.trim(),
      });
    }
  }

  return entries;
}

interface AchievementCadreNimPickerProps {
  value: SelectedAchievementCadre[];
  onChange: (next: SelectedAchievementCadre[]) => void;
}

export function AchievementCadreNimPicker({
  value,
  onChange,
}: AchievementCadreNimPickerProps) {
  const { store } = useAppData();
  const [query, setQuery] = useState("");
  const [directNim, setDirectNim] = useState("");
  const [directName, setDirectName] = useState("");

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return store.users
      .filter((u) => {
        const nim = (u.nim || "").toLowerCase();
        const name = (u.name || u.full_name || "").toLowerCase();
        const already = value.some(
          (v) =>
            (v.profile_id && v.profile_id === u.id) ||
            (nim && normalizeNim(v.nim) === nim),
        );
        if (already) return false;
        return nim.includes(q) || name.includes(q);
      })
      .slice(0, 6);
  }, [query, store.users, value]);

  const addEntry = (item: SelectedAchievementCadre) => {
    const nimKey = normalizeNim(item.nim);
    const nameKey = item.name.trim().toLowerCase();
    const exists = value.some(
      (v) =>
        (item.profile_id && v.profile_id === item.profile_id) ||
        (nimKey && normalizeNim(v.nim) === nimKey) ||
        (!nimKey && !item.profile_id && nameKey && v.name.trim().toLowerCase() === nameKey),
    );
    if (exists) return;
    onChange([...value, item]);
  };

  const handleSelectUser = (user: User) => {
    addEntry({
      profile_id: user.id,
      nim: (user.nim || "").trim(),
      name: (user.name || user.full_name || user.nim || "Kader").trim(),
    });
    setQuery("");
  };

  const handleAddDirect = () => {
    const cleanNim = directNim.trim();
    const cleanName = directName.trim();
    if (!cleanNim && !cleanName) return;

    const matchedUser = cleanNim
      ? store.users.find((u) => normalizeNim(u.nim) === normalizeNim(cleanNim))
      : undefined;

    addEntry({
      profile_id: matchedUser?.id ?? null,
      nim: matchedUser?.nim?.trim() || cleanNim,
      name: matchedUser?.name || matchedUser?.full_name || cleanName || cleanNim,
    });
    setDirectNim("");
    setDirectName("");
  };

  const handleRemove = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
      <div className="flex items-center justify-between gap-2">
        <label className="font-semibold text-wine-950 text-xs flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-brand-burgundy" />
          <span>Kader Peraih Prestasi (Berdasarkan NIM) *</span>
        </label>
        <span className="text-[11px] font-mono text-neutral-dark">
          {value.length} dipilih
        </span>
      </div>

      {/* Selected chips */}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((item, idx) => (
            <span
              key={`${item.profile_id || item.nim || item.name}-${idx}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E2D7D0] text-[11px] text-wine-950 shadow-2xs"
            >
              {item.nim ? (
                <span className="font-mono font-bold text-brand-burgundy">
                  {item.nim}
                </span>
              ) : (
                <span className="font-mono text-[10px] text-neutral-light">Tanpa NIM</span>
              )}
              <span className="font-medium">{item.name || item.nim}</span>
              {item.profile_id && (
                <span title="Terhubung ke akun kader">
                  <UserCheck className="w-3 h-3 text-emerald-600" />
                </span>
              )}
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                className="text-neutral-light hover:text-rose-600 transition-colors"
                aria-label={`Hapus ${item.name || item.nim}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search registered cadre by NIM / Name */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari NIM atau nama kader terdaftar (contoh: 102022400...)"
          className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
        />
        {suggestions.length > 0 && (
          <div className="mt-1 rounded-xl bg-white border border-[#E2D7D0] shadow-lg divide-y divide-[#F2EAE5] max-h-48 overflow-y-auto">
            {suggestions.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => handleSelectUser(u)}
                className="w-full px-3 py-2 text-left hover:bg-[#FCF8F6] flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-brand-burgundy mr-2">
                    {u.nim || "Tanpa NIM"}
                  </span>
                  <span className="font-semibold text-wine-950 truncate">
                    {u.name || u.full_name}
                  </span>
                </div>
                <span className="text-[10px] text-neutral-dark shrink-0">
                  {u.cadre_status === "verified" ? "Kader Resmi" : "Akun"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Direct add NIM (for registry NIMs or non-registered teammates) */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 border-t border-[#EFE7E2]">
        <input
          type="text"
          value={directNim}
          onChange={(e) => setDirectNim(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddDirect();
            }
          }}
          placeholder="NIM Kader (opsional jika eksternal)"
          className="sm:col-span-5 px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono text-wine-950"
        />
        <input
          type="text"
          value={directName}
          onChange={(e) => setDirectName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddDirect();
            }
          }}
          placeholder="Nama Kader (otomatis jika NIM terdaftar)"
          className="sm:col-span-5 px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
        />
        <button
          type="button"
          onClick={handleAddDirect}
          className="sm:col-span-2 px-3 py-2 rounded-xl bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah</span>
        </button>
      </div>
      <p className="text-[11px] text-neutral-dark leading-relaxed">
        Pilih dari pencarian atau masukkan NIM anggota tim. Sistem otomatis mencocokkan NIM ke Database Kader dan menghitung total prestasi masing-masing kader.
      </p>
    </div>
  );
}
