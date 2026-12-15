import { resolvePublicAssetUrl } from "@/lib/server/r2";
import type { createSupabaseAdminClient } from "@/lib/server/supabase";

export type AchievementCadreInputItem = {
  nim?: string | null;
  name?: string | null;
  profile_id?: string | null;
};

export type AchievementCadreLinkRow = {
  profile_id: string | null;
  cadre_name_snapshot: string;
  cadre_nim_snapshot: string;
};

type ProfileLookupRow = {
  id: string;
  nim: string | null;
  name: string;
};

type RegistryLookupRow = {
  nim: string;
  name: string;
  matched_profile_id: string | null;
};

export function normalizeNimKey(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * Resolves achievement recipients from NIMs, profile UUIDs, or free-text names
 * against `profiles` and `cadre_registry`, returning deduplicated rows for
 * `achievement_cadres`.
 */
export async function resolveAchievementCadres(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  input: {
    cadre_ids?: string[];
    cadre_nims?: string[];
    cadre_entries?: AchievementCadreInputItem[];
    cadre_names?: string[];
    recipient_name?: string;
  },
): Promise<AchievementCadreLinkRow[]> {
  const [profRes, regRes] = await Promise.all([
    admin.from("profiles").select("id, nim, name"),
    admin.from("cadre_registry").select("nim, name, matched_profile_id"),
  ]);

  const profileById = new Map<string, ProfileLookupRow>();
  const profileByNimLower = new Map<string, ProfileLookupRow>();
  for (const p of (profRes.data ?? []) as ProfileLookupRow[]) {
    profileById.set(p.id, p);
    const nimKey = normalizeNimKey(p.nim);
    if (nimKey) {
      profileByNimLower.set(nimKey, p);
    }
  }

  const registryByNimLower = new Map<string, RegistryLookupRow>();
  for (const r of (regRes.data ?? []) as RegistryLookupRow[]) {
    const nimKey = normalizeNimKey(r.nim);
    if (nimKey) {
      registryByNimLower.set(nimKey, r);
    }
  }

  const resolved: AchievementCadreLinkRow[] = [];
  const seenProfileIds = new Set<string>();
  const seenNims = new Set<string>();
  const seenNames = new Set<string>();

  const pushResolved = (item: AchievementCadreInputItem) => {
    const requestedId = item.profile_id?.trim() || null;
    const rawNim = item.nim?.trim() || "";
    const nimKey = normalizeNimKey(rawNim);
    const rawName = item.name?.trim() || "";

    // Also detect if someone entered a NIM inside the free-text name field
    const nameAsNimKey = normalizeNimKey(rawName);
    const profileFromId = requestedId ? profileById.get(requestedId) : undefined;
    const profileFromNim = nimKey ? profileByNimLower.get(nimKey) : undefined;
    const registryFromNim = nimKey ? registryByNimLower.get(nimKey) : undefined;
    const profileFromRegistry = registryFromNim?.matched_profile_id
      ? profileById.get(registryFromNim.matched_profile_id)
      : undefined;

    const fallbackProfByNameNim =
      !nimKey && nameAsNimKey ? profileByNimLower.get(nameAsNimKey) : undefined;
    const fallbackRegByNameNim =
      !nimKey && nameAsNimKey ? registryByNimLower.get(nameAsNimKey) : undefined;
    const fallbackProfFromReg = fallbackRegByNameNim?.matched_profile_id
      ? profileById.get(fallbackRegByNameNim.matched_profile_id)
      : undefined;

    const matchedProfile =
      profileFromId ??
      profileFromNim ??
      profileFromRegistry ??
      fallbackProfByNameNim ??
      fallbackProfFromReg ??
      null;
    const matchedRegistry = registryFromNim ?? fallbackRegByNameNim ?? null;

    const finalProfileId =
      matchedProfile?.id ?? matchedRegistry?.matched_profile_id ?? requestedId ?? null;
    const finalNim =
      matchedProfile?.nim?.trim() ||
      matchedRegistry?.nim?.trim() ||
      rawNim ||
      (fallbackProfByNameNim || fallbackRegByNameNim ? rawName : "");
    const finalName =
      matchedProfile?.name?.trim() ||
      matchedRegistry?.name?.trim() ||
      rawName ||
      finalNim;

    if (!finalName && !finalNim && !finalProfileId) return;

    const finalNimKey = normalizeNimKey(finalNim);
    const finalNameKey = (finalName || "").trim().toLowerCase();

    if (finalProfileId && seenProfileIds.has(finalProfileId)) return;
    if (finalNimKey && seenNims.has(finalNimKey)) return;
    if (!finalProfileId && !finalNimKey && finalNameKey && seenNames.has(finalNameKey)) {
      return;
    }

    if (finalProfileId) seenProfileIds.add(finalProfileId);
    if (finalNimKey) seenNims.add(finalNimKey);
    if (finalNameKey) seenNames.add(finalNameKey);

    resolved.push({
      profile_id: finalProfileId,
      cadre_name_snapshot: finalName || finalNim || "Kader HIPMI",
      cadre_nim_snapshot: finalNim,
    });
  };

  for (const entry of input.cadre_entries ?? []) {
    pushResolved(entry);
  }
  for (const profileId of input.cadre_ids ?? []) {
    pushResolved({ profile_id: profileId });
  }
  for (const nim of input.cadre_nims ?? []) {
    pushResolved({ nim });
  }

  const extraNames = input.cadre_names?.length
    ? input.cadre_names
    : input.recipient_name
      ? input.recipient_name
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  for (const name of extraNames) {
    pushResolved({ name });
  }

  return resolved;
}

export function mapAchievementApiRecord(
  row: Record<string, unknown>,
  publicOnly = false,
) {
  const docUrl =
    resolvePublicAssetUrl(
      typeof row.documentation_key === "string" ? row.documentation_key : null,
    ) ?? "";
  const cadres = Array.isArray(row.achievement_cadres)
    ? (row.achievement_cadres as Array<{
        id?: string;
        profile_id?: string | null;
        cadre_name_snapshot?: string;
        cadre_nim_snapshot?: string;
      }>)
    : [];

  const cadreNames = cadres
    .map((c) => c.cadre_name_snapshot?.trim() ?? "")
    .filter(Boolean);

  if (publicOnly) {
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      level: row.level,
      year: row.year,
      medal_title: row.medal_title,
      organizer: row.organizer,
      description: row.description,
      documentation_url: docUrl,
      status: row.status,
      published_at: row.published_at,
      cadre_names: cadreNames,
      achievement_cadres: cadres.map((c) => ({
        id: c.id,
        profile_id: null,
        cadre_name_snapshot: c.cadre_name_snapshot ?? "",
      })),
    };
  }

  const linkedCadreIds = Array.from(
    new Set(
      cadres
        .map((c) => c.profile_id)
        .filter((pid): pid is string => typeof pid === "string" && pid.length > 0),
    ),
  );
  const cadreNims = Array.from(
    new Set(
      cadres
        .map((c) => (c.cadre_nim_snapshot ?? "").trim())
        .filter(Boolean),
    ),
  );

  return {
    ...row,
    documentation_url: docUrl,
    linked_cadre_ids: linkedCadreIds,
    cadre_nims: cadreNims,
    cadre_names: cadreNames,
    achievement_cadres: cadres.map((c) => ({
      id: c.id,
      profile_id: c.profile_id ?? null,
      cadre_name_snapshot: c.cadre_name_snapshot ?? "",
      cadre_nim_snapshot: c.cadre_nim_snapshot ?? "",
    })),
  };
}
