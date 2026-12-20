import { z } from "zod";
import { assertValidId, nullableTrimmed, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { parseRequirementItems, serializeMedpartPackage } from "@/lib/server/medpart-sync";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const packageSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(160),
    type: z.enum(["Gratis", "Berbayar"]).default("Gratis"),
    price: z.number().int().nonnegative().default(0),
    description: z.string().trim().max(1500).optional().default(""),
    benefits: z.array(z.string().trim().min(1).max(200)).max(25).optional().default([]),
    requirements: z.string().trim().max(2000).optional().default(""),
    requirement_items: z.array(z.string().trim().min(1).max(200)).max(25).optional(),
    qris_image_key: nullableTrimmed(300).optional(),
    qris_note: nullableTrimmed(500).optional(),
    is_active: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get("public") === "true";

    if (!publicOnly) {
      const auth = await requireAuth(request);
      if (
        !auth.perms.canReviewMedpart &&
        !auth.perms.canPublishMedpart &&
        !auth.perms.isSystemAdmin
      ) {
        throw new ApiError(403, "Akses master paket media partner ditolak", "FORBIDDEN");
      }
    }

    const admin = createSupabaseAdminClient();
    let query = admin.from("medpart_packages").select("*").order("price", { ascending: true });
    if (publicOnly) query = query.eq("is_active", true);

    const { data, error } = await query;
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal memuat paket media partner" });
    return apiOk({
      packages: ((data ?? []) as Array<Record<string, unknown>>).map(serializeMedpartPackage),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewMedpart && !auth.perms.canPublishMedpart && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Hanya pengelola Medpart yang dapat menambah paket", "FORBIDDEN");
    }

    const parsed = packageSchema.parse(await parseJsonBody(request));
    const isActive = parsed.is_active ?? parsed.active ?? true;
    const reqItems =
      parsed.type === "Gratis"
        ? parseRequirementItems(parsed.requirement_items, parsed.requirements)
        : [];
    const reqText = reqItems.length > 0 ? reqItems.join("\n") : parsed.requirements;

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("medpart_packages")
      .insert({
        name: parsed.name,
        type: parsed.type,
        price: parsed.type === "Gratis" ? 0 : parsed.price,
        description: parsed.description ?? "",
        benefits: parsed.benefits,
        requirement_items: reqItems,
        requirements: parsed.type === "Gratis" ? reqText : "",
        qris_image_key: parsed.type === "Gratis" ? null : (parsed.qris_image_key ?? null),
        qris_note: parsed.type === "Gratis" ? null : (parsed.qris_note ?? null),
        is_active: isActive,
      })
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menambah paket medpart" });
    return apiOk({ package: serializeMedpartPackage(data as Record<string, unknown>) }, 201);
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewMedpart && !auth.perms.canPublishMedpart && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Hanya pengelola Medpart yang dapat mengubah paket", "FORBIDDEN");
    }

    const parsed = packageSchema.parse(await parseJsonBody(request));
    if (!parsed.id) throw new ApiError(400, "id paket wajib diisi", "ID_REQUIRED");
    assertValidId(parsed.id, "Package ID");

    const isActive = parsed.is_active ?? parsed.active ?? true;
    const reqItems =
      parsed.type === "Gratis"
        ? parseRequirementItems(parsed.requirement_items, parsed.requirements)
        : [];
    const reqText = reqItems.length > 0 ? reqItems.join("\n") : parsed.requirements;

    const admin = createSupabaseAdminClient();
    const { data: beforePkg } = await admin
      .from("medpart_packages")
      .select("qris_image_key")
      .eq("id", parsed.id)
      .maybeSingle();

    const updates: Record<string, unknown> = {
      name: parsed.name,
      type: parsed.type,
      price: parsed.type === "Gratis" ? 0 : parsed.price,
      description: parsed.description ?? "",
      benefits: parsed.benefits,
      requirement_items: reqItems,
      requirements: parsed.type === "Gratis" ? reqText : "",
      is_active: isActive,
    };
    if (parsed.type === "Gratis") {
      updates.qris_image_key = null;
      updates.qris_note = null;
    } else {
      if (parsed.qris_image_key !== undefined) updates.qris_image_key = parsed.qris_image_key;
      if (parsed.qris_note !== undefined) updates.qris_note = parsed.qris_note;
    }

    const { data, error } = await admin
      .from("medpart_packages")
      .update(updates)
      .eq("id", parsed.id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui paket medpart" });
    if ("qris_image_key" in updates) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: (beforePkg as { qris_image_key?: string | null } | null)?.qris_image_key,
        newKey: (updates.qris_image_key as string | null | undefined) ?? null,
      });
    }
    return apiOk({ package: serializeMedpartPackage(data as Record<string, unknown>) });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewMedpart && !auth.perms.canPublishMedpart && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Hanya pengelola Medpart yang dapat menghapus paket", "FORBIDDEN");
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id") ?? "";
    assertValidId(id, "Package ID");

    const admin = createSupabaseAdminClient();
    const { data: beforePkg } = await admin
      .from("medpart_packages")
      .select("qris_image_key")
      .eq("id", id)
      .maybeSingle();

    const { error } = await admin.from("medpart_packages").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus paket medpart" });

    await cleanupReplacedR2Object({
      bucketType: "public",
      oldKey: (beforePkg as { qris_image_key?: string | null } | null)?.qris_image_key,
    });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
