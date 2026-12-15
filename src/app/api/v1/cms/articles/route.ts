import { z } from "zod";
import { nullableTrimmed, safeHttpUrlSchema, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createArticleSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    slug: z.string().trim().min(2).max(200).optional(),
    excerpt: z.string().trim().max(1000).optional().default(""),
    body: z.string().trim().min(5).max(30000).optional(),
    content: z.string().trim().min(5).max(30000).optional(),
    category: z.string().trim().min(2).max(80).optional().default("Berita"),
    read_time_label: z.string().trim().max(60).optional().default("3 menit baca"),
    cover_key: nullableTrimmed(300).optional(),
    source_url: safeHttpUrlSchema.optional(),
    status: z.enum(["draft", "published", "archived"]).optional(),
    publication_status: z.enum(["draft", "review", "published", "archived"]).optional(),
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
    if (publicOnly) query = query.eq("status", "published");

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
        body: a.body,
        category: a.category,
        read_time_label: a.read_time_label,
        author_name: a.author_name,
        cover_url: coverUrl,
        source_url: typeof a.source_url === "string" ? a.source_url : undefined,
        status: a.status,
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
    if (!auth.perms.canManageArticles) {
      throw new ApiError(403, "Anda tidak memiliki izin membuat artikel", "FORBIDDEN");
    }

    const parsed = createArticleSchema.parse(await parseJsonBody(request));
    const bodyText = parsed.body ?? parsed.content ?? "";
    if (bodyText.length < 5) {
      throw new ApiError(400, "Isi badan artikel wajib diisi minimal 5 karakter", "VALIDATION_ERROR");
    }
    const rawStatus = parsed.status ?? parsed.publication_status ?? "draft";
    const dbStatus = rawStatus === "review" ? "draft" : rawStatus;

    const slug =
      parsed.slug ||
      `${parsed.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Date.now().toString().slice(-4)}`;

    const admin = createSupabaseAdminClient();
    const authorName = await resolveActorName(admin, auth.userId, auth.email);
    const { data, error } = await admin
      .from("articles")
      .insert({
        title: parsed.title,
        slug,
        excerpt: parsed.excerpt,
        body: bodyText,
        category: parsed.category,
        read_time_label: parsed.read_time_label,
        cover_key: parsed.cover_key ?? null,
        source_url: parsed.source_url ?? null,
        status: dbStatus,
        author_user_id: auth.userId,
        author_name: authorName,
        published_at: dbStatus === "published" ? new Date().toISOString() : null,
      })
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menyimpan artikel" });
    return apiOk({ article: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
