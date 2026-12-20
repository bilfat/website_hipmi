import { z } from "zod";
import {
  assertCabinetActive,
  assertSafePublicObjectKey,
  fetchCabinetOrThrow,
  isoDateSchema,
  mapCabinetRecord,
  nullableTrimmed,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
  type CabinetDbRow,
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

const mindmapItemSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(150),
    category: z.string().trim().max(50).optional().default("left"),
    tag: z.string().trim().max(80).optional(),
    asset: z.string().trim().max(300).optional(),
    asset_key: z.string().trim().max(300).optional(),
    description: z.string().trim().max(1000).optional().default(""),
    fullPhilosophy: z.string().trim().max(2000).optional(),
  })
  .strict();

const patchCabinetSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    period_label: z.string().trim().min(2).max(60).optional(),
    logo_key: nullableTrimmed(300).optional(),
    philosophy: z.string().trim().max(4000).optional(),
    vision: z.string().trim().max(4000).optional(),
    mission: z.array(z.string().trim().min(1).max(500)).optional(),
    logo_mindmap_items: z.array(mindmapItemSchema).optional(),
    period_start: isoDateSchema.optional(),
    period_end: isoDateSchema.optional(),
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

    const cabinetRow = await fetchCabinetOrThrow(admin, id);
    return apiOk({ cabinet: mapCabinetRecord(cabinetRow) });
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
    requireSystemAdmin(auth.perms);

    const { id } = await context.params;
    const rawBody = await parseJsonBody(request);
    const parsed = patchCabinetSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const existing = await assertCabinetActive(admin, id);

    const updates: Record<string, unknown> = {};
    if (parsed.name !== undefined) updates.name = parsed.name;
    if (parsed.period_label !== undefined) {
      updates.period_label = parsed.period_label;
    }
    if (parsed.logo_key !== undefined) {
      updates.logo_key =
        parsed.logo_key !== null
          ? assertSafePublicObjectKey(parsed.logo_key, "logo_key")
          : null;
    }
    if (parsed.philosophy !== undefined) updates.philosophy = parsed.philosophy;
    if (parsed.vision !== undefined) updates.vision = parsed.vision;
    if (parsed.mission !== undefined) updates.mission = parsed.mission;
    if (parsed.logo_mindmap_items !== undefined) {
      updates.logo_mindmap_items = parsed.logo_mindmap_items;
    }
    if (parsed.period_start !== undefined) {
      updates.period_start = parsed.period_start;
    }
    if (parsed.period_end !== undefined) updates.period_end = parsed.period_end;

    if (Object.keys(updates).length === 0) {
      throw new ApiError(
        400,
        "Minimal satu kolom kabinet harus disertakan untuk diperbarui",
        "EMPTY_UPDATE",
      );
    }

    const effectiveStart =
      (updates.period_start as string | undefined) ?? existing.period_start;
    const effectiveEnd =
      (updates.period_end as string | undefined) ?? existing.period_end;
    if (effectiveEnd < effectiveStart) {
      throw new ApiError(
        400,
        "Tanggal selesai periode tidak boleh lebih awal dari tanggal mulai",
        "INVALID_DATE_RANGE",
      );
    }

    const { data: updated, error: updateError } = await admin
      .from("cabinets")
      .update(updates)
      .eq("id", existing.id)
      .select(
        "id, name, period_label, logo_key, philosophy, vision, mission, logo_mindmap_items, period_start, period_end, status, archived_at, created_at, updated_at",
      )
      .single();

    if (updateError || !updated) {
      throwMappedDbError(updateError, {
        defaultMessage: "Gagal memperbarui data kabinet",
      });
    }

    if (parsed.logo_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: existing.logo_key,
        newKey: (updates.logo_key as string | null | undefined) ?? null,
      });
    }

    const updatedRow = updated as CabinetDbRow;
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_CABINET",
      resourceType: "Cabinet",
      resourceId: existing.id,
      beforeState: existing,
      afterState: updatedRow,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui identitas kabinet",
      target: updatedRow.name,
      module: "Administrasi Kabinet",
    });

    return apiOk({ cabinet: mapCabinetRecord(updatedRow) });
  } catch (error) {
    return apiError(error);
  }
}
