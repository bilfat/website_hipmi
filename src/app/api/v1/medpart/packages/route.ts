import { z } from "zod";
import { assertValidId, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const packageSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(160),
    type: z.enum(["Gratis", "Berbayar"]).default("Gratis"),
    price: z.number().int().nonnegative().default(0),
    benefits: z.array(z.string().trim().min(1).max(200)).max(20).optional().default([]),
    requirements: z.string().trim().max(1000).optional().default(""),
    is_active: z.boolean().optional().default(true),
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
    return apiOk({ packages: data ?? [] });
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
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("medpart_packages")
      .insert({
        name: parsed.name,
        type: parsed.type,
        price: parsed.type === "Gratis" ? 0 : parsed.price,
        benefits: parsed.benefits,
        requirements: parsed.requirements,
        is_active: parsed.is_active,
      })
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menambah paket medpart" });
    return apiOk({ package: data }, 201);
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

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("medpart_packages")
      .update({
        name: parsed.name,
        type: parsed.type,
        price: parsed.type === "Gratis" ? 0 : parsed.price,
        benefits: parsed.benefits,
        requirements: parsed.requirements,
        is_active: parsed.is_active,
      })
      .eq("id", parsed.id)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal memperbarui paket medpart" });
    return apiOk({ package: data });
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
    const { error } = await admin.from("medpart_packages").delete().eq("id", id);
    if (error) throwMappedDbError(error, { defaultMessage: "Gagal menghapus paket medpart" });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
