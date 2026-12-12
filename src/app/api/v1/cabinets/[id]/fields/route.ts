import { z } from "zod";
import {
  assertCabinetActive,
  assertSafePublicObjectKey,
  fetchCabinetOrThrow,
  mapFieldRecord,
  nullableTrimmed,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
  type FieldDbRow,
} from "@/lib/server/admin-domain";
import {
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const FIELD_SELECT =
  "id, cabinet_id, code, name, description, mandate, focus_areas, theme_color, icon_key, sort_order, created_at, updated_at";

const createFieldSchema = z
  .object({
    code: z.string().trim().min(1, "Kode bidang wajib diisi").max(40),
    name: z.string().trim().min(2, "Nama bidang minimal 2 karakter").max(150),
    description: z.string().trim().max(2000).optional().default(""),
    mandate: z.string().trim().max(2000).optional().default(""),
    focus_areas: z
      .array(z.string().trim().min(1).max(300))
      .optional()
      .default([]),
    theme_color: nullableTrimmed(40).optional(),
    icon_key: nullableTrimmed(300).optional(),
    sort_order: z.number().int().min(0).max(999).optional().default(0),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuth(request);
    const { id } = await context.params;
    const admin = createSupabaseAdminClient();

    await fetchCabinetOrThrow(admin, id);

    const { data, error } = await admin
      .from("fields")
      .select(FIELD_SELECT)
      .eq("cabinet_id", id)
      .order("sort_order", { ascending: true });

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar bidang",
      });
    }

    const fields = ((data ?? []) as FieldDbRow[]).map(mapFieldRecord);
    return apiOk({ fields });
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
    requireSystemAdmin(auth.perms);

    const { id } = await context.params;
    const rawBody = await parseJsonBody(request);
    const parsed = createFieldSchema.parse(rawBody);

    const iconKey =
      parsed.icon_key !== undefined && parsed.icon_key !== null
        ? assertSafePublicObjectKey(parsed.icon_key, "icon_key")
        : null;

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, id);

    const { data: created, error: createError } = await admin
      .from("fields")
      .insert({
        cabinet_id: cabinet.id,
        code: parsed.code,
        name: parsed.name,
        description: parsed.description,
        mandate: parsed.mandate,
        focus_areas: parsed.focus_areas,
        theme_color: parsed.theme_color ?? null,
        icon_key: iconKey,
        sort_order: parsed.sort_order,
      })
      .select(FIELD_SELECT)
      .single();

    if (createError || !created) {
      throwMappedDbError(createError, {
        defaultMessage: "Gagal menambahkan bidang baru",
        conflictMessage: `Kode bidang '${parsed.code}' sudah digunakan pada kabinet ini`,
        conflictCode: "FIELD_CODE_EXISTS",
      });
    }

    const fieldRow = created as FieldDbRow;
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_FIELD",
      resourceType: "Field",
      resourceId: fieldRow.id,
      beforeState: null,
      afterState: fieldRow,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan bidang baru",
      target: `${fieldRow.name} (${cabinet.name})`,
      module: "Struktur Organisasi",
    });

    return apiOk({ field: mapFieldRecord(fieldRow) }, 201);
  } catch (error) {
    return apiError(error);
  }
}
