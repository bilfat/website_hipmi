import { z } from "zod";
import { assertValidId, nullableTrimmed, safeHttpUrlSchema, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { cleanupReplacedR2Object, resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateArticleSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    excerpt: z.string().trim().max(1000).optional(),
    body: z.string().trim().min(2).max(30000).optional(),
    content: z.string().trim().min(2).max(30000).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    cover_key: nullableTrimmed(300).optional(),
    source_url: safeHttpUrlSchema.optional(),
    status: z.enum(["draft", "published", "archived"]).optional(),
    publication_status: z.enum(["draft", "review", "published", "archived"]).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageArticles) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah artikel", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Article ID");
    const parsed = updateArticleSchema.parse(await parseJsonBody(request));

    const updatePayload: Record<string, unknown> = {};
    if (parsed.title !== undefined) updatePayload.title = parsed.title;
    if (parsed.excerpt !== undefined) updatePayload.excerpt = parsed.excerpt;
    if (parsed.body !== undefined || parsed.content !== undefined) {
      updatePayload.body = parsed.body ?? parsed.content;
    }
    if (parsed.category !== undefined) updatePayload.category = parsed.category;
    if (parsed.cover_key !== undefined) updatePayload.cover_key = parsed.cover_key;
    if (parsed.source_url !== undefined) updatePayload.source_url = parsed.source_url;

    const rawStatus = parsed.status ?? parsed.publication_status;
    if (rawStatus !== undefined) {
      const dbStatus = rawStatus === "review" ? "draft" : rawStatus;
      updatePayload.status = dbStatus;
      if (dbStatus === "published") {
        updatePayload.published_at = new Date().toISOString();
      }
    }

    const admin = createSupabaseAdminClient();
    const { data: existingArticle } = await admin
      .from("articles")
      .select("cover_key")
      .eq("id", id)
      .maybeSingle();

    const { data, error } = await admin
      .from("articles")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui artikel" });

    if (parsed.cover_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: (existingArticle as { cover_key?: string | null } | null)?.cover_key,
        newKey: parsed.cover_key,
      });
    }
    const row = data as Record<string, unknown>;
    return apiOk({
      article: {
        ...row,
        cover_url:
          resolvePublicAssetUrl(
            typeof row.cover_key === "string" ? row.cover_key : null,
          ) ?? "",
      },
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
    if (!auth.perms.canManageArticles) {
      throw new ApiError(403, "Anda tidak memiliki izin menghapus artikel", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Article ID");
    const admin = createSupabaseAdminClient();
    const { data: existingArticle } = await admin
      .from("articles")
      .select("cover_key")
      .eq("id", id)
      .maybeSingle();

    const { error } = await admin.from("articles").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus artikel" });

    await cleanupReplacedR2Object({
      bucketType: "public",
      oldKey: (existingArticle as { cover_key?: string | null } | null)?.cover_key,
    });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
