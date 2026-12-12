import { z } from "zod";
import {
  fetchCabinetOrThrow,
  parseOptionalJsonBody,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const archiveBodySchema = z
  .object({
    confirmation: z.string().trim().optional(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id } = await context.params;
    const rawBody = await parseOptionalJsonBody(request);
    const parsed = archiveBodySchema.parse(rawBody);

    if (
      parsed.confirmation !== undefined &&
      parsed.confirmation !== "ARSIPKAN"
    ) {
      throw new ApiError(
        400,
        "Konfirmasi pengarsipan tidak valid. Ketik ARSIPKAN untuk melanjutkan.",
        "INVALID_CONFIRMATION",
      );
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await fetchCabinetOrThrow(admin, id);

    if (cabinet.status === "archived") {
      throw new ApiError(
        409,
        "Kabinet ini sudah berstatus arsip",
        "CABINET_ALREADY_ARCHIVED",
      );
    }

    const { data: rpcResult, error: rpcError } = await admin.rpc(
      "archive_cabinet_cascade",
      {
        p_cabinet_id: cabinet.id,
        p_actor_id: auth.userId,
      },
    );

    if (rpcError) {
      const msg = rpcError.message ?? "";
      if (/already archived/i.test(msg)) {
        throw new ApiError(
          409,
          "Kabinet ini sudah berstatus arsip",
          "CABINET_ALREADY_ARCHIVED",
        );
      }
      if (/not found/i.test(msg)) {
        throw new ApiError(404, "Kabinet tidak ditemukan", "CABINET_NOT_FOUND");
      }
      if (/Only an active System Admin/i.test(msg)) {
        throw new ApiError(
          403,
          "FORBIDDEN: Hanya Admin Sistem aktif yang dapat mengarsipkan kabinet",
          "FORBIDDEN",
        );
      }
      throwMappedDbError(rpcError, {
        defaultMessage: "Gagal mengarsipkan kabinet",
      });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "ARCHIVE_CABINET",
      resourceType: "Cabinet",
      resourceId: cabinet.id,
      beforeState: { status: cabinet.status },
      afterState: rpcResult,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mengarsipkan periode kabinet",
      target: cabinet.name,
      module: "Arsip Kabinet",
    });

    return apiOk({ result: rpcResult });
  } catch (error) {
    return apiError(error);
  }
}
