import { z } from "zod";
import { nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const createBusinessSchema = z
  .object({
    business_name: z.string().trim().min(2).max(160),
    category: z.string().trim().min(2).max(100),
    short_description: z.string().trim().max(1500).optional().default(""),
    instagram_url: nullableTrimmed(300).optional(),
    whatsapp_url: nullableTrimmed(300).optional(),
    website_url: nullableTrimmed(300).optional(),
    image_key: nullableTrimmed(300).optional(),
  })
  .strict();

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
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("cadre_businesses")
      .insert({
        owner_user_id: auth.userId,
        business_name: parsed.business_name,
        category: parsed.category,
        short_description: parsed.short_description,
        instagram_url: parsed.instagram_url ?? null,
        whatsapp_url: parsed.whatsapp_url ?? null,
        website_url: parsed.website_url ?? null,
        image_key: parsed.image_key ?? null,
        publication_status: auth.perms.canManageBusinesses ? "published" : "pending_review",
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
