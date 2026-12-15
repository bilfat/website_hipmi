import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isAuthorizedSyncedAvatarKey,
  syncLeadershipFromProfileUpdate,
  syncLeadershipOnRoleAssigned,
  syncProfileFromLeadershipUpdate,
} from "@/lib/server/leadership-sync";

function makeMockSupabase(handlers: {
  onSelect?: (table: string, filters: Record<string, unknown>) => unknown;
  onUpdate?: (table: string, patch: Record<string, unknown>, filters: Record<string, unknown>) => void;
  onUpsert?: (table: string, payload: Record<string, unknown>) => void;
}): SupabaseClient {
  const buildChain = (table: string) => {
    const filters: Record<string, unknown> = {};
    let mode: "select" | "update" | "upsert" = "select";
    let writePayload: Record<string, unknown> = {};

    const resolveData = () => {
      if (mode === "update") {
        handlers.onUpdate?.(table, writePayload, filters);
        return { data: null, error: null };
      }
      if (mode === "upsert") {
        handlers.onUpsert?.(table, writePayload);
        return { data: null, error: null };
      }
      return {
        data: handlers.onSelect ? handlers.onSelect(table, filters) : null,
        error: null,
      };
    };

    const chain = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        filters[col] = val;
        return chain;
      },
      in: (col: string, val: unknown) => {
        filters[`${col}:in`] = val;
        return chain;
      },
      limit: () => chain,
      maybeSingle: () => Promise.resolve(resolveData()),
      update: (patch: Record<string, unknown>) => {
        mode = "update";
        writePayload = patch;
        return chain;
      },
      upsert: (payload: Record<string, unknown>) => {
        mode = "upsert";
        writePayload = payload;
        return Promise.resolve(resolveData());
      },
      then: (resolve: (val: { data: unknown; error: null }) => unknown) =>
        Promise.resolve(resolveData()).then(resolve),
    };
    return chain;
  };

  return {
    from: (table: string) => buildChain(table),
  } as unknown as SupabaseClient;
}

describe("leadership-sync (Opsi 1 2-way single source of truth)", () => {
  it("inherits existing leadership R2 photo_key into profiles.avatar_key when newly assigned Ketum/Waketum has no avatar", async () => {
    const profileUpdates: Array<{ patch: Record<string, unknown>; id: unknown }> = [];
    const leadershipUpserts: Array<Record<string, unknown>> = [];

    const admin = makeMockSupabase({
      onSelect: (table) => {
        if (table === "profiles") {
          return {
            id: "user-waketum",
            name: "Muhammad Riksa",
            email: "riksa@student.telkomuniversity.ac.id",
            faculty_id: "fac-fks",
            study_program_id: null,
            study_program: "S1 Administrasi Bisnis",
            avatar_key: null,
          };
        }
        if (table === "faculties") {
          return { name: "Fakultas Komunikasi dan Ilmu Sosial" };
        }
        if (table === "cabinet_leadership_profiles") {
          return {
            id: "lead-2",
            cabinet_id: "cab-1",
            profile_id: null,
            leader_role: "waketum",
            display_name: "Muhammad Riksa Biantara",
            role_title: "Wakil Ketua Umum",
            sub_role: "Pengarah Operasional",
            tag: "WAKIL KETUA UMUM",
            faculty_name: "FKS",
            study_program_name: "Adbis",
            photo_key: "leadership/cab-1-waketum/waketum-riksa.webp",
            is_full_body_photo: false,
            quote: "Quote",
            duties: [],
            achievements: [],
            official_email: "waketum.arthakarsa@hipmitelkom.org",
            linkedin_url: null,
          };
        }
        return null;
      },
      onUpdate: (table, patch, filters) => {
        if (table === "profiles") {
          profileUpdates.push({ patch, id: filters.id });
        }
      },
      onUpsert: (table, payload) => {
        if (table === "cabinet_leadership_profiles") {
          leadershipUpserts.push(payload);
        }
      },
    });

    await syncLeadershipOnRoleAssigned(admin, {
      cabinetId: "cab-1",
      leaderRole: "waketum",
      targetUserId: "user-waketum",
    });

    expect(profileUpdates).toEqual([
      {
        id: "user-waketum",
        patch: { avatar_key: "leadership/cab-1-waketum/waketum-riksa.webp" },
      },
    ]);
    expect(leadershipUpserts).toHaveLength(1);
    expect(leadershipUpserts[0]).toMatchObject({
      profile_id: "user-waketum",
      display_name: "Muhammad Riksa",
      faculty_name: "Fakultas Komunikasi dan Ilmu Sosial",
      study_program_name: "S1 Administrasi Bisnis",
      official_email: "riksa@student.telkomuniversity.ac.id",
      photo_key: "leadership/cab-1-waketum/waketum-riksa.webp",
    });
  });

  it("syncs profile updates (name, prodi, faculty, R2 avatar) into linked leadership profile", async () => {
    const updates: Array<Record<string, unknown>> = [];

    const admin = makeMockSupabase({
      onSelect: (table) => {
        if (table === "cabinet_assignments") {
          return [{ cabinet_id: "cab-1", base_role: "ketum" }];
        }
        if (table === "cabinet_leadership_profiles") {
          return [];
        }
        if (table === "profiles") {
          return {
            id: "user-ketum",
            name: "Reysa Tridesta",
            email: "reysa@telkomuniversity.ac.id",
            faculty_id: "fac-fit",
            study_program_id: null,
            study_program: "D4 SIKC",
            avatar_key: "avatars/user-ketum/new-avatar.webp",
          };
        }
        if (table === "faculties") {
          return { name: "Fakultas Ilmu Terapan" };
        }
        return null;
      },
      onUpdate: (table, patch) => {
        if (table === "cabinet_leadership_profiles") {
          updates.push(patch);
        }
      },
    });

    await syncLeadershipFromProfileUpdate(admin, "user-ketum");

    expect(updates).toEqual([
      {
        profile_id: "user-ketum",
        display_name: "Reysa Tridesta",
        faculty_name: "Fakultas Ilmu Terapan",
        study_program_name: "D4 SIKC",
        photo_key: "avatars/user-ketum/new-avatar.webp",
      },
    ]);
  });

  it("syncs leadership editor updates back to linked profiles row", async () => {
    const profilePatches: Array<Record<string, unknown>> = [];
    const admin = makeMockSupabase({
      onSelect: (table) => {
        if (table === "faculties") {
          return [
            { id: "fac-fit", name: "Fakultas Ilmu Terapan" },
            { id: "fac-fks", name: "Fakultas Komunikasi dan Ilmu Sosial" },
          ];
        }
        return null;
      },
      onUpdate: (table, patch) => {
        if (table === "profiles") {
          profilePatches.push(patch);
        }
      },
    });

    await syncProfileFromLeadershipUpdate(admin, {
      profileId: "user-ketum",
      displayName: "Reysa Caesyar",
      facultyName: "fakultas ilmu terapan",
      studyProgramName: "D4 Sistem Informasi Kota Cerdas",
      photoKey: "leadership/cab-1-ketum/ketum-reysa.png",
    });

    expect(profilePatches).toEqual([
      {
        name: "Reysa Caesyar",
        study_program: "D4 Sistem Informasi Kota Cerdas",
        avatar_key: "leadership/cab-1-ketum/ketum-reysa.png",
        faculty_id: "fac-fit",
      },
    ]);
  });

  it("authorizes synced leadership R2 avatar keys for linked leaders and blocks traversal or other users", async () => {
    const admin = makeMockSupabase({
      onSelect: (table) => {
        if (table === "cabinet_leadership_profiles") {
          return [{ photo_key: "leadership/cab-1-waketum/waketum-riksa.webp" }];
        }
        if (table === "cabinet_assignments") {
          return [{ cabinet_id: "cab-1", base_role: "waketum" }];
        }
        return null;
      },
    });

    expect(
      await isAuthorizedSyncedAvatarKey(
        admin,
        "user-waketum",
        "avatars/user-waketum/photo.webp",
      ),
    ).toBe(true);
    expect(
      await isAuthorizedSyncedAvatarKey(
        admin,
        "user-waketum",
        "leadership/cab-1-waketum/waketum-riksa.webp",
      ),
    ).toBe(true);
    expect(
      await isAuthorizedSyncedAvatarKey(
        admin,
        "user-waketum",
        "avatars/other-user/photo.webp",
      ),
    ).toBe(false);
    expect(
      await isAuthorizedSyncedAvatarKey(
        admin,
        "user-waketum",
        "../leadership/secret.webp",
      ),
    ).toBe(false);
  });
});
