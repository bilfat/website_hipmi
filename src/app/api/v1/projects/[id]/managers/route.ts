import { z } from "zod";
import {
  escapeLikePattern,
  idParamSchema,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import {
  createUserNotification,
  recordActivityLog,
  recordAuditLog,
} from "@/lib/server/logging";
import { TOP_MANAGEMENT_AND_KABID_ROLES } from "@/lib/assignment-eligibility";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { BaseRole } from "@/types/domain";
import {
  assertCanReadProject,
  assertIsProjectOwnerKakom,
  assertProjectWritable,
  fetchProjectOrThrow,
  resolveActorName,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const assignManagerSchema = z
  .object({
    user_id: idParamSchema.optional(),
    nim: z.string().trim().min(3).max(40).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.user_id || d.nim), {
    message: "user_id atau nim wajib diisi",
  });

const revokeManagerSchema = z
  .object({
    manager_id: idParamSchema,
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
      .from("project_managers")
      .select("id, project_id, user_id, assigned_by, status, assigned_at, ended_at")
      .eq("project_id", id)
      .order("assigned_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat pengelola proker" });
    }

    return apiOk({ managers: data ?? [] });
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
    const parsed = assignManagerSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertIsProjectOwnerKakom(auth.perms, project);

    const q = admin
      .from("profiles")
      .select("id, name, nim, email, account_status, cadre_status");
    const { data: target, error: targetErr } = parsed.user_id
      ? await q.eq("id", parsed.user_id).maybeSingle()
      : await q.ilike("nim", escapeLikePattern(parsed.nim ?? "")).limit(1).maybeSingle();

    if (targetErr || !target) {
      throw new ApiError(404, "Kader target tidak ditemukan", "USER_NOT_FOUND");
    }

    const u = target as {
      id: string;
      name: string;
      nim: string | null;
      email: string;
      account_status: string;
      cadre_status: string;
    };

    if (u.account_status !== "active" || u.cadre_status !== "verified") {
      throw new ApiError(
        400,
        "Pengelola Proker wajib Kader Terverifikasi dengan akun aktif",
        "CADRE_NOT_VERIFIED",
      );
    }

    const { data: activeCabinetRoles, error: rolesErr } = await admin
      .from("cabinet_assignments")
      .select("base_role")
      .eq("user_id", u.id)
      .eq("cabinet_id", project.cabinet_id)
      .eq("status", "active");

    if (rolesErr) {
      throwMappedDbError(rolesErr, {
        defaultMessage: "Gagal memeriksa jabatan kader target",
      });
    }

    const hasRestrictedRole = ((activeCabinetRoles ?? []) as Array<{ base_role: BaseRole }>).some(
      (a) => TOP_MANAGEMENT_AND_KABID_ROLES.has(a.base_role),
    );
    if (hasRestrictedRole) {
      throw new ApiError(
        409,
        "Top Management dan Kepala Bidang tidak dapat ditunjuk sebagai Pengelola Proker",
        "ROLE_CONFLICT",
      );
    }

    const { data: inserted, error: insertErr } = await admin
      .from("project_managers")
      .insert({
        project_id: project.id,
        user_id: u.id,
        assigned_by: auth.userId,
        status: "active",
      })
      .select("id, project_id, user_id, assigned_by, status, assigned_at, ended_at")
      .single();

    if (insertErr || !inserted) {
      throwMappedDbError(insertErr, {
        defaultMessage: "Gagal menunjuk pengelola proker",
        conflictMessage: "Kader tersebut sudah aktif sebagai pengelola proker ini",
        conflictCode: "MANAGER_ALREADY_ACTIVE",
      });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await createUserNotification({
      userId: u.id,
      category: "system",
      title: `Penugasan Pengelola Proker: ${project.name}`,
      message: `Anda ditunjuk sebagai Pengelola Program Kerja ${project.name}.`,
      sourceRoute: `/workspace/projects/${project.id}`,
    });

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "ASSIGN_PROJECT_MANAGER",
      resourceType: "ProjectManager",
      resourceId: (inserted as { id: string }).id,
      beforeState: null,
      afterState: inserted,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menunjuk pengelola proker",
      target: `${u.name} -> ${project.name}`,
      module: "Workspace & Proker",
    });

    return apiOk({ manager: inserted }, 201);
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
    const parsed = revokeManagerSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertIsProjectOwnerKakom(auth.perms, project);

    const { data: updated, error } = await admin
      .from("project_managers")
      .update({ status: "revoked", ended_at: new Date().toISOString() })
      .eq("id", parsed.manager_id)
      .eq("project_id", project.id)
      .eq("status", "active")
      .select("id, project_id, user_id, assigned_by, status, assigned_at, ended_at")
      .single();

    if (error || !updated) {
      throw new ApiError(404, "Penugasan pengelola aktif tidak ditemukan", "NOT_FOUND");
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "REVOKE_PROJECT_MANAGER",
      resourceType: "ProjectManager",
      resourceId: parsed.manager_id,
      beforeState: { status: "active" },
      afterState: updated,
    });

    return apiOk({ manager: updated });
  } catch (error) {
    return apiError(error);
  }
}
