import { z } from "zod";
import {
  nullableTrimmed,
  optionalNullableId,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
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

const addRosterSchema = z
  .object({
    user_id: optionalNullableId,
    name: z.string().trim().min(2).max(150),
    nim: nullableTrimmed(40).optional(),
    role_title: z.string().trim().min(2).max(120),
    access_level: z.enum(ROSTER_ACCESS_LEVELS).optional().default("Member"),
    is_cadre: z.boolean().optional().default(false),
  })
  .strict();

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
      .select("id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at")
      .eq("project_id", id)
      .order("joined_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar panitia proker" });
    }

    return apiOk({ roster: data ?? [] });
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
    const parsed = addRosterSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    const { data: inserted, error } = await admin
      .from("project_roster")
      .insert({
        project_id: project.id,
        user_id: parsed.user_id ?? null,
        name: parsed.name,
        nim: parsed.nim ?? null,
        role_title: parsed.role_title,
        access_level: parsed.access_level,
        is_cadre: parsed.is_cadre,
        status: "active",
      })
      .select("id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at")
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
