import { z } from "zod";
import {
  sortProjectRosterByHierarchy,
  validateRosterImportBatch,
} from "@/lib/project-roster";
import {
  nullableTrimmed,
  optionalNullableId,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertCanManageProjectOperations,
  assertCanReadProject,
  assertProjectWritable,
  fetchProjectOrThrow,
  resolveActorName,
  ROSTER_ACCESS_LEVELS,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const singleRosterSchema = z
  .object({
    user_id: optionalNullableId,
    name: z.string().trim().min(2).max(150),
    nim: nullableTrimmed(40).optional(),
    role_title: z.string().trim().min(2).max(120),
    access_level: z.enum(ROSTER_ACCESS_LEVELS).optional().default("Member"),
    is_cadre: z.boolean().optional().default(false),
  })
  .strict();

const batchRosterSchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            name: z.string().trim(),
            nim: z.string().trim(),
            role_title: z.string().trim(),
          })
          .strict(),
      )
      .min(1, "Minimal 1 anggota wajib disertakan")
      .max(500, "Maksimal 500 anggota per batch"),
    strictDuplicateCheck: z.boolean().optional().default(true),
    checkOnly: z.boolean().optional().default(false),
  })
  .strict();

const postRosterBodySchema = z.union([batchRosterSchema, singleRosterSchema]);

const ROSTER_SELECT =
  "id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const project = await fetchProjectOrThrow(admin, id);
    assertCanReadProject(auth.perms, project);

    const { data, error } = await admin
      .from("project_roster")
      .select(ROSTER_SELECT)
      .eq("project_id", id)
      .order("joined_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar panitia proker" });
    }

    const sorted = sortProjectRosterByHierarchy(
      (data ?? []) as Array<{
        id: string;
        project_id: string;
        user_id: string | null;
        name: string;
        nim: string | null;
        role_title: string;
        access_level: string;
        is_cadre: boolean;
        status: string;
        joined_at: string;
        ended_at: string | null;
      }>,
    );

    return apiOk({ roster: sorted });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    const parsed = postRosterBodySchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    // Fetch existing NIMs on this project's roster for duplicate protection
    const { data: existingRosterRows, error: existingRosterErr } = await admin
      .from("project_roster")
      .select("nim")
      .eq("project_id", project.id);

    if (existingRosterErr) {
      throwMappedDbError(existingRosterErr, {
        defaultMessage: "Gagal memeriksa daftar NIM roster proker",
      });
    }

    const existingNimLowerSet = new Set<string>();
    for (const row of (existingRosterRows ?? []) as Array<{ nim: string | null }>) {
      if (row.nim && row.nim.trim().length > 0) {
        existingNimLowerSet.add(row.nim.trim().toLowerCase());
      }
    }

    // Batch import mode (Manual batch or Excel upload)
    if ("entries" in parsed) {
      const validation = validateRosterImportBatch(
        parsed.entries.map((item, idx) => ({
          rowNumber: idx + 1,
          name: item.name,
          nim: item.nim,
          role_title: item.role_title,
        })),
        existingNimLowerSet,
      );

      if (parsed.checkOnly) {
        return apiOk({ validation }, 200);
      }

      if (parsed.strictDuplicateCheck && !validation.valid) {
        return apiOk({ saved: false, validation }, 200);
      }

      if (validation.cleanEntries.length === 0) {
        throw new ApiError(
          400,
          "Tidak ada anggota valid yang dapat ditambahkan ke roster",
          "NO_VALID_ROSTER_ENTRIES",
        );
      }

      const { data: profileRows } = await admin
        .from("profiles")
        .select("id, nim, cadre_status");
      const profileByNimLower = new Map<
        string,
        { id: string; cadre_status: string }
      >();
      for (const prof of (profileRows ?? []) as Array<{
        id: string;
        nim: string | null;
        cadre_status: string;
      }>) {
        if (prof.nim && prof.nim.trim().length > 0) {
          profileByNimLower.set(prof.nim.trim().toLowerCase(), {
            id: prof.id,
            cadre_status: prof.cadre_status,
          });
        }
      }

      const rowsToInsert = validation.cleanEntries.map((entry) => {
        const matchedProfile = profileByNimLower.get(entry.nim.trim().toLowerCase());
        return {
          project_id: project.id,
          user_id: matchedProfile?.id ?? null,
          name: entry.name,
          nim: entry.nim,
          role_title: entry.role_title,
          access_level: "Member" as const,
          is_cadre: matchedProfile?.cadre_status === "verified",
          status: "active" as const,
        };
      });

      const { data: insertedRows, error: insertErr } = await admin
        .from("project_roster")
        .insert(rowsToInsert)
        .select(ROSTER_SELECT);

      if (insertErr || !insertedRows) {
        throwMappedDbError(insertErr, {
          defaultMessage: "Gagal menyimpan batch anggota kepanitiaan",
        });
      }

      const actorName = await resolveActorName(admin, auth.userId, auth.email);
      await recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "menambahkan panitia proker",
        target: `${insertedRows.length} anggota roster - ${project.name}`,
        module: "Workspace & Proker",
      });

      return apiOk(
        {
          saved: true,
          validation,
          members: insertedRows,
        },
        201,
      );
    }

    // Single member add mode
    const cleanNim = parsed.nim?.trim() || null;
    if (cleanNim && existingNimLowerSet.has(cleanNim.toLowerCase())) {
      throw new ApiError(
        409,
        `NIM ${cleanNim} sudah terdaftar pada roster panitia proker ini`,
        "DUPLICATE_ROSTER_NIM",
      );
    }

    let resolvedUserId = parsed.user_id ?? null;
    let resolvedIsCadre = parsed.is_cadre;

    if (!resolvedUserId && cleanNim) {
      const { data: matchedProfile } = await admin
        .from("profiles")
        .select("id, nim, cadre_status")
        .ilike("nim", cleanNim.replace(/[\\%_]/g, "\\$&"))
        .limit(1)
        .maybeSingle();
      if (matchedProfile) {
        const mp = matchedProfile as { id: string; cadre_status: string };
        resolvedUserId = mp.id;
        resolvedIsCadre = mp.cadre_status === "verified";
      }
    }

    const { data: inserted, error } = await admin
      .from("project_roster")
      .insert({
        project_id: project.id,
        user_id: resolvedUserId,
        name: parsed.name,
        nim: cleanNim,
        role_title: parsed.role_title,
        access_level: parsed.access_level,
        is_cadre: resolvedIsCadre,
        status: "active",
      })
      .select(ROSTER_SELECT)
      .single();

    if (error || !inserted) {
      throwMappedDbError(error, { defaultMessage: "Gagal menambahkan anggota kepanitiaan" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan panitia proker",
      target: `${parsed.name} (${parsed.role_title}) - ${project.name}`,
      module: "Workspace & Proker",
    });

    return apiOk({ member: inserted }, 201);
  } catch (error) {
    return apiError(error);
  }
}
