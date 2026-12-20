import { z } from "zod";
import {
  assertSafePublicObjectKey,
  nullableTrimmed,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertCanManageProjectOperations,
  assertCanReadProject,
  assertProjectWritable,
  fetchProjectOrThrow,
  mapProjectRow,
  PROJECT_OPERATIONAL_STATUSES,
  PROJECT_PUBLICATION_STATUSES,
  PROJECT_SELECT,
  resolveActorName,
  type ProjectDbRow,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const updateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    purpose: z.string().trim().max(2000).optional(),
    description: z.string().trim().max(4000).optional(),
    start_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    main_event_date: nullableTrimmed(20).optional(),
    target_date: nullableTrimmed(20).optional(),
    hide_main_event_date_public: z.boolean().optional(),
    location: z.string().trim().max(300).optional(),
    logo_key: nullableTrimmed(300).optional(),
    cover_key: nullableTrimmed(300).optional(),
    tag: nullableTrimmed(100).optional(),
    operational_status: z
      .enum(PROJECT_OPERATIONAL_STATUSES)
      .exclude(["archived"])
      .optional(),
    publication_status: z.enum(PROJECT_PUBLICATION_STATUSES).optional(),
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

    const [managersRes, rosterRes, progressRes, tasksRes] = await Promise.all([
      admin
        .from("project_managers")
        .select("id, project_id, user_id, assigned_by, status, assigned_at, ended_at")
        .eq("project_id", id)
        .order("assigned_at", { ascending: false }),
      admin
        .from("project_roster")
        .select("id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at")
        .eq("project_id", id)
        .order("joined_at", { ascending: false }),
      admin
        .from("project_progress_notes")
        .select("id, project_id, author_id, stage, achievements, obstacles, plans, created_at")
        .eq("project_id", id)
        .order("created_at", { ascending: false }),
      admin
        .from("project_tasks")
        .select("id, project_id, title, description, status, created_by, created_at, updated_at")
        .eq("project_id", id)
        .order("created_at", { ascending: false }),
    ]);

    return apiOk({
      project: mapProjectRow(project),
      managers: managersRes.data ?? [],
      roster: rosterRes.data ?? [],
      progress_notes: progressRes.data ?? [],
      tasks: tasksRes.data ?? [],
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    const rawBody = await parseJsonBody(request);
    const parsed = updateProjectSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const existing = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, existing);

    const patch: Record<string, unknown> = {};
    if (parsed.name !== undefined) patch.name = parsed.name;
    if (parsed.purpose !== undefined) patch.purpose = parsed.purpose;
    if (parsed.description !== undefined) patch.description = parsed.description;
    if (parsed.start_date !== undefined) patch.start_date = parsed.start_date;
    if (parsed.main_event_date !== undefined) patch.main_event_date = parsed.main_event_date;
    if (parsed.target_date !== undefined) patch.target_date = parsed.target_date;
    if (parsed.hide_main_event_date_public !== undefined) {
      patch.hide_main_event_date_public = parsed.hide_main_event_date_public;
    }
    if (parsed.location !== undefined) patch.location = parsed.location;
    if (parsed.tag !== undefined) patch.tag = parsed.tag;
    if (parsed.operational_status !== undefined) {
      patch.operational_status = parsed.operational_status;
    }
    if (parsed.publication_status !== undefined) {
      patch.publication_status = parsed.publication_status;
    }
    if (parsed.logo_key !== undefined) {
      patch.logo_key = parsed.logo_key
        ? assertSafePublicObjectKey(parsed.logo_key, "logo_key")
        : null;
    }
    if (parsed.cover_key !== undefined) {
      patch.cover_key = parsed.cover_key
        ? assertSafePublicObjectKey(parsed.cover_key, "cover_key")
        : null;
    }

    const { data: updated, error: updateErr } = await admin
      .from("projects")
      .update(patch)
      .eq("id", existing.id)
      .select(PROJECT_SELECT)
      .single();

    if (updateErr || !updated) {
      throwMappedDbError(updateErr, { defaultMessage: "Gagal memperbarui program kerja" });
    }

    if (parsed.logo_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: existing.logo_key,
        newKey: (patch.logo_key as string | null | undefined) ?? null,
      });
    }
    if (parsed.cover_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: existing.cover_key,
        newKey: (patch.cover_key as string | null | undefined) ?? null,
      });
    }

    const row = updated as ProjectDbRow;
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await Promise.all([
      recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "UPDATE_PROJECT",
        resourceType: "Project",
        resourceId: row.id,
        beforeState: existing,
        afterState: row,
      }),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "memperbarui program kerja",
        target: row.name,
        module: "Workspace & Proker",
      }),
    ]);

    return apiOk({ project: mapProjectRow(row) });
  } catch (error) {
    return apiError(error);
  }
}
