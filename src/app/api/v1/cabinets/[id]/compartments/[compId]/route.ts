import { z } from "zod";
import {
  assertCabinetActive,
  assertValidId,
  fetchCabinetOrThrow,
  idParamSchema,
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

const COMPARTMENT_SELECT =
  "id, cabinet_id, field_id, code, name, description, sort_order, created_at, updated_at";

const patchCompartmentSchema = z
  .object({
    field_id: idParamSchema.optional(),
    code: z.string().trim().min(1).max(40).optional(),
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).optional(),
    sort_order: z.number().int().min(0).max(999).optional(),
  })
  .strict();

async function fetchCompartmentInCabinetOrThrow(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  cabinetId: string,
  compId: string,
) {
  assertValidId(compId, "Compartment ID");
  await fetchCabinetOrThrow(admin, cabinetId);

  const { data, error } = await admin
    .from("compartments")
    .select(COMPARTMENT_SELECT)
    .eq("id", compId)
    .eq("cabinet_id", cabinetId)
    .maybeSingle();

  if (error) {
    throwMappedDbError(error, {
      defaultMessage: "Gagal memuat data kompartemen",
      treatInvalidUuidAsNotFound: true,
      notFoundMessage: "Kompartemen tidak ditemukan",
    });
  }
  if (!data) {
    throw new ApiError(
      404,
      "Kompartemen tidak ditemukan pada kabinet ini",
      "COMPARTMENT_NOT_FOUND",
    );
  }
  return data as {
    id: string;
    cabinet_id: string;
    field_id: string;
    code: string;
    name: string;
    description: string;
    sort_order: number;
  };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; compId: string }> },
) {
  try {
    const auth = await requireAuth(request);

    const { id, compId } = await context.params;
    const rawBody = await parseJsonBody(request);
    const parsed = patchCompartmentSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const existing = await fetchCompartmentInCabinetOrThrow(admin, id, compId);
    await assertCabinetActive(admin, existing.cabinet_id);

    const isOwnKakom =
      auth.perms.isKakom &&
      auth.perms.activeCabinetId === existing.cabinet_id &&
      auth.perms.managedCompartmentIds.includes(existing.id);

    if (!auth.perms.isSystemAdmin) {
      if (!isOwnKakom) {
        throw new ApiError(
          403,
          "Hanya Admin Sistem atau Kepala Kompartemen terkait yang dapat mengubah data kompartemen ini",
          "FORBIDDEN",
        );
      }
      if (
        parsed.field_id !== undefined ||
        parsed.code !== undefined ||
        parsed.name !== undefined ||
        parsed.sort_order !== undefined
      ) {
        throw new ApiError(
          403,
          "Kepala Kompartemen hanya dapat memperbarui deskripsi kompartemen",
          "FORBIDDEN",
        );
      }
    }

    const updates: Record<string, unknown> = {};
    if (parsed.field_id !== undefined) {
      const { data: parentField, error: fieldErr } = await admin
        .from("fields")
        .select("id")
        .eq("id", parsed.field_id)
        .eq("cabinet_id", existing.cabinet_id)
        .maybeSingle();

      if (fieldErr) {
        throwMappedDbError(fieldErr, {
          defaultMessage: "Gagal memvalidasi bidang induk kompartemen",
          treatInvalidUuidAsNotFound: true,
          notFoundMessage: "Bidang induk tidak ditemukan",
        });
      }
      if (!parentField) {
        throw new ApiError(
          404,
          "Bidang induk tidak ditemukan pada kabinet ini",
          "FIELD_NOT_FOUND",
        );
      }
      updates.field_id = parsed.field_id;
    }
    if (parsed.code !== undefined) updates.code = parsed.code;
    if (parsed.name !== undefined) updates.name = parsed.name;
    if (parsed.description !== undefined) {
      updates.description = parsed.description;
    }
    if (parsed.sort_order !== undefined) updates.sort_order = parsed.sort_order;

    if (Object.keys(updates).length === 0) {
      throw new ApiError(
        400,
        "Minimal satu kolom kompartemen harus disertakan untuk diperbarui",
        "EMPTY_UPDATE",
      );
    }

    const { data: updated, error: updateError } = await admin
      .from("compartments")
      .update(updates)
      .eq("id", existing.id)
      .eq("cabinet_id", existing.cabinet_id)
      .select(COMPARTMENT_SELECT)
      .single();

    if (updateError || !updated) {
      throwMappedDbError(updateError, {
        defaultMessage: "Gagal memperbarui data kompartemen",
        conflictMessage: "Kode kompartemen sudah digunakan pada kabinet ini",
        conflictCode: "COMPARTMENT_CODE_EXISTS",
      });
    }

    const updatedRow = updated as { id: string; name: string };
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_COMPARTMENT",
      resourceType: "Compartment",
      resourceId: existing.id,
      beforeState: existing,
      afterState: updatedRow,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui informasi kompartemen",
      target: updatedRow.name,
      module: "Struktur Organisasi",
    });

    return apiOk({ compartment: updatedRow });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; compId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id, compId } = await context.params;
    const admin = createSupabaseAdminClient();
    const existing = await fetchCompartmentInCabinetOrThrow(admin, id, compId);
    await assertCabinetActive(admin, existing.cabinet_id);

    const { error: deleteError } = await admin
      .from("compartments")
      .delete()
      .eq("id", existing.id)
      .eq("cabinet_id", existing.cabinet_id);

    if (deleteError) {
      throwMappedDbError(deleteError, {
        defaultMessage: "Gagal menghapus kompartemen",
        inUseMessage:
          "Kompartemen masih direferensikan oleh penugasan, layanan khusus, atau program kerja",
        inUseCode: "COMPARTMENT_IN_USE",
      });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "DELETE_COMPARTMENT",
      resourceType: "Compartment",
      resourceId: existing.id,
      beforeState: existing,
      afterState: null,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menghapus kompartemen",
      target: existing.name,
      module: "Struktur Organisasi",
    });

    return apiOk({ deleted: true, id: existing.id });
  } catch (error) {
    return apiError(error);
  }
}
