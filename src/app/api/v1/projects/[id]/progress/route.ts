import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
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
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createProgressSchema = z
  .object({
    stage: z.string().trim().min(2).max(120),
    achievements: z.string().trim().max(3000).optional().default(""),
    obstacles: z.string().trim().max(3000).optional().default(""),
    plans: z.string().trim().max(3000).optional().default(""),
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
      .from("project_progress_notes")
      .select("id, project_id, author_id, stage, achievements, obstacles, plans, created_at")
      .eq("project_id", id)
      .order("created_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat catatan progres" });
    }

    return apiOk({ notes: data ?? [] });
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
    const parsed = createProgressSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    const { data, error } = await admin
      .from("project_progress_notes")
      .insert({
        project_id: project.id,
        author_id: auth.userId,
        stage: parsed.stage,
        achievements: parsed.achievements,
        obstacles: parsed.obstacles,
        plans: parsed.plans,
      })
      .select("id, project_id, author_id, stage, achievements, obstacles, plans, created_at")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menambahkan catatan progres" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mencatat progres proker",
      target: `${project.name} (${parsed.stage})`,
      module: "Workspace & Proker",
    });

    return apiOk({ note: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
