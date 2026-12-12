import { z } from "zod";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertIsProjectOwnerKakom,
  assertProjectWritable,
  computeProjectClosureReadiness,
  resolveActorName,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const archiveProjectSchema = z
  .object({
    confirmation: z.literal("ARSIPKAN"),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    archiveProjectSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertIsProjectOwnerKakom(auth.perms, project);

    const readiness = await computeProjectClosureReadiness(admin, project.id);
    if (!readiness.ready) {
      throw new ApiError(
        409,
        `Program kerja belum memenuhi syarat penutupan: ${readiness.blockers.join("; ")}`,
        "PROJECT_ARCHIVE_BLOCKED",
        readiness,
      );
    }

    const { data: rpcResult, error: rpcError } = await admin.rpc(
      "archive_project_if_ready",
      {
        p_project_id: project.id,
        p_actor_id: auth.userId,
      },
    );

    if (rpcError) {
      throw new ApiError(
        409,
        rpcError.message || "Gagal mengarsipkan program kerja",
        "PROJECT_ARCHIVE_FAILED",
      );
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "ARCHIVE_PROJECT",
      resourceType: "Project",
      resourceId: project.id,
      beforeState: { operational_status: project.operational_status },
      afterState: rpcResult ?? { operational_status: "archived" },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menutup dan mengarsipkan program kerja",
      target: project.name,
      module: "Workspace & Proker",
    });

    return apiOk({
      archived: true,
      result: rpcResult,
      warnings: readiness.warnings,
    });
  } catch (error) {
    return apiError(error);
  }
}
