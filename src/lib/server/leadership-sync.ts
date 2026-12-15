import type { SupabaseClient } from "@supabase/supabase-js";
import { mapLeadershipRecord, type LeadershipDbRow } from "@/lib/server/admin-domain";

export type LeadershipRole = "ketum" | "waketum";

export function isLeadershipRole(role: string): role is LeadershipRole {
  return role === "ketum" || role === "waketum";
}

function isR2Key(value: string | null | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !trimmed.startsWith("/");
}

interface ProfileSyncSource {
  id: string;
  name: string;
  email: string;
  faculty_id: string | null;
  study_program_id: string | null;
  study_program?: string | null;
  avatar_key: string | null;
}

async function resolveProfileAcademicLabels(
  admin: SupabaseClient,
  profile: ProfileSyncSource,
): Promise<{ facultyName: string; studyProgramName: string }> {
  let facultyName = "";
  if (profile.faculty_id) {
    const { data } = await admin
      .from("faculties")
      .select("name")
      .eq("id", profile.faculty_id)
      .maybeSingle();
    if (data && typeof (data as { name?: unknown }).name === "string") {
      facultyName = (data as { name: string }).name;
    }
  }

  let studyProgramName =
    typeof profile.study_program === "string" && profile.study_program.trim() !== ""
      ? profile.study_program.trim()
      : "";
  if (!studyProgramName && profile.study_program_id) {
    const { data } = await admin
      .from("study_programs")
      .select("name")
      .eq("id", profile.study_program_id)
      .maybeSingle();
    if (data && typeof (data as { name?: unknown }).name === "string") {
      studyProgramName = (data as { name: string }).name;
    }
  }

  return { facultyName, studyProgramName };
}

/**
 * Links & synchronizes `cabinet_leadership_profiles` and `profiles.avatar_key`
 * when Admin assigns `ketum` or `waketum` to a user account (Opsi 1 single source of truth).
 */
export async function syncLeadershipOnRoleAssigned(
  admin: SupabaseClient,
  input: {
    cabinetId: string;
    leaderRole: string;
    targetUserId: string;
  },
): Promise<void> {
  if (!isLeadershipRole(input.leaderRole)) return;

  const { data: profileData } = await admin
    .from("profiles")
    .select("id, name, email, faculty_id, study_program_id, study_program, avatar_key")
    .eq("id", input.targetUserId)
    .maybeSingle();

  const target = profileData as ProfileSyncSource | null;
  if (!target) return;

  const { facultyName, studyProgramName } = await resolveProfileAcademicLabels(
    admin,
    target,
  );

  const { data: existingData } = await admin
    .from("cabinet_leadership_profiles")
    .select(
      "id, cabinet_id, profile_id, leader_role, display_name, role_title, sub_role, tag, faculty_name, study_program_name, photo_key, is_full_body_photo, quote, duties, achievements, official_email, linkedin_url",
    )
    .eq("cabinet_id", input.cabinetId)
    .eq("leader_role", input.leaderRole)
    .maybeSingle();

  const existing = existingData as LeadershipDbRow | null;
  const targetAvatarKey = isR2Key(target.avatar_key) ? target.avatar_key.trim() : null;
  const existingPhotoKey = isR2Key(existing?.photo_key) ? existing!.photo_key!.trim() : null;
  const syncedPhotoKey = targetAvatarKey ?? existingPhotoKey ?? existing?.photo_key ?? null;

  if (!targetAvatarKey && existingPhotoKey) {
    await admin
      .from("profiles")
      .update({ avatar_key: existingPhotoKey })
      .eq("id", target.id);
  }

  const defaultRoleTitle =
    input.leaderRole === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum";
  const defaultSubRole =
    input.leaderRole === "ketum"
      ? "Mandataris Utama Muscab"
      : "Pengarah Operasional Internal & Sinergi Bidang";
  const defaultTag =
    input.leaderRole === "ketum" ? "KETUA UMUM" : "WAKIL KETUA UMUM";

  const resolvedEmail =
    existing?.official_email &&
    !existing.official_email.endsWith("@hipmitelkom.org")
      ? existing.official_email
      : target.email || existing?.official_email || null;

  await admin.from("cabinet_leadership_profiles").upsert(
    {
      cabinet_id: input.cabinetId,
      profile_id: target.id,
      leader_role: input.leaderRole,
      display_name: target.name || existing?.display_name || defaultRoleTitle,
      role_title: existing?.role_title || defaultRoleTitle,
      sub_role: existing?.sub_role ?? defaultSubRole,
      tag: existing?.tag || defaultTag,
      faculty_name: facultyName || existing?.faculty_name || "",
      study_program_name: studyProgramName || existing?.study_program_name || "",
      photo_key: syncedPhotoKey,
      is_full_body_photo: existing?.is_full_body_photo ?? false,
      quote: existing?.quote ?? "",
      duties: existing?.duties ?? [],
      achievements: existing?.achievements ?? [],
      official_email: resolvedEmail,
      linkedin_url: existing?.linkedin_url ?? null,
    },
    { onConflict: "cabinet_id,leader_role" },
  );
}

/**
 * Detaches `cabinet_leadership_profiles.profile_id` when a Ketum/Waketum structural assignment ends.
 */
export async function unlinkLeadershipOnRoleEnded(
  admin: SupabaseClient,
  input: {
    cabinetId: string;
    baseRole: string;
    userId: string;
  },
): Promise<void> {
  if (!isLeadershipRole(input.baseRole)) return;

  await admin
    .from("cabinet_leadership_profiles")
    .update({ profile_id: null })
    .eq("cabinet_id", input.cabinetId)
    .eq("leader_role", input.baseRole)
    .eq("profile_id", input.userId);
}

/**
 * Syncs `profiles` edits (name, faculty, study program, avatar_key) into any linked or active
 * Ketum/Waketum `cabinet_leadership_profiles` row.
 */
export async function syncLeadershipFromProfileUpdate(
  admin: SupabaseClient,
  userId: string,
): Promise<void> {
  const [{ data: activeAssigns }, { data: linkedRows }] = await Promise.all([
    admin
      .from("cabinet_assignments")
      .select("cabinet_id, base_role")
      .eq("user_id", userId)
      .eq("status", "active")
      .in("base_role", ["ketum", "waketum"]),
    admin
      .from("cabinet_leadership_profiles")
      .select("id, cabinet_id, leader_role")
      .eq("profile_id", userId),
  ]);

  const assignTargets = Array.isArray(activeAssigns)
    ? (activeAssigns as Array<{ cabinet_id: string; base_role: LeadershipRole }>)
    : [];
  const linkedTargets = Array.isArray(linkedRows)
    ? (linkedRows as Array<{ id: string; cabinet_id: string; leader_role: LeadershipRole }>)
    : [];

  if (assignTargets.length === 0 && linkedTargets.length === 0) return;

  const { data: profileData } = await admin
    .from("profiles")
    .select("id, name, email, faculty_id, study_program_id, study_program, avatar_key")
    .eq("id", userId)
    .maybeSingle();

  const profile = profileData as ProfileSyncSource | null;
  if (!profile) return;

  const { facultyName, studyProgramName } = await resolveProfileAcademicLabels(
    admin,
    profile,
  );

  const patch: Record<string, unknown> = {
    profile_id: userId,
    display_name: profile.name,
  };
  if (facultyName) patch.faculty_name = facultyName;
  if (studyProgramName) patch.study_program_name = studyProgramName;
  if (isR2Key(profile.avatar_key)) patch.photo_key = profile.avatar_key.trim();

  const handledPairs = new Set<string>();
  for (const a of assignTargets) {
    const key = `${a.cabinet_id}:${a.base_role}`;
    if (handledPairs.has(key)) continue;
    handledPairs.add(key);
    await admin
      .from("cabinet_leadership_profiles")
      .update(patch)
      .eq("cabinet_id", a.cabinet_id)
      .eq("leader_role", a.base_role);
  }

  for (const row of linkedTargets) {
    const key = `${row.cabinet_id}:${row.leader_role}`;
    if (handledPairs.has(key)) continue;
    handledPairs.add(key);
    await admin
      .from("cabinet_leadership_profiles")
      .update(patch)
      .eq("id", row.id);
  }
}

/**
 * Resolves the linked user `profile_id` for a cabinet's `ketum`/`waketum` role,
 * checking explicit `profile_id` first and falling back to active `cabinet_assignments`.
 */
export async function resolveLinkedLeadershipUserId(
  admin: SupabaseClient,
  cabinetId: string,
  leaderRole: LeadershipRole,
  explicitProfileId?: string | null,
): Promise<string | null> {
  if (explicitProfileId) return explicitProfileId;

  const { data } = await admin
    .from("cabinet_assignments")
    .select("user_id")
    .eq("cabinet_id", cabinetId)
    .eq("base_role", leaderRole)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  const row = data as { user_id?: string } | null;
  return row?.user_id ?? null;
}

/**
 * Syncs edits from the Leadership Profile form (`PUT /api/v1/cabinets/[id]/leadership`)
 * back into the linked `profiles` row so Opsi 1 stays 2-way consistent.
 */
export async function syncProfileFromLeadershipUpdate(
  admin: SupabaseClient,
  input: {
    profileId: string;
    displayName: string;
    facultyName: string;
    studyProgramName: string;
    photoKey: string | null;
  },
): Promise<void> {
  const updates: Record<string, unknown> = {};
  if (input.displayName.trim()) {
    updates.name = input.displayName.trim();
  }
  if (input.studyProgramName.trim()) {
    updates.study_program = input.studyProgramName.trim();
  }
  if (isR2Key(input.photoKey)) {
    updates.avatar_key = input.photoKey.trim();
  }
  if (input.facultyName.trim()) {
    const { data: facultiesData } = await admin
      .from("faculties")
      .select("id, code, name");
    const targetLower = input.facultyName.trim().toLowerCase();
    const matched = (
      Array.isArray(facultiesData)
        ? (facultiesData as Array<{ id: string; code?: string | null; name: string }>)
        : []
    ).find(
      (f) =>
        f.name.trim().toLowerCase() === targetLower ||
        (typeof f.code === "string" && f.code.trim().toLowerCase() === targetLower),
    );
    if (matched) {
      updates.faculty_id = matched.id;
    }
  }

  if (Object.keys(updates).length === 0) return;
  await admin.from("profiles").update(updates).eq("id", input.profileId);
}

/**
 * Hydrates raw `cabinet_leadership_profiles` rows with live linked account fields (`profiles`)
 * so GET endpoints always expose synced single-source-of-truth identity & R2 photo.
 */
export async function hydrateLeadershipRecords(
  admin: SupabaseClient,
  cabinetId: string,
  rows: LeadershipDbRow[],
) {
  if (rows.length === 0) return [];

  const { data: activeAssigns } = await admin
    .from("cabinet_assignments")
    .select("user_id, base_role")
    .eq("cabinet_id", cabinetId)
    .eq("status", "active")
    .in("base_role", ["ketum", "waketum"]);

  const roleUserMap = new Map<string, string>();
  if (Array.isArray(activeAssigns)) {
    for (const a of activeAssigns as Array<{ user_id: string; base_role: string }>) {
      if (!roleUserMap.has(a.base_role)) roleUserMap.set(a.base_role, a.user_id);
    }
  }

  const profileIds = Array.from(
    new Set(
      rows
        .map((r) => r.profile_id ?? roleUserMap.get(r.leader_role) ?? null)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const profileMap = new Map<
    string,
    ProfileSyncSource & { facultyName: string; studyProgramName: string }
  >();

  if (profileIds.length > 0) {
    const [{ data: profileRows }, { data: facultiesData }, { data: spData }] =
      await Promise.all([
        admin
          .from("profiles")
          .select("id, name, email, faculty_id, study_program_id, study_program, avatar_key")
          .in("id", profileIds),
        admin.from("faculties").select("id, name"),
        admin.from("study_programs").select("id, name"),
      ]);

    const facultyMap = new Map<string, string>();
    for (const f of (Array.isArray(facultiesData) ? facultiesData : []) as Array<{
      id: string;
      name: string;
    }>) {
      facultyMap.set(f.id, f.name);
    }
    const spMap = new Map<string, string>();
    for (const sp of (Array.isArray(spData) ? spData : []) as Array<{
      id: string;
      name: string;
    }>) {
      spMap.set(sp.id, sp.name);
    }

    for (const p of (Array.isArray(profileRows) ? profileRows : []) as ProfileSyncSource[]) {
      profileMap.set(p.id, {
        ...p,
        facultyName: p.faculty_id ? (facultyMap.get(p.faculty_id) ?? "") : "",
        studyProgramName:
          typeof p.study_program === "string" && p.study_program.trim() !== ""
            ? p.study_program.trim()
            : p.study_program_id
              ? (spMap.get(p.study_program_id) ?? "")
              : "",
      });
    }
  }

  return rows.map((row) => {
    const linkedId = row.profile_id ?? roleUserMap.get(row.leader_role) ?? null;
    const prof = linkedId ? profileMap.get(linkedId) : undefined;
    if (!prof) return mapLeadershipRecord(row);

    return mapLeadershipRecord({
      ...row,
      profile_id: linkedId,
      display_name: prof.name || row.display_name,
      faculty_name: prof.facultyName || row.faculty_name,
      study_program_name: prof.studyProgramName || row.study_program_name,
      photo_key: isR2Key(prof.avatar_key) ? prof.avatar_key.trim() : row.photo_key,
    });
  });
}

/**
 * Checks whether `avatar_key` belongs to the user directly (`avatars/<userId>/...`)
 * OR matches an already-synced leadership R2 key for this user.
 */
export async function isAuthorizedSyncedAvatarKey(
  admin: SupabaseClient,
  userId: string,
  key: string,
): Promise<boolean> {
  if (
    key.includes("..") ||
    key.includes("\\") ||
    key.startsWith("/") ||
    /[\u0000-\u001f\u007f]/.test(key)
  ) {
    return false;
  }
  if (key.startsWith(`avatars/${userId}/`) && key.length > `avatars/${userId}/`.length) {
    return true;
  }
  if (!key.startsWith("leadership/")) return false;

  const [{ data: linkedRows }, { data: assigns }] = await Promise.all([
    admin
      .from("cabinet_leadership_profiles")
      .select("photo_key")
      .eq("profile_id", userId),
    admin
      .from("cabinet_assignments")
      .select("cabinet_id, base_role")
      .eq("user_id", userId)
      .eq("status", "active")
      .in("base_role", ["ketum", "waketum"]),
  ]);

  if (
    Array.isArray(linkedRows) &&
    linkedRows.some((r) => (r as { photo_key?: string | null }).photo_key === key)
  ) {
    return true;
  }

  if (Array.isArray(assigns)) {
    return (assigns as Array<{ cabinet_id: string; base_role: string }>).some((a) =>
      key.startsWith(`leadership/${a.cabinet_id}-${a.base_role}/`),
    );
  }

  return false;
}
