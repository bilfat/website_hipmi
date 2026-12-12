import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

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
      .select("*, achievement_cadres(id, profile_id, cadre_name_snapshot)")
      .order("year", { ascending: false });
    if (publicOnly) query = query.eq("status", "published");

    const { data, error } = await query;
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat prestasi kader" });

    const achievements = ((data ?? []) as Array<Record<string, unknown>>).map((a) => {
      const docUrl = resolvePublicAssetUrl(a.documentation_key as string | null) ?? null;
      const cadres = Array.isArray(a.achievement_cadres)
        ? (a.achievement_cadres as Array<{ id: string; profile_id: string | null; cadre_name_snapshot: string }>)
        : [];
      if (!publicOnly) {
        return {
          ...a,
          documentation_url: docUrl,
          cadre_names: cadres.map((c) => c.cadre_name_snapshot),
        };
      }
      return {
        id: a.id,
        title: a.title,
        category: a.category,
        level: a.level,
        year: a.year,
        medal_title: a.medal_title,
        organizer: a.organizer,
        description: a.description,
        documentation_url: docUrl,
        status: a.status,
        published_at: a.published_at,
        cadre_names: cadres.map((c) => c.cadre_name_snapshot),
        achievement_cadres: cadres,
      };
    });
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
    const cadreRows: Array<{ achievement_id: string; profile_id: string | null; cadre_name_snapshot: string }> = [];

    if (parsed.cadre_ids && parsed.cadre_ids.length > 0) {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, name")
        .in("id", parsed.cadre_ids);
      for (const p of (profiles ?? []) as Array<{ id: string; name: string }>) {
        cadreRows.push({
          achievement_id: achievementId,
          profile_id: p.id,
          cadre_name_snapshot: p.name,
        });
      }
    }

    const extraNames = parsed.cadre_names?.length
      ? parsed.cadre_names
      : parsed.recipient_name
      ? parsed.recipient_name.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
    for (const name of extraNames) {
      if (!cadreRows.some((r) => r.cadre_name_snapshot.toLowerCase() === name.toLowerCase())) {
        cadreRows.push({
          achievement_id: achievementId,
          profile_id: null,
          cadre_name_snapshot: name,
        });
      }
    }

    if (cadreRows.length > 0) {
      await admin.from("achievement_cadres").insert(cadreRows);
    }

    return apiOk({ achievement: { ...data, achievement_cadres: cadreRows } }, 201);
  } catch (error) {
    return apiError(error);
  }
}
