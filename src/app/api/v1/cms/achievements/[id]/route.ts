import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import {
  mapAchievementApiRecord,
  resolveAchievementCadres,
} from "@/lib/server/achievement-cadre-sync";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const cadreEntryInputSchema = z.object({
  nim: nullableTrimmed(40).optional(),
  name: nullableTrimmed(160).optional(),
  profile_id: z.string().uuid().nullable().optional(),
});

const updateAchievementSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    category: z.string().trim().min(2).max(100).optional(),
    level: z.enum(["Internasional", "Nasional", "Regional", "Universitas"]).optional(),
    award_level: z.enum(["Internasional", "Nasional", "Regional", "Universitas"]).optional(),
    year: z.union([z.number().int().min(2000).max(2100), z.string().trim().min(4).max(10)]).optional(),
    medal_title: nullableTrimmed(120).optional(),
    organizer: z.string().trim().max(200).optional(),
    certificate_number: nullableTrimmed(120).optional(),
    description: z.string().trim().max(3000).optional(),
    documentation_key: nullableTrimmed(300).optional(),
    image_key: nullableTrimmed(300).optional(),
    status: z.enum(["draft", "published", "archived"]).optional(),
    publication_status: z.enum(["draft", "published", "archived"]).optional(),
    cadre_ids: z.array(z.string().uuid()).max(50).optional(),
    cadre_nims: z.array(z.string().trim().min(1).max(40)).max(50).optional(),
    cadre_entries: z.array(cadreEntryInputSchema).max(50).optional(),
    cadre_names: z.array(z.string().trim().min(1).max(160)).max(50).optional(),
    recipient_name: z.string().trim().max(400).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageAchievements) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah prestasi", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Achievement ID");
    const parsed = updateAchievementSchema.parse(await parseJsonBody(request));

    const updatePayload: Record<string, unknown> = {};
    if (parsed.title !== undefined) updatePayload.title = parsed.title;
    if (parsed.category !== undefined) updatePayload.category = parsed.category;
    if (parsed.level !== undefined || parsed.award_level !== undefined) {
      updatePayload.level = parsed.level ?? parsed.award_level;
    }
    if (parsed.year !== undefined) updatePayload.year = String(parsed.year);
    if (parsed.medal_title !== undefined) updatePayload.medal_title = parsed.medal_title;
    if (parsed.organizer !== undefined) updatePayload.organizer = parsed.organizer;
    if (parsed.certificate_number !== undefined) updatePayload.certificate_number = parsed.certificate_number;
    if (parsed.description !== undefined) updatePayload.description = parsed.description;
    if (parsed.documentation_key !== undefined || parsed.image_key !== undefined) {
      updatePayload.documentation_key = parsed.documentation_key ?? parsed.image_key;
    }
    const dbStatus = parsed.status ?? parsed.publication_status;
    if (dbStatus !== undefined) {
      updatePayload.status = dbStatus;
      if (dbStatus === "published") {
        updatePayload.published_at = new Date().toISOString();
      }
    }

    const admin = createSupabaseAdminClient();
    const { data: beforeRow } = await admin
      .from("achievements")
      .select("documentation_key")
      .eq("id", id)
      .maybeSingle();

    const { data, error } = await admin
      .from("achievements")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui prestasi" });

    if ("documentation_key" in updatePayload) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: (beforeRow as { documentation_key?: string | null } | null)?.documentation_key,
        newKey: (updatePayload.documentation_key as string | null | undefined) ?? null,
      });
    }

    if (
      parsed.cadre_ids !== undefined ||
      parsed.cadre_nims !== undefined ||
      parsed.cadre_entries !== undefined ||
      parsed.cadre_names !== undefined ||
      parsed.recipient_name !== undefined
    ) {
      await admin.from("achievement_cadres").delete().eq("achievement_id", id);
      const resolvedCadres = await resolveAchievementCadres(admin, {
        cadre_ids: parsed.cadre_ids,
        cadre_nims: parsed.cadre_nims,
        cadre_entries: parsed.cadre_entries,
        cadre_names: parsed.cadre_names,
        recipient_name: parsed.recipient_name,
      });
      if (resolvedCadres.length > 0) {
        await admin.from("achievement_cadres").insert(
          resolvedCadres.map((row) => ({
            achievement_id: id,
            profile_id: row.profile_id,
            cadre_name_snapshot: row.cadre_name_snapshot,
            cadre_nim_snapshot: row.cadre_nim_snapshot,
          })),
        );
      }
    }

    const { data: refreshed } = await admin
      .from("achievements")
      .select("*, achievement_cadres(id, profile_id, cadre_name_snapshot, cadre_nim_snapshot)")
      .eq("id", id)
      .single();

    return apiOk({
      achievement: mapAchievementApiRecord((refreshed ?? data) as Record<string, unknown>),
    });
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
    if (!auth.perms.canManageAchievements) {
      throw new ApiError(403, "Anda tidak memiliki izin menghapus prestasi", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Achievement ID");
    const admin = createSupabaseAdminClient();
    const { data: beforeRow } = await admin
      .from("achievements")
      .select("documentation_key")
      .eq("id", id)
      .maybeSingle();

    const { error } = await admin.from("achievements").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus prestasi" });

    await cleanupReplacedR2Object({
      bucketType: "public",
      oldKey: (beforeRow as { documentation_key?: string | null } | null)?.documentation_key,
    });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
