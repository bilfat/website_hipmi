import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const createCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    category: z
      .enum(["Sponsor", "Media Partner", "Instansi", "Mitra Strategis"])
      .optional()
      .default("Sponsor"),
    industry: z.string().trim().min(2).max(120),
    official_contact: z.string().trim().max(300).optional().default(""),
    pic_private_name: nullableTrimmed(150).optional(),
    pic_private_contact: nullableTrimmed(150).optional(),
    relation_status: z
      .enum(["Aktif", "Penjajakan", "Selesai", "Tidak Aktif"])
      .optional()
      .default("Penjajakan"),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReadSponsors && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses direktori mitra ditolak", "FORBIDDEN");
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("company_partners")
      .select(
        "*, partnership_histories(id, company_id, project_id, project_name_snapshot, interaction_date, notes, recorded_by, created_at)",
      )
      .order("created_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat direktori mitra" });
    }

    // Mask private PIC contact info unless caller has explicit privilege
    const companies = ((data ?? []) as Array<Record<string, unknown>>).map((c) => {
      if (auth.perms.canReadPrivatePartnerPic) return c;
      return {
        ...c,
        pic_private_name: null,
        pic_private_contact: null,
      };
    });

    return apiOk({ companies });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManagePartnerships) {
      throw new ApiError(403, "Hanya kompartemen berwenang yang dapat menambah mitra", "FORBIDDEN");
    }

    const parsed = createCompanySchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("company_partners")
      .insert({
        name: parsed.name,
        category: parsed.category,
        industry: parsed.industry,
        official_contact: parsed.official_contact,
        pic_private_name: parsed.pic_private_name ?? "",
        pic_private_contact: parsed.pic_private_contact ?? "",
        relation_status: parsed.relation_status,
        created_by: auth.userId,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menambahkan mitra perusahaan" });
    }

    return apiOk({ company: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
