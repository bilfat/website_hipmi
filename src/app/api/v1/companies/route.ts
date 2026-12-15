import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import {
  normalizeCompanyName,
  validateCompanyBatch,
} from "@/lib/server/company-sync";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const singleCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    category: z.string().trim().min(2).max(100).optional().default("Sponsor"),
    industry: z.string().trim().max(120).optional().default(""),
    social_media_url: z.string().trim().max(300).optional().default(""),
    email: z.string().trim().max(180).optional().default(""),
    whatsapp_number: nullableTrimmed(60).optional(),
    address: z.string().trim().max(500).optional().default(""),
    official_contact: z.string().trim().max(300).optional().default(""),
    pic_private_name: nullableTrimmed(150).optional(),
    pic_private_contact: nullableTrimmed(150).optional(),
    relation_status: z
      .enum(["Aktif", "Penjajakan", "Selesai", "Tidak Aktif"])
      .optional()
      .default("Penjajakan"),
  })
  .strict();

const bulkImportCompaniesSchema = z
  .object({
    entries: z.array(singleCompanySchema).min(1).max(500),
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
      throw new ApiError(
        403,
        "Hanya kompartemen berwenang yang dapat menambah mitra",
        "FORBIDDEN",
      );
    }

    const rawBody = await parseJsonBody(request);
    const admin = createSupabaseAdminClient();

    const { data: existingNamesRows, error: existingErr } = await admin
      .from("company_partners")
      .select("name");

    if (existingErr) {
      throwMappedDbError(existingErr, {
        defaultMessage: "Gagal memeriksa duplikat nama perusahaan",
      });
    }

    const existingNormSet = new Set(
      ((existingNamesRows ?? []) as Array<{ name: string }>).map((r) =>
        normalizeCompanyName(r.name),
      ),
    );

    if (
      typeof rawBody === "object" &&
      rawBody !== null &&
      "entries" in rawBody
    ) {
      const bulkParsed = bulkImportCompaniesSchema.parse(rawBody);
      const rows = bulkParsed.entries.map((entry, idx) => ({
        rowNumber: idx + 1,
        category: entry.category,
        name: entry.name,
        social_media_url: entry.social_media_url || "",
        email: entry.email || "",
        whatsapp_number: entry.whatsapp_number ?? "",
        address: entry.address || "",
        pic_private_name: entry.pic_private_name ?? "",
      }));

      const validation = validateCompanyBatch(rows, existingNormSet);
      if (!validation.valid) {
        return apiOk(
          {
            saved: false,
            validation,
            companies: [],
          },
          422,
        );
      }

      const inserts = validation.cleanRows.map((row) => ({
        name: row.name,
        category: row.category,
        industry: row.category,
        social_media_url: row.social_media_url,
        email: row.email,
        whatsapp_number: row.whatsapp_number,
        address: row.address,
        official_contact: [row.email, row.whatsapp_number]
          .filter(Boolean)
          .join(" • "),
        pic_private_name: row.pic_private_name,
        pic_private_contact: row.whatsapp_number,
        relation_status: "Penjajakan" as const,
        created_by: auth.userId,
      }));

      const { data: inserted, error: insertErr } = await admin
        .from("company_partners")
        .insert(inserts)
        .select("*");

      if (insertErr || !inserted) {
        throwMappedDbError(insertErr, {
          defaultMessage: "Gagal mengimpor data sponsor",
        });
      }

      return apiOk(
        {
          saved: true,
          validation,
          companies: inserted,
        },
        201,
      );
    }

    const parsed = singleCompanySchema.parse(rawBody);
    if (existingNormSet.has(normalizeCompanyName(parsed.name))) {
      throw new ApiError(
        409,
        `Perusahaan "${parsed.name}" sudah terdaftar di Database Sponsor.`,
        "DUPLICATE_COMPANY_NAME",
      );
    }

    const derivedContact =
      parsed.official_contact ||
      [parsed.email, parsed.whatsapp_number].filter(Boolean).join(" • ");

    const { data, error } = await admin
      .from("company_partners")
      .insert({
        name: parsed.name,
        category: parsed.category,
        industry: parsed.industry || parsed.category,
        social_media_url: parsed.social_media_url,
        email: parsed.email,
        whatsapp_number: parsed.whatsapp_number ?? "",
        address: parsed.address,
        official_contact: derivedContact,
        pic_private_name: parsed.pic_private_name ?? "",
        pic_private_contact:
          parsed.pic_private_contact ?? parsed.whatsapp_number ?? "",
        relation_status: parsed.relation_status,
        created_by: auth.userId,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal menambahkan mitra perusahaan",
      });
    }

    return apiOk({ company: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
