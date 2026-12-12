import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateArticleSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    excerpt: z.string().trim().max(1000).optional(),
    content: z.string().trim().min(2).max(30000).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    cover_key: nullableTrimmed(300).optional(),
    publication_status: z.enum(["draft", "review", "published", "archived"]).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageArticles && !auth.perms.canPublishContent) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah artikel", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Article ID");
    const parsed = updateArticleSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("articles")
      .update({
        ...parsed,
        ...(parsed.publication_status === "published" ? { published_at: new Date().toISOString() } : {}),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui artikel" });
    return apiOk({ article: data });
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
    const { error } = await admin.from("articles").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus artikel" });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
