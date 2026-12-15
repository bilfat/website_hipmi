import { z } from "zod";
import {
  nullableTrimmed,
  requireCadreVerifier,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  syncProfileWithCadreRegistry,
  validateNimBatch,
  type ProfileMatchCandidate,
} from "@/lib/server/cadre-registry-sync";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { AccountStatus, CadreStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

const REGISTRY_SELECT =
  "id, nim, name, study_program, batch_year, cohort_label, preset_member_id, matched_profile_id, imported_by, imported_at";

const registryEntryInputSchema = z
  .object({
    nim: z.string().trim().min(3, "NIM minimal 3 karakter").max(40),
    name: nullableTrimmed(150).optional(),
    study_program: nullableTrimmed(150).optional(),
    batch_year: nullableTrimmed(16).optional(),
    cohort_label: nullableTrimmed(80).optional(),
    preset_member_id: nullableTrimmed(80).optional(),
    member_id: nullableTrimmed(80).optional(),
  })
  .strict();

const nimBatchInputSchema = z
  .object({
    nims: z
      .array(z.string())
      .min(1, "Minimal 1 NIM harus disertakan")
      .max(500, "Maksimal 500 NIM per pengiriman"),
    checkOnly: z.boolean().optional().default(false),
    strictDuplicateCheck: z.boolean().optional().default(true),
  })
  .strict();

const importRegistryBodySchema = z.union([
  nimBatchInputSchema,
  z
    .object({
      entries: z
        .array(registryEntryInputSchema)
        .min(1, "Minimal 1 entri NIM harus disertakan")
        .max(500),
      strictDuplicateCheck: z.boolean().optional().default(false),
    })
    .strict(),
  registryEntryInputSchema,
]);

interface RegistryRow {
  id: string;
  nim: string;
  name: string | null;
  study_program: string | null;
  batch_year: string | null;
  cohort_label: string | null;
  preset_member_id: string | null;
  matched_profile_id: string | null;
  imported_by: string | null;
  imported_at: string;
}

interface LinkedProfileRow extends ProfileMatchCandidate {
  name: string;
  email: string;
  phone: string | null;
  faculty_id: string | null;
  study_program_id: string | null;
  study_program: string | null;
  batch_year: string | null;
}

function mapRegistryRow(
  row: RegistryRow,
  linkedProfile?: LinkedProfileRow | null,
  facultyNameMap?: Map<string, string>,
  studyProgramNameMap?: Map<string, string>,
  achievementCount = 0,
) {
  const resolvedStudyProgram =
    linkedProfile?.study_program?.trim() ||
    (linkedProfile?.study_program_id
      ? studyProgramNameMap?.get(linkedProfile.study_program_id)
      : undefined) ||
    row.study_program ||
    undefined;

  const resolvedFaculty =
    linkedProfile?.faculty_id
      ? facultyNameMap?.get(linkedProfile.faculty_id)
      : undefined;

  return {
    id: row.id,
    nim: row.nim,
    name: linkedProfile?.name || row.name || "",
    study_program: resolvedStudyProgram,
    faculty_name: resolvedFaculty,
    batch_year: linkedProfile?.batch_year || row.batch_year || undefined,
    cohort_label: row.cohort_label ?? undefined,
    preset_member_id: row.preset_member_id ?? null,
    member_id: linkedProfile?.member_id ?? row.preset_member_id ?? undefined,
    matched_profile_id: linkedProfile?.id ?? row.matched_profile_id ?? null,
    account_linked: Boolean(linkedProfile),
    account_status: linkedProfile?.account_status ?? null,
    cadre_status: linkedProfile?.cadre_status ?? null,
    email: linkedProfile?.email ?? null,
    phone: linkedProfile?.phone ?? null,
    achievement_count: achievementCount,
    imported_by: row.imported_by ?? "",
    imported_at: row.imported_at,
  };
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const { searchParams } = new URL(request.url);
    const queryFilter = searchParams.get("q")?.trim().toLowerCase() ?? "";

    const admin = createSupabaseAdminClient();
    const [regRes, profRes, facRes, spRes, achCadreRes] = await Promise.all([
      admin
        .from("cadre_registry")
        .select(REGISTRY_SELECT)
        .order("imported_at", { ascending: false }),
      admin
        .from("profiles")
        .select(
          "id, nim, name, email, phone, faculty_id, study_program_id, study_program, batch_year, account_status, cadre_status, cadre_level, member_id",
        ),
      admin.from("faculties").select("id, name"),
      admin.from("study_programs").select("id, name"),
      admin
        .from("achievement_cadres")
        .select("achievement_id, profile_id, cadre_nim_snapshot"),
    ]);

    if (regRes.error) {
      throwMappedDbError(regRes.error, {
        defaultMessage: "Gagal memuat Database Kader (NIM)",
      });
    }

    const facultyNameMap = new Map<string, string>();
    for (const f of (facRes.data ?? []) as Array<{ id: string; name: string }>) {
      facultyNameMap.set(f.id, f.name);
    }

    const studyProgramNameMap = new Map<string, string>();
    for (const sp of (spRes.data ?? []) as Array<{ id: string; name: string }>) {
      studyProgramNameMap.set(sp.id, sp.name);
    }

    const profileById = new Map<string, LinkedProfileRow>();
    const profileByNimLower = new Map<string, LinkedProfileRow>();
    for (const p of (profRes.data ?? []) as LinkedProfileRow[]) {
      profileById.set(p.id, p);
      if (p.nim && p.nim.trim().length > 0) {
        profileByNimLower.set(p.nim.trim().toLowerCase(), p);
      }
    }

    const achByProfileId = new Map<string, Set<string>>();
    const achByNimLower = new Map<string, Set<string>>();
    for (const ac of (achCadreRes.data ?? []) as Array<{
      achievement_id: string;
      profile_id: string | null;
      cadre_nim_snapshot: string | null;
    }>) {
      if (ac.profile_id) {
        const set = achByProfileId.get(ac.profile_id) ?? new Set<string>();
        set.add(ac.achievement_id);
        achByProfileId.set(ac.profile_id, set);
      }
      const nimKey = (ac.cadre_nim_snapshot ?? "").trim().toLowerCase();
      if (nimKey) {
        const set = achByNimLower.get(nimKey) ?? new Set<string>();
        set.add(ac.achievement_id);
        achByNimLower.set(nimKey, set);
      }
    }

    const entries = ((regRes.data ?? []) as RegistryRow[])
      .map((row) => {
        const nimKey = row.nim.trim().toLowerCase();
        const linked =
          (row.matched_profile_id ? profileById.get(row.matched_profile_id) : undefined) ??
          profileByNimLower.get(nimKey) ??
          null;
        const matchedAchIds = new Set<string>([
          ...(linked?.id ? achByProfileId.get(linked.id) ?? [] : []),
          ...(row.matched_profile_id ? achByProfileId.get(row.matched_profile_id) ?? [] : []),
          ...(achByNimLower.get(nimKey) ?? []),
        ]);
        return mapRegistryRow(
          row,
          linked,
          facultyNameMap,
          studyProgramNameMap,
          matchedAchIds.size,
        );
      })
      .filter((entry) => {
        if (!queryFilter) return true;
        return (
          entry.nim.toLowerCase().includes(queryFilter) ||
          entry.name.toLowerCase().includes(queryFilter) ||
          (entry.study_program ?? "").toLowerCase().includes(queryFilter) ||
          (entry.batch_year ?? "").toLowerCase().includes(queryFilter) ||
          (entry.member_id ?? "").toLowerCase().includes(queryFilter)
        );
      });

    return apiOk({ entries });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const rawBody = await parseJsonBody(request);
    const parsed = importRegistryBodySchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const [existingRegRes, existingProfilesRes] = await Promise.all([
      admin.from("cadre_registry").select(REGISTRY_SELECT),
      admin
        .from("profiles")
        .select("id, nim, account_status, cadre_status, cadre_level, member_id"),
    ]);

    if (existingRegRes.error) {
      throwMappedDbError(existingRegRes.error, {
        defaultMessage: "Gagal memeriksa data Database Kader yang ada",
      });
    }
    if (existingProfilesRes.error) {
      throwMappedDbError(existingProfilesRes.error, {
        defaultMessage: "Gagal memeriksa pencocokan NIM pada profil akun",
      });
    }

    const existingRegByNimLower = new Map<string, RegistryRow>();
    const existingNimLowerSet = new Set<string>();
    for (const row of (existingRegRes.data ?? []) as RegistryRow[]) {
      const lower = row.nim.trim().toLowerCase();
      existingRegByNimLower.set(lower, row);
      existingNimLowerSet.add(lower);
    }

    // Mode 1: Fast NIM-only batch input with strict duplicate validation
    if ("nims" in parsed) {
      const rows = parsed.nims.map((nim, idx) => ({
        rowNumber: idx + 1,
        nim: nim.trim(),
      }));
      const validation = validateNimBatch(rows, existingNimLowerSet);

      if (parsed.checkOnly) {
        return apiOk({ validation }, 200);
      }

      if (parsed.strictDuplicateCheck && !validation.valid) {
        return apiOk(
          {
            saved: false,
            validation,
          },
          200,
        );
      }

      if (validation.cleanNims.length === 0) {
        throw new ApiError(
          400,
          "Tidak ada NIM valid yang dapat disimpan",
          "NO_VALID_NIMS",
        );
      }

      const profileByNimLower = new Map<string, ProfileMatchCandidate>();
      for (const prof of (existingProfilesRes.data ?? []) as Array<{
        id: string;
        nim: string | null;
        account_status?: AccountStatus;
        cadre_status: CadreStatus;
        cadre_level?: number | null;
        member_id?: string | null;
      }>) {
        if (prof.nim && prof.nim.trim().length > 0) {
          profileByNimLower.set(prof.nim.trim().toLowerCase(), {
            id: prof.id,
            nim: prof.nim,
            account_status: prof.account_status ?? "active",
            cadre_status: prof.cadre_status,
            cadre_level: prof.cadre_level ?? null,
            member_id: prof.member_id ?? null,
          });
        }
      }

      const nowIso = new Date().toISOString();
      const savedRows: RegistryRow[] = [];
      let matchedProfilesCount = 0;
      let autoVerifiedCount = 0;
      let flaggedPendingCount = 0;

      for (const cleanNim of validation.cleanNims) {
        const lower = cleanNim.toLowerCase();
        const matchedProfile = profileByNimLower.get(lower) ?? null;

        const { data: inserted, error: insertErr } = await admin
          .from("cadre_registry")
          .insert({
            nim: cleanNim,
            name: null,
            matched_profile_id: matchedProfile?.id ?? null,
            imported_by: auth.userId,
            imported_at: nowIso,
          })
          .select(REGISTRY_SELECT)
          .single();

        if (insertErr || !inserted) {
          throwMappedDbError(insertErr, {
            defaultMessage: `Gagal menyimpan NIM ${cleanNim}`,
            conflictMessage: `NIM ${cleanNim} sudah terdaftar di Database Kader`,
          });
        }
        savedRows.push(inserted as RegistryRow);

        if (matchedProfile) {
          matchedProfilesCount += 1;
          const syncResult = await syncProfileWithCadreRegistry(
            admin,
            matchedProfile,
            cleanNim,
          );
          if (syncResult.outcome === "auto_verified") autoVerifiedCount += 1;
          if (syncResult.outcome === "flagged_pending") flaggedPendingCount += 1;
        }
      }

      const actorName = await resolveActorName(admin, auth.userId, auth.email);

      await recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "IMPORT_CADRE_REGISTRY",
        resourceType: "CadreRegistry",
        resourceId:
          savedRows.length === 1 ? savedRows[0].id : `bulk:${savedRows.length}`,
        beforeState: null,
        afterState: {
          imported_count: savedRows.length,
          matched_profiles_count: matchedProfilesCount,
          auto_verified_count: autoVerifiedCount,
          flagged_pending_count: flaggedPendingCount,
          nims: savedRows.map((r) => r.nim),
        },
      });

      await recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "menambahkan NIM kader ke Database Kader",
        target:
          savedRows.length === 1
            ? `NIM ${savedRows[0].nim}`
            : `${savedRows.length} NIM kader`,
        module: "Database Kader",
      });

      return apiOk(
        {
          saved: true,
          validation,
          entries: savedRows.map((row) => mapRegistryRow(row)),
          matchedProfilesCount,
          autoVerifiedCount,
          flaggedPendingCount,
        },
        201,
      );
    }

    // Mode 2: Backwards-compatible structured entries ({ entries: [...] } or single entry)
    const rawEntries = "entries" in parsed ? parsed.entries : [parsed];
    const dedupedByNim = new Map<
      string,
      {
        nim: string;
        name: string | null;
        study_program: string | null;
        batch_year: string | null;
        cohort_label: string | null;
        preset_member_id: string | null;
      }
    >();

    for (const item of rawEntries) {
      const cleanNim = item.nim.trim();
      const preset = item.preset_member_id ?? item.member_id ?? null;
      dedupedByNim.set(cleanNim.toLowerCase(), {
        nim: cleanNim,
        name: item.name ?? null,
        study_program: item.study_program ?? null,
        batch_year: item.batch_year ?? null,
        cohort_label: item.cohort_label ?? null,
        preset_member_id: preset,
      });
    }

    const profileByNimLower = new Map<string, ProfileMatchCandidate>();
    for (const prof of (existingProfilesRes.data ?? []) as Array<{
      id: string;
      nim: string | null;
      account_status?: AccountStatus;
      cadre_status: CadreStatus;
      cadre_level?: number | null;
      member_id?: string | null;
    }>) {
      if (prof.nim && prof.nim.trim().length > 0) {
        profileByNimLower.set(prof.nim.trim().toLowerCase(), {
          id: prof.id,
          nim: prof.nim,
          account_status: prof.account_status ?? "active",
          cadre_status: prof.cadre_status,
          cadre_level: prof.cadre_level ?? null,
          member_id: prof.member_id ?? null,
        });
      }
    }

    const nowIso = new Date().toISOString();
    const savedRows: RegistryRow[] = [];
    let matchedProfilesCount = 0;
    let autoVerifiedCount = 0;
    let flaggedPendingCount = 0;

    for (const [nimLower, entry] of dedupedByNim.entries()) {
      const matchedProfile = profileByNimLower.get(nimLower) ?? null;
      const existing = existingRegByNimLower.get(nimLower);
      const payload = {
        nim: entry.nim,
        name: entry.name,
        study_program: entry.study_program,
        batch_year: entry.batch_year,
        cohort_label: entry.cohort_label,
        preset_member_id: entry.preset_member_id,
        matched_profile_id:
          matchedProfile?.id ?? existing?.matched_profile_id ?? null,
        imported_by: auth.userId,
        imported_at: nowIso,
      };

      if (existing) {
        const { data: updated, error: updateErr } = await admin
          .from("cadre_registry")
          .update(payload)
          .eq("id", existing.id)
          .select(REGISTRY_SELECT)
          .single();

        if (updateErr || !updated) {
          throwMappedDbError(updateErr, {
            defaultMessage: `Gagal memperbarui registry NIM ${entry.nim}`,
          });
        }
        savedRows.push(updated as RegistryRow);
      } else {
        const { data: inserted, error: insertErr } = await admin
          .from("cadre_registry")
          .insert(payload)
          .select(REGISTRY_SELECT)
          .single();

        if (insertErr || !inserted) {
          throwMappedDbError(insertErr, {
            defaultMessage: `Gagal menyimpan registry NIM ${entry.nim}`,
            conflictMessage: `NIM ${entry.nim} sudah terdaftar di registry kader`,
          });
        }
        savedRows.push(inserted as RegistryRow);
      }

      if (matchedProfile) {
        matchedProfilesCount += 1;
        const syncResult = await syncProfileWithCadreRegistry(
          admin,
          matchedProfile,
          entry.nim,
          entry.preset_member_id,
        );
        if (syncResult.outcome === "auto_verified") autoVerifiedCount += 1;
        if (syncResult.outcome === "flagged_pending") flaggedPendingCount += 1;
      }
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "IMPORT_CADRE_REGISTRY",
      resourceType: "CadreRegistry",
      resourceId:
        savedRows.length === 1 ? savedRows[0].id : `bulk:${savedRows.length}`,
      beforeState: null,
      afterState: {
        imported_count: savedRows.length,
        matched_profiles_count: matchedProfilesCount,
        auto_verified_count: autoVerifiedCount,
        flagged_pending_count: flaggedPendingCount,
        nims: savedRows.map((r) => r.nim),
      },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mengimpor NIM kader resmi ke Database Kader",
      target:
        savedRows.length === 1
          ? `NIM ${savedRows[0].nim}`
          : `${savedRows.length} NIM resmi kader`,
      module: "Database Kader",
    });

    return apiOk(
      {
        entries: savedRows.map((row) => mapRegistryRow(row)),
        matchedProfilesCount,
        autoVerifiedCount,
        flaggedPendingCount,
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
