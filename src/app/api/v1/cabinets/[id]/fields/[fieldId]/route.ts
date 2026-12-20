import { z } from "zod";
import {
  assertCabinetActive,
  assertSafePublicObjectKey,
  assertValidId,
  fetchCabinetOrThrow,
  mapFieldRecord,
  nullableTrimmed,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
  type FieldDbRow,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const FIELD_SELECT =
  "id, cabinet_id, code, name, description, mandate, focus_areas, theme_color, icon_key, sort_order, created_at, updated_at";

const KABID_ALLOWED_KEYS = new Set(["description", "mandate", "focus_areas"]);

const kabidPatchFieldSchema = z
  .object({
    description: z.string().trim().max(2000).optional(),
    mandate: z.string().trim().max(2000).optional(),
    focus_areas: z.array(z.string().trim().min(1).max(300)).optional(),
  })
  .strict();

const adminPatchFieldSchema = z
  .object({
    code: z.string().trim().min(1).max(40).optional(),
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).optional(),
    mandate: z.string().trim().max(2000).optional(),
    focus_areas: z.array(z.string().trim().min(1).max(300)).optional(),
    theme_color: nullableTrimmed(40).optional(),
    icon_key: nullableTrimmed(300).optional(),
    sort_order: z.number().int().min(0).max(999).optional(),
  })
  .strict();

async function fetchFieldInCabinetOrThrow(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  cabinetId: string,
  fieldId: string,
): Promise<FieldDbRow> {
  assertValidId(fieldId, "Field ID");
  await fetchCabinetOrThrow(admin, cabinetId);

  const { data, error } = await admin
    .from("fields")
    .select(FIELD_SELECT)
    .eq("id", fieldId)
    .eq("cabinet_id", cabinetId)
    .maybeSingle();

  if (error) {
    throwMappedDbError(error, {
      defaultMessage: "Gagal memuat data bidang",
      treatInvalidUuidAsNotFound: true,
      notFoundMessage: "Bidang tidak ditemukan",
    });
  }
  if (!data) {
    throw new ApiError(
      404,
      "Bidang tidak ditemukan pada kabinet ini",
      "FIELD_NOT_FOUND",
    );
  }
  return data as FieldDbRow;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; fieldId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id, fieldId } = await context.params;

    const admin = createSupabaseAdminClient();
    const existing = await fetchFieldInCabinetOrThrow(admin, id, fieldId);

    const isOwnKabid =
      auth.perms.isKabid &&
      auth.perms.activeCabinetId === existing.cabinet_id &&
      auth.perms.managedFieldIds.includes(existing.id);

    if (!auth.perms.isSystemAdmin && !isOwnKabid) {
      throw new ApiError(
        403,
        "FORBIDDEN: Anda tidak berhak mengubah data bidang ini",
        "FORBIDDEN",
      );
    }

    await assertCabinetActive(admin, existing.cabinet_id);

    const rawBody = await parseJsonBody(request);
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      throw new ApiError(400, "Invalid JSON request body", "INVALID_JSON");
    }

    const updates: Record<string, unknown> = {};

    if (auth.perms.isSystemAdmin) {
      const parsed = adminPatchFieldSchema.parse(rawBody);
      if (parsed.code !== undefined) updates.code = parsed.code;
      if (parsed.name !== undefined) updates.name = parsed.name;
      if (parsed.description !== undefined) {
        updates.description = parsed.description;
      }
      if (parsed.mandate !== undefined) updates.mandate = parsed.mandate;
      if (parsed.focus_areas !== undefined) {
        updates.focus_areas = parsed.focus_areas;
      }
      if (parsed.theme_color !== undefined) {
        updates.theme_color = parsed.theme_color;
      }
      if (parsed.icon_key !== undefined) {
        updates.icon_key =
          parsed.icon_key !== null
            ? assertSafePublicObjectKey(parsed.icon_key, "icon_key")
            : null;
      }
      if (parsed.sort_order !== undefined) {
        updates.sort_order = parsed.sort_order;
      }
    } else {
      const bodyKeys = Object.keys(rawBody as Record<string, unknown>);
      if (bodyKeys.some((k) => !KABID_ALLOWED_KEYS.has(k))) {
        throw new ApiError(
          403,
          "FORBIDDEN: Kepala Bidang hanya dapat memperbarui deskripsi, mandat, dan area fokus bidang sendiri",
          "FORBIDDEN",
        );
      }
      const parsed = kabidPatchFieldSchema.parse(rawBody);
      if (parsed.description !== undefined) {
        updates.description = parsed.description;
      }
      if (parsed.mandate !== undefined) updates.mandate = parsed.mandate;
      if (parsed.focus_areas !== undefined) {
        updates.focus_areas = parsed.focus_areas;
      }
    }

    if (Object.keys(updates).length === 0) {
      throw new ApiError(
        400,
        "Minimal satu kolom bidang harus disertakan untuk diperbarui",
        "EMPTY_UPDATE",
      );
    }

    const { data: updated, error: updateError } = await admin
      .from("fields")
      .update(updates)
      .eq("id", existing.id)
      .eq("cabinet_id", existing.cabinet_id)
      .select(FIELD_SELECT)
      .single();

    if (updateError || !updated) {
      throwMappedDbError(updateError, {
        defaultMessage: "Gagal memperbarui data bidang",
        conflictMessage: "Kode bidang sudah digunakan pada kabinet ini",
        conflictCode: "FIELD_CODE_EXISTS",
      });
    }

    if ("icon_key" in updates) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: existing.icon_key,
        newKey: (updates.icon_key as string | null | undefined) ?? null,
      });
    }

    const updatedRow = updated as FieldDbRow;
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_FIELD",
      resourceType: "Field",
      resourceId: existing.id,
      beforeState: existing,
      afterState: updatedRow,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui informasi bidang",
      target: updatedRow.name,
      module: "Struktur Organisasi",
    });

    return apiOk({ field: mapFieldRecord(updatedRow) });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; fieldId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id, fieldId } = await context.params;
    const admin = createSupabaseAdminClient();
    const existing = await fetchFieldInCabinetOrThrow(admin, id, fieldId);
    await assertCabinetActive(admin, existing.cabinet_id);

    const { error: deleteError } = await admin
      .from("fields")
      .delete()
      .eq("id", existing.id)
      .eq("cabinet_id", existing.cabinet_id);

    if (deleteError) {
      throwMappedDbError(deleteError, {
        defaultMessage: "Gagal menghapus bidang",
        inUseMessage:
          "Bidang masih memiliki kompartemen, penugasan, atau program kerja terkait dan tidak dapat dihapus",
        inUseCode: "FIELD_IN_USE",
      });
    }

    await cleanupReplacedR2Object({
      bucketType: "public",
      oldKey: existing.icon_key,
    });

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "DELETE_FIELD",
      resourceType: "Field",
      resourceId: existing.id,
      beforeState: existing,
      afterState: null,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menghapus bidang",
      target: existing.name,
      module: "Struktur Organisasi",
    });

    return apiOk({ deleted: true, id: existing.id });
  } catch (error) {
    return apiError(error);
  }
}
