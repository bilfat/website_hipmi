import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const updateCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    category: z.string().trim().min(2).max(100).optional(),
    industry: z.string().trim().max(120).optional(),
    social_media_url: z.string().trim().max(300).optional(),
    email: z.string().trim().max(180).optional(),
    whatsapp_number: nullableTrimmed(60).optional(),
    address: z.string().trim().max(500).optional(),
    official_contact: z.string().trim().max(300).optional(),
    pic_private_name: nullableTrimmed(150).optional(),
    pic_private_contact: nullableTrimmed(150).optional(),
    relation_status: z.enum(["Aktif", "Penjajakan", "Selesai", "Tidak Aktif"]).optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReadSponsors && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses direktori mitra ditolak", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Company ID");
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("company_partners")
      .select(
        "*, partnership_histories(id, company_id, project_id, project_name_snapshot, interaction_date, notes, recorded_by, created_at)",
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Mitra perusahaan tidak ditemukan", "NOT_FOUND");
    }

    const row = data as Record<string, unknown>;
    const company = auth.perms.canReadPrivatePartnerPic
      ? row
      : { ...row, pic_private_name: null, pic_private_contact: null };

    return apiOk({ company });
  } catch (error) {
    return apiError(error);
  }
}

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

    const updatePayload: Record<string, unknown> = {};
    if (parsed.name !== undefined) updatePayload.name = parsed.name;
    if (parsed.category !== undefined) updatePayload.category = parsed.category;
    if (parsed.industry !== undefined) updatePayload.industry = parsed.industry;
    if (parsed.social_media_url !== undefined) updatePayload.social_media_url = parsed.social_media_url;
    if (parsed.email !== undefined) updatePayload.email = parsed.email;
    if (parsed.whatsapp_number !== undefined) updatePayload.whatsapp_number = parsed.whatsapp_number ?? "";
    if (parsed.address !== undefined) updatePayload.address = parsed.address;
    if (parsed.official_contact !== undefined) updatePayload.official_contact = parsed.official_contact;
    if (parsed.pic_private_name !== undefined) updatePayload.pic_private_name = parsed.pic_private_name ?? "";
    if (parsed.pic_private_contact !== undefined) updatePayload.pic_private_contact = parsed.pic_private_contact ?? "";
    if (parsed.relation_status !== undefined) updatePayload.relation_status = parsed.relation_status;

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("company_partners")
      .update(updatePayload)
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
    const { error } = await admin.from("company_partners").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus mitra" });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
