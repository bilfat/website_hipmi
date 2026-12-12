import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const createCompanySchema = z
  .object({
    company_name: z.string().trim().min(2).max(160),
    industry: z.string().trim().min(2).max(120),
    partnership_type: z.string().trim().min(2).max(120).optional().default("Sponsor"),
    notes: z.string().trim().max(2000).optional().default(""),
    pic_private_name: nullableTrimmed(150).optional(),
    pic_private_email: nullableTrimmed(150).optional(),
    pic_private_phone: nullableTrimmed(60).optional(),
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
      .from("partner_companies")
      .select("*")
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
        pic_private_email: null,
        pic_private_phone: null,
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
      .from("partner_companies")
      .insert({
        ...parsed,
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
