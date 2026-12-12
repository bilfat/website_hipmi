import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const createArticleSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    slug: z.string().trim().min(2).max(200).optional(),
    excerpt: z.string().trim().max(1000).optional().default(""),
    content: z.string().trim().min(5).max(30000),
    category: z.string().trim().min(2).max(80).optional().default("Berita"),
    cover_key: nullableTrimmed(300).optional(),
    publication_status: z.enum(["draft", "review", "published", "archived"]).optional().default("draft"),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get("public") === "true";

    if (!publicOnly) {
      const auth = await requireAuth(request);
      if (!auth.perms.canManageArticles && !auth.perms.isSystemAdmin) {
        throw new ApiError(403, "Akses draf artikel ditolak", "FORBIDDEN");
      }
    }

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("articles")
      .select("*")
      .order("created_at", { ascending: false });
    if (publicOnly) query = query.eq("publication_status", "published");

    const { data, error } = await query;
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat artikel" });

    const articles = ((data ?? []) as Array<Record<string, unknown>>).map((a) => {
      const coverUrl = resolvePublicAssetUrl(a.cover_key as string | null) ?? null;
      if (!publicOnly) return { ...a, cover_url: coverUrl };
      return {
        id: a.id,
        title: a.title,
        slug: a.slug,
        excerpt: a.excerpt,
        content: a.content,
        category: a.category,
        cover_url: coverUrl,
        publication_status: a.publication_status,
        published_at: a.published_at,
        created_at: a.created_at,
      };
    });
    return apiOk({ articles });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageArticles && !auth.perms.canCreateContent) {
      throw new ApiError(403, "Anda tidak memiliki izin membuat artikel", "FORBIDDEN");
    }

    const parsed = createArticleSchema.parse(await parseJsonBody(request));
    const slug =
      parsed.slug ||
      `${parsed.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Date.now().toString().slice(-4)}`;

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("articles")
      .insert({
        title: parsed.title,
        slug,
        excerpt: parsed.excerpt,
        content: parsed.content,
        category: parsed.category,
        cover_key: parsed.cover_key ?? null,
        publication_status: parsed.publication_status,
        author_user_id: auth.userId,
        published_at: parsed.publication_status === "published" ? new Date().toISOString() : null,
      })
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menyimpan artikel" });
    return apiOk({ article: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
