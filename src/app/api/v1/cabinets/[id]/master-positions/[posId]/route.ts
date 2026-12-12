import { z } from "zod";
import {
  ALL_STRUCTURAL_ROLES,
  assertCabinetActive,
  assertValidId,
  fetchCabinetOrThrow,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const MASTER_POSITION_SELECT =
  "id, cabinet_id, title, base_role, level, description, created_at";

const patchMasterPositionSchema = z
  .object({
    title: z.string().trim().min(2).max(150).optional(),
    base_role: z.enum(ALL_STRUCTURAL_ROLES).optional(),
    level: z.enum(["BPH", "Bidang", "Kompartemen", "Staff"]).optional(),
    description: z.string().trim().max(1000).optional(),
  })
  .strict();

async function fetchPositionInCabinetOrThrow(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  cabinetId: string,
  posId: string,
) {
  assertValidId(posId, "Master Position ID");
  await fetchCabinetOrThrow(admin, cabinetId);

  const { data, error } = await admin
    .from("master_positions")
    .select(MASTER_POSITION_SELECT)
    .eq("id", posId)
    .eq("cabinet_id", cabinetId)
    .maybeSingle();

  if (error) {
    throwMappedDbError(error, {
      defaultMessage: "Gagal memuat data master jabatan",
      treatInvalidUuidAsNotFound: true,
      notFoundMessage: "Master jabatan tidak ditemukan",
    });
  }
  if (!data) {
    throw new ApiError(
      404,
      "Master jabatan tidak ditemukan pada kabinet ini",
      "MASTER_POSITION_NOT_FOUND",
    );
  }
  return data as {
    id: string;
    cabinet_id: string;
    title: string;
    base_role: string;
    level: string;
    description: string;
  };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; posId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id, posId } = await context.params;
    const rawBody = await parseJsonBody(request);
    const parsed = patchMasterPositionSchema.parse(rawBody);

    const updates: Record<string, unknown> = {};
    if (parsed.title !== undefined) updates.title = parsed.title;
    if (parsed.base_role !== undefined) updates.base_role = parsed.base_role;
    if (parsed.level !== undefined) updates.level = parsed.level;
    if (parsed.description !== undefined) {
      updates.description = parsed.description;
    }

    if (Object.keys(updates).length === 0) {
      throw new ApiError(
        400,
        "Minimal satu kolom master jabatan harus disertakan untuk diperbarui",
        "EMPTY_UPDATE",
      );
    }

    const admin = createSupabaseAdminClient();
    const existing = await fetchPositionInCabinetOrThrow(admin, id, posId);
    await assertCabinetActive(admin, existing.cabinet_id);

    const { data: updated, error: updateError } = await admin
      .from("master_positions")
      .update(updates)
      .eq("id", existing.id)
      .eq("cabinet_id", existing.cabinet_id)
      .select(MASTER_POSITION_SELECT)
      .single();

    if (updateError || !updated) {
      throwMappedDbError(updateError, {
        defaultMessage: "Gagal memperbarui master jabatan",
        conflictMessage: "Nama jabatan sudah digunakan pada kabinet ini",
        conflictCode: "MASTER_POSITION_EXISTS",
      });
    }

    const updatedRow = updated as { id: string; title: string };
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_MASTER_POSITION",
      resourceType: "MasterPosition",
      resourceId: existing.id,
      beforeState: existing,
      afterState: updatedRow,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui master jabatan",
      target: updatedRow.title,
      module: "Struktur Organisasi",
    });

    return apiOk({ position: updatedRow });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; posId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id, posId } = await context.params;
    const admin = createSupabaseAdminClient();
    const existing = await fetchPositionInCabinetOrThrow(admin, id, posId);
    await assertCabinetActive(admin, existing.cabinet_id);

    const { error: deleteError } = await admin
      .from("master_positions")
      .delete()
      .eq("id", existing.id)
      .eq("cabinet_id", existing.cabinet_id);

    if (deleteError) {
      throwMappedDbError(deleteError, {
        defaultMessage: "Gagal menghapus master jabatan",
        inUseMessage:
          "Master jabatan masih digunakan oleh penugasan kabinet dan tidak dapat dihapus",
        inUseCode: "MASTER_POSITION_IN_USE",
      });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "DELETE_MASTER_POSITION",
      resourceType: "MasterPosition",
      resourceId: existing.id,
      beforeState: existing,
      afterState: null,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menghapus master jabatan",
      target: existing.title,
      module: "Struktur Organisasi",
    });

    return apiOk({ deleted: true, id: existing.id });
  } catch (error) {
    return apiError(error);
  }
}
