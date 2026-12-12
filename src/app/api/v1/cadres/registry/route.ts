import { z } from "zod";
import {
  emptyStringToNull,
  nullableTrimmed,
  requireCadreVerifier,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { CadreStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

const REGISTRY_SELECT =
  "id, nim, name, study_program, batch_year, cohort_label, preset_member_id, matched_profile_id, imported_by, imported_at";

const registryEntryInputSchema = z
  .object({
    nim: z.string().trim().min(3, "NIM minimal 3 karakter").max(40),
    name: z.string().trim().min(2, "Nama minimal 2 karakter").max(150),
    study_program: nullableTrimmed(150).optional(),
    batch_year: nullableTrimmed(16).optional(),
    cohort_label: nullableTrimmed(80).optional(),
    preset_member_id: nullableTrimmed(80).optional(),
    member_id: nullableTrimmed(80).optional(),
  })
  .strict();

const importRegistryBodySchema = z.union([
  z
    .object({
      entries: z
        .array(registryEntryInputSchema)
        .min(1, "Minimal 1 entri NIM harus disertakan")
        .max(500),
    })
    .strict(),
  registryEntryInputSchema,
]);

interface RegistryRow {
  id: string;
  nim: string;
  name: string;
  study_program: string | null;
  batch_year: string | null;
  cohort_label: string | null;
  preset_member_id: string | null;
  matched_profile_id: string | null;
  imported_by: string | null;
  imported_at: string;
}

function mapRegistryRow(row: RegistryRow) {
  return {
    id: row.id,
    nim: row.nim,
    name: row.name,
    study_program: row.study_program ?? undefined,
    batch_year: row.batch_year ?? undefined,
    cohort_label: row.cohort_label ?? undefined,
    preset_member_id: row.preset_member_id ?? null,
    member_id: row.preset_member_id ?? undefined,
    matched_profile_id: row.matched_profile_id ?? null,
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
    const { data, error } = await admin
      .from("cadre_registry")
      .select(REGISTRY_SELECT)
      .order("imported_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar NIM resmi DPO",
      });
    }

    const entries = ((data ?? []) as RegistryRow[])
      .map(mapRegistryRow)
      .filter((entry) => {
        if (!queryFilter) return true;
        return (
          entry.nim.toLowerCase().includes(queryFilter) ||
          entry.name.toLowerCase().includes(queryFilter) ||
          (entry.cohort_label ?? "").toLowerCase().includes(queryFilter) ||
          (entry.study_program ?? "").toLowerCase().includes(queryFilter)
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
    const rawEntries = "entries" in parsed ? parsed.entries : [parsed];

    // Deduplicate case-insensitively on NIM (latest entry wins)
    const dedupedByNim = new Map<
      string,
      {
        nim: string;
        name: string;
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
        name: item.name.trim(),
        study_program: item.study_program ?? null,
        batch_year: item.batch_year ?? null,
        cohort_label: item.cohort_label ?? null,
        preset_member_id: preset,
      });
    }

    const admin = createSupabaseAdminClient();

    const [existingRegRes, existingProfilesRes] = await Promise.all([
      admin.from("cadre_registry").select(REGISTRY_SELECT),
      admin.from("profiles").select("id, nim, cadre_status"),
    ]);

    if (existingRegRes.error) {
      throwMappedDbError(existingRegRes.error, {
        defaultMessage: "Gagal memeriksa data registry kader yang ada",
      });
    }
    if (existingProfilesRes.error) {
      throwMappedDbError(existingProfilesRes.error, {
        defaultMessage: "Gagal memeriksa pencocokan NIM pada profil akun",
      });
    }

    const existingRegByNimLower = new Map<string, RegistryRow>();
    for (const row of (existingRegRes.data ?? []) as RegistryRow[]) {
      existingRegByNimLower.set(row.nim.trim().toLowerCase(), row);
    }

    const profileByNimLower = new Map<
      string,
      { id: string; nim: string; cadre_status: CadreStatus }
    >();
    for (const prof of (existingProfilesRes.data ?? []) as Array<{
      id: string;
      nim: string | null;
      cadre_status: CadreStatus;
    }>) {
      if (prof.nim && prof.nim.trim().length > 0) {
        profileByNimLower.set(prof.nim.trim().toLowerCase(), {
          id: prof.id,
          nim: prof.nim,
          cadre_status: prof.cadre_status,
        });
      }
    }

    const nowIso = new Date().toISOString();
    const savedRows: RegistryRow[] = [];
    const profileIdsToFlagPending: string[] = [];
    let matchedProfilesCount = 0;

    for (const [nimLower, entry] of dedupedByNim.entries()) {
      const matchedProfile = profileByNimLower.get(nimLower) ?? null;
      if (matchedProfile) {
        matchedProfilesCount += 1;
        if (
          matchedProfile.cadre_status === "not_verified" ||
          matchedProfile.cadre_status === "candidate"
        ) {
          profileIdsToFlagPending.push(matchedProfile.id);
        }
      }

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
    }

    if (profileIdsToFlagPending.length > 0) {
      const { error: flagErr } = await admin
        .from("profiles")
        .update({ cadre_status: "pending_verification" })
        .in("id", profileIdsToFlagPending);

      if (flagErr) {
        throwMappedDbError(flagErr, {
          defaultMessage:
            "Registry disimpan tetapi gagal memperbarui status verifikasi profil cocok",
        });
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
        flagged_pending_count: profileIdsToFlagPending.length,
        nims: savedRows.map((r) => r.nim),
      },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mengimpor NIM kader resmi ke registry DPO",
      target:
        savedRows.length === 1
          ? `${savedRows[0].name} (NIM: ${savedRows[0].nim})`
          : `${savedRows.length} NIM resmi DPO`,
      module: "Verifikasi Kader",
    });

    return apiOk(
      {
        entries: savedRows.map(mapRegistryRow),
        matchedProfilesCount,
        flaggedPendingCount: profileIdsToFlagPending.length,
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
