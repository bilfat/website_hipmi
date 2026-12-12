import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const createAchievementSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    recipient_name: z.string().trim().min(2).max(160),
    category: z.string().trim().min(2).max(100),
    award_level: z.string().trim().min(2).max(100).optional().default("Nasional"),
    year: z.number().int().min(2000).max(2100).optional().default(new Date().getFullYear()),
    description: z.string().trim().max(3000).optional().default(""),
    image_key: nullableTrimmed(300).optional(),
    publication_status: z.enum(["draft", "published", "archived"]).optional().default("draft"),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get("public") === "true";

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("achievements")
      .select("*")
      .order("year", { ascending: false });
    if (publicOnly) query = query.eq("publication_status", "published");

    const { data, error } = await query;
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat prestasi kader" });

    const achievements = ((data ?? []) as Array<Record<string, unknown>>).map((a) => ({
      ...a,
      image_url: resolvePublicAssetUrl(a.image_key as string | null) ?? null,
    }));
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
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("achievements")
      .insert({
        ...parsed,
        created_by: auth.userId,
      })
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menyimpan prestasi" });
    return apiOk({ achievement: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
