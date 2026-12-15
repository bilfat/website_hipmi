import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import {
  mapAchievementApiRecord,
  resolveAchievementCadres,
} from "@/lib/server/achievement-cadre-sync";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const cadreEntryInputSchema = z.object({
  nim: nullableTrimmed(40).optional(),
  name: nullableTrimmed(160).optional(),
  profile_id: z.string().uuid().nullable().optional(),
});

const createAchievementSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    category: z.string().trim().min(2).max(100),
    level: z.enum(["Internasional", "Nasional", "Regional", "Universitas"]).optional(),
    award_level: z.enum(["Internasional", "Nasional", "Regional", "Universitas"]).optional(),
    year: z.union([z.number().int().min(2000).max(2100), z.string().trim().min(4).max(10)]).optional(),
    medal_title: nullableTrimmed(120).optional(),
    organizer: z.string().trim().max(200).optional().default(""),
    certificate_number: nullableTrimmed(120).optional(),
    description: z.string().trim().max(3000).optional().default(""),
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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get("public") === "true";

    if (!publicOnly) {
      const auth = await requireAuth(request);
      if (!auth.perms.canManageAchievements && !auth.perms.isSystemAdmin) {
        throw new ApiError(403, "Akses draf prestasi ditolak", "FORBIDDEN");
      }
    }

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("achievements")
      .select("*, achievement_cadres(id, profile_id, cadre_name_snapshot, cadre_nim_snapshot)")
      .order("year", { ascending: false });
    if (publicOnly) query = query.eq("status", "published");

    const { data, error } = await query;
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat prestasi kader" });

    const achievements = ((data ?? []) as Array<Record<string, unknown>>).map((a) =>
      mapAchievementApiRecord(a, publicOnly),
    );
    return apiOk({ achievements });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageAchievements) {
      throw new ApiError(403, "Anda tidak memiliki izin mengelola prestasi kader", "FORBIDDEN");
    }

    const parsed = createAchievementSchema.parse(await parseJsonBody(request));
    const dbStatus = parsed.status ?? parsed.publication_status ?? "draft";
    const dbLevel = parsed.level ?? parsed.award_level ?? "Nasional";
    const dbYear = String(parsed.year ?? new Date().getFullYear());
    const docKey = parsed.documentation_key ?? parsed.image_key ?? null;

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("achievements")
      .insert({
        title: parsed.title,
        category: parsed.category,
        level: dbLevel,
        year: dbYear,
        medal_title: parsed.medal_title ?? null,
        organizer: parsed.organizer,
        certificate_number: parsed.certificate_number ?? null,
        description: parsed.description,
        documentation_key: docKey,
        status: dbStatus,
        published_at: dbStatus === "published" ? new Date().toISOString() : null,
        created_by: auth.userId,
      })
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menyimpan prestasi" });

    const achievementId = (data as { id: string }).id;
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
          achievement_id: achievementId,
          profile_id: row.profile_id,
          cadre_name_snapshot: row.cadre_name_snapshot,
          cadre_nim_snapshot: row.cadre_nim_snapshot,
        })),
      );
    }

    const { data: refreshed } = await admin
      .from("achievements")
      .select("*, achievement_cadres(id, profile_id, cadre_name_snapshot, cadre_nim_snapshot)")
      .eq("id", achievementId)
      .single();

    return apiOk(
      {
        achievement: mapAchievementApiRecord((refreshed ?? data) as Record<string, unknown>),
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
