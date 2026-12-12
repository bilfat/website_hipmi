import { z } from "zod";
import {
  ALL_STRUCTURAL_ROLES,
  assertCabinetActive,
  fetchCabinetOrThrow,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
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

const MASTER_POSITION_SELECT =
  "id, cabinet_id, title, base_role, level, description, created_at";

const createMasterPositionSchema = z
  .object({
    title: z.string().trim().min(2, "Nama jabatan minimal 2 karakter").max(150),
    base_role: z.enum(ALL_STRUCTURAL_ROLES),
    level: z.enum(["BPH", "Bidang", "Kompartemen", "Staff"]),
    description: z.string().trim().max(1000).optional().default(""),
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
      .from("master_positions")
      .select(MASTER_POSITION_SELECT)
      .eq("cabinet_id", id)
      .order("title", { ascending: true });

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar master jabatan",
      });
    }

    return apiOk({ positions: data ?? [] });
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
    const parsed = createMasterPositionSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, id);

    const { data: created, error: createError } = await admin
      .from("master_positions")
      .insert({
        cabinet_id: cabinet.id,
        title: parsed.title,
        base_role: parsed.base_role,
        level: parsed.level,
        description: parsed.description,
      })
      .select(MASTER_POSITION_SELECT)
      .single();

    if (createError || !created) {
      throwMappedDbError(createError, {
        defaultMessage: "Gagal menambahkan master jabatan baru",
        conflictMessage: `Master jabatan '${parsed.title}' sudah terdaftar pada kabinet ini`,
        conflictCode: "MASTER_POSITION_EXISTS",
      });
    }

    const posRow = created as { id: string; title: string };
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_MASTER_POSITION",
      resourceType: "MasterPosition",
      resourceId: posRow.id,
      beforeState: null,
      afterState: created,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan master jabatan",
      target: `${posRow.title} (${cabinet.name})`,
      module: "Struktur Organisasi",
    });

    return apiOk({ position: created }, 201);
  } catch (error) {
    return apiError(error);
  }
}
