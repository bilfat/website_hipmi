import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const socialLinkSchema = z.object({
  platform: z.string().trim().min(1).max(60),
  url: z.string().trim().min(1).max(300),
});

const createBusinessSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    business_name: z.string().trim().min(2).max(160).optional(),
    category: z.string().trim().min(2).max(100),
    description: z.string().trim().max(1500).optional(),
    short_description: z.string().trim().max(1500).optional(),
    contact_public: nullableTrimmed(150).optional(),
    whatsapp_url: nullableTrimmed(300).optional(),
    instagram_url: nullableTrimmed(300).optional(),
    website_url: nullableTrimmed(300).optional(),
    products_services: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
    social_links: z.array(socialLinkSchema).max(10).optional(),
    image_key: nullableTrimmed(300).optional(),
  })
  .strict();

function buildSocialLinks(parsed: z.infer<typeof createBusinessSchema>): Array<{ platform: string; url: string }> {
  if (parsed.social_links && parsed.social_links.length > 0) {
    return parsed.social_links;
  }
  const links: Array<{ platform: string; url: string }> = [];
  if (parsed.instagram_url) links.push({ platform: "Instagram", url: parsed.instagram_url });
  if (parsed.website_url) links.push({ platform: "Website", url: parsed.website_url });
  return links;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get("public") === "true";

    if (!publicOnly) {
      const auth = await requireAuth(request);
      if (!auth.perms.canManageBusinesses) {
        throw new ApiError(403, "Akses pengajuan bisnis ditolak", "FORBIDDEN");
      }
    }

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("cadre_businesses")
      .select("*")
      .order("created_at", { ascending: false });

    if (publicOnly) {
      query = query.eq("review_status", "approved").eq("publication_status", "published");
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat direktori bisnis kader" });
    }

    const businesses = ((data ?? []) as Array<Record<string, unknown>>).map((b) => {
      const imageUrl = resolvePublicAssetUrl(b.image_key as string | null) ?? null;
      if (!publicOnly) return { ...b, image_url: imageUrl };
      return {
        id: b.id,
        name: b.name,
        category: b.category,
        description: b.description,
        image_url: imageUrl,
        products_services: b.products_services,
        contact_public: b.contact_public,
        social_links: b.social_links,
        review_status: b.review_status,
        publication_status: b.publication_status,
        created_at: b.created_at,
      };
    });

    return apiOk({ businesses });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessKeanggotaan && !auth.perms.canManageBusinesses) {
      throw new ApiError(403, "Hanya kader terverifikasi yang dapat mendaftarkan bisnis", "FORBIDDEN");
    }

    const parsed = createBusinessSchema.parse(await parseJsonBody(request));
    const name = parsed.name ?? parsed.business_name ?? "";
    if (name.length < 2) {
      throw new ApiError(400, "Nama usaha wajib diisi minimal 2 karakter", "VALIDATION_ERROR");
    }

    const description = parsed.description ?? parsed.short_description ?? "";
    const contactPublic = parsed.contact_public ?? parsed.whatsapp_url ?? "";
    const socialLinks = buildSocialLinks(parsed);

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("cadre_businesses")
      .insert({
        owner_user_id: auth.userId,
        name,
        category: parsed.category,
        description,
        contact_public: contactPublic,
        social_links: socialLinks,
        products_services: parsed.products_services ?? [],
        image_key: parsed.image_key ?? null,
        review_status: "draft",
        publication_status: "unpublished",
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal mendaftarkan bisnis kader" });
    }

    return apiOk({ business: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
