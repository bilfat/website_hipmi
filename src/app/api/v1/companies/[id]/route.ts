import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateCompanySchema = z
  .object({
    company_name: z.string().trim().min(2).max(160).optional(),
    industry: z.string().trim().min(2).max(120).optional(),
    partnership_type: z.string().trim().min(2).max(120).optional(),
    notes: z.string().trim().max(2000).optional(),
    pic_private_name: nullableTrimmed(150).optional(),
    pic_private_email: nullableTrimmed(150).optional(),
    pic_private_phone: nullableTrimmed(60).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManagePartnerships) {
      throw new ApiError(403, "Hanya kompartemen Mitra yang dapat mengubah data perusahaan", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Company ID");
    const parsed = updateCompanySchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("partner_companies")
      .update(parsed)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui mitra" });
    return apiOk({ company: data });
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
    if (!auth.perms.canManagePartnerships) {
      throw new ApiError(403, "Anda tidak memiliki izin menghapus mitra", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Company ID");
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("partner_companies").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus mitra" });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
