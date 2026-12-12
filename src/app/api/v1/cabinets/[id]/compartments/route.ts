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

const createCompartmentSchema = z
  .object({
    field_id: idParamSchema,
    code: z.string().trim().min(1, "Kode kompartemen wajib diisi").max(40),
    name: z
      .string()
      .trim()
      .min(2, "Nama kompartemen minimal 2 karakter")
      .max(150),
    description: z.string().trim().max(2000).optional().default(""),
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
    const { searchParams } = new URL(request.url);
    const fieldIdFilter = searchParams.get("field_id");

    const admin = createSupabaseAdminClient();
    await fetchCabinetOrThrow(admin, id);

    let query = admin
      .from("compartments")
      .select(COMPARTMENT_SELECT)
      .eq("cabinet_id", id);

    if (fieldIdFilter) {
      assertValidId(fieldIdFilter, "Field ID");
      query = query.eq("field_id", fieldIdFilter);
    }

    const { data, error } = await query.order("sort_order", { ascending: true });
    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar kompartemen",
      });
    }

    return apiOk({ compartments: data ?? [] });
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
    const parsed = createCompartmentSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, id);

    const { data: parentField, error: fieldErr } = await admin
      .from("fields")
      .select("id, cabinet_id")
      .eq("id", parsed.field_id)
      .eq("cabinet_id", cabinet.id)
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

    const { data: created, error: createError } = await admin
      .from("compartments")
      .insert({
        cabinet_id: cabinet.id,
        field_id: parsed.field_id,
        code: parsed.code,
        name: parsed.name,
        description: parsed.description,
        sort_order: parsed.sort_order,
      })
      .select(COMPARTMENT_SELECT)
      .single();

    if (createError || !created) {
      throwMappedDbError(createError, {
        defaultMessage: "Gagal menambahkan kompartemen baru",
        conflictMessage: `Kode kompartemen '${parsed.code}' sudah digunakan pada kabinet ini`,
        conflictCode: "COMPARTMENT_CODE_EXISTS",
      });
    }

    const compRow = created as { id: string; name: string };
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_COMPARTMENT",
      resourceType: "Compartment",
      resourceId: compRow.id,
      beforeState: null,
      afterState: created,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan kompartemen baru",
      target: `${compRow.name} (${cabinet.name})`,
      module: "Struktur Organisasi",
    });

    return apiOk({ compartment: created }, 201);
  } catch (error) {
    return apiError(error);
  }
}
