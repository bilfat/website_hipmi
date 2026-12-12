import { z } from "zod";
import {
  assertValidId,
  escapeLikePattern,
  requireCadreVerifier,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  syncProfileWithCadreRegistry,
  type ProfileMatchCandidate,
} from "@/lib/server/cadre-registry-sync";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const patchRegistrySchema = z
  .object({
    nim: z
      .string()
      .trim()
      .min(3, "NIM minimal 3 karakter")
      .max(40, "NIM maksimal 40 karakter")
      .regex(/^[A-Za-z0-9._/-]+$/, "NIM tidak boleh mengandung spasi atau simbol khusus"),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const { id } = await context.params;
    assertValidId(id, "Registry ID");

    const parsed = patchRegistrySchema.parse(await parseJsonBody(request));
    const cleanNim = parsed.nim.trim();

    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from("cadre_registry")
      .select("id, nim, matched_profile_id")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, { defaultMessage: "Gagal memuat data NIM kader" });
    }
    if (!existing) {
      throw new ApiError(404, "Entri NIM kader tidak ditemukan", "NOT_FOUND");
    }

    // Check duplicate NIM in cadre_registry
    const { data: dupRow } = await admin
      .from("cadre_registry")
      .select("id")
      .ilike("nim", escapeLikePattern(cleanNim))
      .neq("id", id)
      .limit(1)
      .maybeSingle();

    if (dupRow) {
      throw new ApiError(
        409,
        `NIM ${cleanNim} sudah terdaftar di Database Kader`,
        "NIM_DUPLICATE",
      );
    }

    // Re-check matching profile in public.profiles
    const { data: matchedProfileRow } = await admin
      .from("profiles")
      .select("id, nim, account_status, cadre_status, cadre_level, member_id")
      .ilike("nim", escapeLikePattern(cleanNim))
      .limit(1)
      .maybeSingle();

    const matchedProfile = (matchedProfileRow ?? null) as ProfileMatchCandidate | null;

    const { data: updated, error: updateErr } = await admin
      .from("cadre_registry")
      .update({
        nim: cleanNim,
        matched_profile_id: matchedProfile?.id ?? null,
      })
      .eq("id", id)
      .select("id, nim, matched_profile_id, imported_at")
      .single();

    if (updateErr || !updated) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal memperbarui NIM kader",
        conflictMessage: `NIM ${cleanNim} sudah terdaftar di Database Kader`,
      });
    }

    let autoVerified = false;
    if (matchedProfile) {
      const syncResult = await syncProfileWithCadreRegistry(
        admin,
        matchedProfile,
        cleanNim,
      );
      autoVerified = syncResult.outcome === "auto_verified";
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_CADRE_REGISTRY_NIM",
      resourceType: "CadreRegistry",
      resourceId: id,
      beforeState: { nim: (existing as { nim: string }).nim },
      afterState: { nim: cleanNim, auto_verified: autoVerified },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui NIM pada Database Kader",
      target: `${(existing as { nim: string }).nim} → ${cleanNim}`,
      module: "Database Kader",
    });

    return apiOk({ entry: updated, autoVerified });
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
    requireCadreVerifier(auth.perms);

    const { id } = await context.params;
    assertValidId(id, "Registry ID");

    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from("cadre_registry")
      .select("id, nim, matched_profile_id")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, { defaultMessage: "Gagal memuat data NIM kader" });
    }
    if (!existing) {
      throw new ApiError(404, "Entri NIM kader tidak ditemukan", "NOT_FOUND");
    }

    const { error: deleteErr } = await admin
      .from("cadre_registry")
      .delete()
      .eq("id", id);

    if (deleteErr) {
      throwMappedDbError(deleteErr, { defaultMessage: "Gagal menghapus NIM dari Database Kader" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "DELETE_CADRE_REGISTRY_NIM",
      resourceType: "CadreRegistry",
      resourceId: id,
      beforeState: existing as Record<string, unknown>,
      afterState: null,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menghapus NIM dari Database Kader",
      target: `NIM ${(existing as { nim: string }).nim}`,
      module: "Database Kader",
    });

    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
