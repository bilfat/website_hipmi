import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateBusinessSchema = z
  .object({
    business_name: z.string().trim().min(2).max(160).optional(),
    category: z.string().trim().min(2).max(100).optional(),
    short_description: z.string().trim().max(1500).optional(),
    publication_status: z.enum(["draft", "pending_review", "published", "rejected", "archived"]).optional(),
    reviewer_notes: nullableTrimmed(1000).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageBusinesses) {
      throw new ApiError(403, "Hanya kompartemen Bisnis Kader yang dapat mengubah status bisnis", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Business ID");
    const parsed = updateBusinessSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("cadre_businesses")
      .update(parsed)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui bisnis kader" });
    return apiOk({ business: data });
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
    if (!auth.perms.canManageBusinesses) {
      throw new ApiError(403, "Anda tidak memiliki izin menghapus bisnis kader", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Business ID");
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("cadre_businesses").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus bisnis kader" });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
