import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertCanManageProjectOperations,
  assertProjectWritable,
  TASK_STATUSES,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const updateTaskSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    status: z.enum(TASK_STATUSES).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; taskId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id, taskId } = await context.params;
    const parsed = updateTaskSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    const patch: Record<string, unknown> = {};
    if (parsed.title !== undefined) patch.title = parsed.title;
    if (parsed.description !== undefined) patch.description = parsed.description;
    if (parsed.status !== undefined) patch.status = parsed.status;

    const { data, error } = await admin
      .from("project_tasks")
      .update(patch)
      .eq("id", taskId)
      .eq("project_id", project.id)
      .select("id, project_id, title, description, status, created_by, created_at, updated_at")
      .single();

    if (error || !data) {
      throw new ApiError(404, "Tugas tidak ditemukan", "TASK_NOT_FOUND");
    }

    return apiOk({ task: data });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; taskId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id, taskId } = await context.params;

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    const { error } = await admin
      .from("project_tasks")
      .delete()
      .eq("id", taskId)
      .eq("project_id", project.id);

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal menghapus tugas" });
    }

    return apiOk({ deleted: true, id: taskId });
  } catch (error) {
    return apiError(error);
  }
}
