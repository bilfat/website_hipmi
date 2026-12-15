import { z } from "zod";
import {
  assertCabinetActive,
  assertValidId,
  isoDateSchema,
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
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const patchActivitySchema = z
  .object({
    activity_name: z.string().trim().min(2).max(200).optional(),
    activity_date: isoDateSchema.optional(),
  })
  .strict();

function assertCanManageActivity(
  perms: {
    isSystemAdmin: boolean;
    isTopManagement: boolean;
    isSekum: boolean;
    managedProjectIds: string[];
    managedCompartmentIds: string[];
    managedFieldIds: string[];
  },
  row: {
    created_by: string;
    project_id: string | null;
    compartment_id: string | null;
    field_id: string | null;
  },
  userId: string,
): void {
  const allowed =
    perms.isSystemAdmin ||
    perms.isTopManagement ||
    perms.isSekum ||
    row.created_by === userId ||
    (row.project_id ? perms.managedProjectIds.includes(row.project_id) : false) ||
    (row.compartment_id
      ? perms.managedCompartmentIds.includes(row.compartment_id)
      : false) ||
    (row.field_id ? perms.managedFieldIds.includes(row.field_id) : false);
  if (!allowed) {
    throw new ApiError(403, "Anda tidak berwenang mengubah kegiatan ini", "FORBIDDEN");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Activity ID");
    const parsed = patchActivitySchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("correspondence_activities")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Kegiatan persuratan tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      created_by: string;
      project_id: string | null;
      compartment_id: string | null;
      field_id: string | null;
      activity_name: string;
      activity_date: string;
    };

    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);
    assertCanManageActivity(auth.perms, row, auth.userId);

    const patch: Record<string, unknown> = {};
    if (parsed.activity_name !== undefined) patch.activity_name = parsed.activity_name;
    if (parsed.activity_date !== undefined) patch.activity_date = parsed.activity_date;

    const { data: updated, error } =
      Object.keys(patch).length > 0
        ? await admin
            .from("correspondence_activities")
            .update(patch)
            .eq("id", id)
            .select("*")
            .single()
        : { data: existing, error: null };

    if (error || !updated) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui kegiatan" });
    }

    if (parsed.activity_name && parsed.activity_name !== row.activity_name) {
      await admin
        .from("correspondence_requests")
        .update({ event_name: parsed.activity_name })
        .eq("activity_id", id);
    }

    return apiOk({ activity: updated });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Activity ID");

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("correspondence_activities")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Kegiatan persuratan tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      created_by: string;
      project_id: string | null;
      compartment_id: string | null;
      field_id: string | null;
      activity_name: string;
    };

    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);
    assertCanManageActivity(auth.perms, row, auth.userId);

    const { data: lockedDocs } = await admin
      .from("correspondence_requests")
      .select("id, status")
      .eq("activity_id", id)
      .in("status", ["approved", "issued", "completed"]);

    if ((lockedDocs ?? []).length > 0) {
      throw new ApiError(
        409,
        "Kegiatan yang sudah memiliki surat berstatus Selesai/Disetujui tidak dapat dihapus",
        "ACTIVITY_LOCKED",
      );
    }

    const { error } = await admin
      .from("correspondence_activities")
      .delete()
      .eq("id", id);

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal menghapus kegiatan" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menghapus agenda surat kegiatan",
      target: row.activity_name,
      module: "Persuratan",
      projectId: row.project_id,
    });

    return apiOk({ deletedId: id });
  } catch (error) {
    return apiError(error);
  }
}
