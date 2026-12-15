import type { DuesRoleKey } from "@/types/domain";

export const DUES_ROLE_ORDER: readonly {
  key: DuesRoleKey;
  label: string;
  shortLabel: string;
  rank: number;
}[] = [
  { key: "ketum", label: "Ketua Umum", shortLabel: "Ketum", rank: 1 },
  { key: "waketum", label: "Wakil Ketua Umum", shortLabel: "Waketum", rank: 2 },
  { key: "sekjen", label: "Sekretaris Jenderal", shortLabel: "Sekjen", rank: 3 },
  {
    key: "sekum",
    label: "Sekretaris Umum & Wasekum",
    shortLabel: "Sekum / Wasekum",
    rank: 4,
  },
  {
    key: "bendum",
    label: "Bendahara Umum & Wabendum",
    shortLabel: "Bendum / Wabendum",
    rank: 5,
  },
  { key: "kabid", label: "Kepala Bidang", shortLabel: "Kabid", rank: 6 },
  { key: "kakom", label: "Kepala Kompartemen", shortLabel: "Kakom", rank: 7 },
  { key: "staff", label: "Staff Kompartemen", shortLabel: "Staff", rank: 8 },
] as const;

const ROLE_META_BY_KEY = new Map<
  DuesRoleKey,
  { label: string; shortLabel: string; rank: number }
>(DUES_ROLE_ORDER.map((r) => [r.key, r]));

export const DUES_ROLE_KEYS = DUES_ROLE_ORDER.map(
  (r) => r.key,
) as readonly DuesRoleKey[];

export function isDuesRoleKey(role: string | null | undefined): role is DuesRoleKey {
  return Boolean(role && ROLE_META_BY_KEY.has(role as DuesRoleKey));
}

export function getDuesRoleRank(role: string | null | undefined): number {
  if (!role || !ROLE_META_BY_KEY.has(role as DuesRoleKey)) return 99;
  return ROLE_META_BY_KEY.get(role as DuesRoleKey)!.rank;
}

export function getDuesRoleLabel(role: string | null | undefined): string {
  if (!role || !ROLE_META_BY_KEY.has(role as DuesRoleKey)) return role || "Pengurus";
  return ROLE_META_BY_KEY.get(role as DuesRoleKey)!.label;
}

export function createEmptyRoleAmounts(): Record<DuesRoleKey, number> {
  return {
    ketum: 0,
    waketum: 0,
    sekjen: 0,
    sekum: 0,
    bendum: 0,
    kabid: 0,
    kakom: 0,
    staff: 0,
  };
}

export function normalizeRoleAmounts(raw: unknown): Record<DuesRoleKey, number> {
  const out = createEmptyRoleAmounts();
  if (!raw || typeof raw !== "object") return out;
  const obj = raw as Record<string, unknown>;
  for (const key of DUES_ROLE_KEYS) {
    const val = Number(obj[key]);
    out[key] = Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
  }
  return out;
}
