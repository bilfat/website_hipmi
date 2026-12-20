import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const socialLinkSchema = z.object({
  platform: z.string().trim().min(1).max(60),
  url: z.string().trim().min(1).max(300),
});

const updateBusinessSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    business_name: z.string().trim().min(2).max(160).optional(),
    category: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(1500).optional(),
    short_description: z.string().trim().max(1500).optional(),
    contact_public: nullableTrimmed(150).optional(),
    whatsapp_url: nullableTrimmed(300).optional(),
    instagram_url: nullableTrimmed(300).optional(),
    website_url: nullableTrimmed(300).optional(),
    products_services: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
    social_links: z.array(socialLinkSchema).max(10).optional(),
    image_key: nullableTrimmed(300).optional(),
    review_status: z
      .enum(["draft", "in_review", "revision_needed", "approved", "rejected"])
      .optional(),
    publication_status: z.enum(["unpublished", "published"]).optional(),
    reviewer_notes: nullableTrimmed(1000).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Business ID");

    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from("cadre_businesses")
      .select("id, owner_user_id, review_status, publication_status, image_key")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, { defaultMessage: "Gagal memeriksa data bisnis" });
    }
    if (!existing) {
      throw new ApiError(404, "Bisnis kader tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      owner_user_id: string;
      review_status: string;
      publication_status: string;
      image_key: string | null;
    };
    const isOwner = row.owner_user_id === auth.userId;
    const isCurator = auth.perms.canManageBusinesses;

    if (!isOwner && !isCurator) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah bisnis ini", "FORBIDDEN");
    }

    const parsed = updateBusinessSchema.parse(await parseJsonBody(request));

    if (!isCurator && (parsed.review_status !== undefined || parsed.publication_status !== undefined || parsed.reviewer_notes !== undefined)) {
      throw new ApiError(403, "Hanya Kompartemen Bisnis yang dapat mengubah status kurasi/publikasi", "FORBIDDEN");
    }

    const updates: Record<string, unknown> = {};
    const resolvedName = parsed.name ?? parsed.business_name;
    if (resolvedName !== undefined) updates.name = resolvedName;
    if (parsed.category !== undefined) updates.category = parsed.category;
    const resolvedDesc = parsed.description ?? parsed.short_description;
    if (resolvedDesc !== undefined) updates.description = resolvedDesc;
    const resolvedContact = parsed.contact_public ?? parsed.whatsapp_url;
    if (resolvedContact !== undefined) updates.contact_public = resolvedContact ?? "";
    if (parsed.products_services !== undefined) updates.products_services = parsed.products_services;
    if (parsed.image_key !== undefined) updates.image_key = parsed.image_key;

    if (parsed.social_links !== undefined) {
      updates.social_links = parsed.social_links;
    } else if (parsed.instagram_url !== undefined || parsed.website_url !== undefined) {
      const links: Array<{ platform: string; url: string }> = [];
      if (parsed.instagram_url) links.push({ platform: "Instagram", url: parsed.instagram_url });
      if (parsed.website_url) links.push({ platform: "Website", url: parsed.website_url });
      updates.social_links = links;
    }

    if (isCurator) {
      if (parsed.review_status !== undefined) {
        updates.review_status = parsed.review_status;
        updates.reviewer_user_id = auth.userId;
        if (parsed.review_status !== "approved") {
          updates.publication_status = "unpublished";
        }
      }
      if (parsed.publication_status !== undefined) {
        const nextReviewStatus = (updates.review_status as string | undefined) ?? row.review_status;
        if (parsed.publication_status === "published" && nextReviewStatus !== "approved") {
          throw new ApiError(
            409,
            "Bisnis hanya dapat dipublikasikan setelah disetujui (approved)",
            "BUSINESS_NOT_APPROVED",
          );
        }
        updates.publication_status = parsed.publication_status;
        if (parsed.publication_status === "published") {
          updates.published_at = new Date().toISOString();
        }
      }
      if (parsed.reviewer_notes !== undefined) {
        updates.reviewer_notes = parsed.reviewer_notes;
      }
    }

    if (Object.keys(updates).length === 0) {
      throw new ApiError(400, "Minimal satu kolom harus diperbarui", "EMPTY_UPDATE");
    }

    const { data, error } = await admin
      .from("cadre_businesses")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui bisnis kader" });
    if (parsed.image_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: row.image_key,
        newKey: parsed.image_key,
      });
    }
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
    const { id } = await context.params;
    assertValidId(id, "Business ID");

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("cadre_businesses")
      .select("id, owner_user_id, image_key")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Bisnis kader tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as { id: string; owner_user_id: string; image_key: string | null };
    if (row.owner_user_id !== auth.userId && !auth.perms.canManageBusinesses) {
      throw new ApiError(403, "Anda tidak memiliki izin menghapus bisnis kader", "FORBIDDEN");
    }

    const { error } = await admin.from("cadre_businesses").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus bisnis kader" });

    await cleanupReplacedR2Object({
      bucketType: "public",
      oldKey: row.image_key,
    });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
