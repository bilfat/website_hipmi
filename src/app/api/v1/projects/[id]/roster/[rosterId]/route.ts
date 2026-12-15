import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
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
  ROSTER_ACCESS_LEVELS,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const updateRosterSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    nim: nullableTrimmed(40).optional(),
    role_title: z.string().trim().min(2).max(120).optional(),
    access_level: z.enum(ROSTER_ACCESS_LEVELS).optional(),
    status: z.enum(["active", "ended"]).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; rosterId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id, rosterId } = await context.params;
    const parsed = updateRosterSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    const patch: Record<string, unknown> = {};
    if (parsed.name !== undefined) patch.name = parsed.name;
    if (parsed.nim !== undefined) {
      const cleanNim = parsed.nim?.trim() || null;
      if (cleanNim) {
        const { data: dupRows } = await admin
          .from("project_roster")
          .select("id, nim")
          .eq("project_id", project.id)
          .neq("id", rosterId);
        const dupFound = ((dupRows ?? []) as Array<{ id: string; nim: string | null }>).some(
          (row) => row.nim && row.nim.trim().toLowerCase() === cleanNim.toLowerCase(),
        );
        if (dupFound) {
          throw new ApiError(
            409,
            `NIM ${cleanNim} sudah terdaftar pada roster panitia proker ini`,
            "DUPLICATE_ROSTER_NIM",
          );
        }
      }
      patch.nim = cleanNim;
    }
    if (parsed.role_title !== undefined) patch.role_title = parsed.role_title;
    if (parsed.access_level !== undefined) patch.access_level = parsed.access_level;
    if (parsed.status !== undefined) {
      patch.status = parsed.status;
      patch.ended_at = parsed.status === "ended" ? new Date().toISOString() : null;
    }

    const { data, error } = await admin
      .from("project_roster")
      .update(patch)
      .eq("id", rosterId)
      .eq("project_id", project.id)
      .select("id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at")
      .single();

    if (error || !data) {
      throw new ApiError(404, "Anggota panitia tidak ditemukan", "ROSTER_NOT_FOUND");
    }

    return apiOk({ member: data });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; rosterId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id, rosterId } = await context.params;

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

    const { error } = await admin
      .from("project_roster")
      .delete()
      .eq("id", rosterId)
      .eq("project_id", project.id);

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal menghapus anggota panitia" });
    }

    return apiOk({ deleted: true, id: rosterId });
  } catch (error) {
    return apiError(error);
  }
}
