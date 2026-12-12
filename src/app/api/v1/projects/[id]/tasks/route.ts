import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import {
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertCanManageProjectOperations,
  assertCanReadProject,
  assertProjectWritable,
  fetchProjectOrThrow,
  TASK_STATUSES,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createTaskSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(2000).optional().default(""),
    status: z.enum(TASK_STATUSES).optional().default("To Do"),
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
      .from("project_tasks")
      .select("id, project_id, title, description, status, created_by, created_at, updated_at")
      .eq("project_id", id)
      .order("created_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar tugas proker" });
    }

    return apiOk({ tasks: data ?? [] });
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
    const parsed = createTaskSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    const { data, error } = await admin
      .from("project_tasks")
      .insert({
        project_id: project.id,
        title: parsed.title,
        description: parsed.description,
        status: parsed.status,
        created_by: auth.userId,
      })
      .select("id, project_id, title, description, status, created_by, created_at, updated_at")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menambahkan tugas baru" });
    }

    return apiOk({ task: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
