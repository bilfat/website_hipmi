import { z } from "zod";
import {
  assertValidId,
  escapeLikePattern,
  nullableTrimmed,
  parseOptionalJsonBody,
  requireCadreVerifier,
  resolveActorName,
  resolveOrGenerateUniqueMemberId,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  fetchMappedUserProfile,
  PROFILE_SELECT_COLUMNS,
  type RawProfileRow,
} from "@/lib/server/bootstrap";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import {
  createUserNotification,
  recordActivityLog,
  recordAuditLog,
} from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const verifyCadreSchema = z
  .object({
    cadre_level: z.coerce.number().int().min(1).max(3).optional(),
    member_id: nullableTrimmed(80).optional(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const { id } = await context.params;
    assertValidId(id, "Cadre ID");

    const rawBody = await parseOptionalJsonBody(request);
    const parsed = verifyCadreSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const { data: targetRow, error: fetchErr } = await admin
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, {
        defaultMessage: "Gagal memuat profil kandidat kader",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Akun kandidat tidak ditemukan",
      });
    }
    if (!targetRow) {
      throw new ApiError(
        404,
        "Akun kandidat tidak ditemukan",
        "USER_NOT_FOUND",
      );
    }

    const target = targetRow as RawProfileRow;
    if (
      target.account_status === "suspended" ||
      target.account_status === "inactive"
    ) {
      throw new ApiError(
        400,
        "Tidak dapat memverifikasi kader pada akun yang nonaktif atau ditangguhkan",
        "ACCOUNT_INACTIVE",
      );
    }

    // Lookup matching cadre_registry row for preset_member_id
    type RegistryMatchRow = {
      id: string;
      preset_member_id: string | null;
      matched_profile_id: string | null;
    };
    let registryMatch: RegistryMatchRow | null = null;

    const { data: regByProfile } = await admin
      .from("cadre_registry")
      .select("id, preset_member_id, matched_profile_id")
      .eq("matched_profile_id", target.id)
      .limit(1)
      .maybeSingle();

    if (regByProfile) {
      registryMatch = regByProfile as RegistryMatchRow;
    } else if (target.nim) {
      const { data: regByNim } = await admin
        .from("cadre_registry")
        .select("id, preset_member_id, matched_profile_id")
        .ilike("nim", escapeLikePattern(target.nim))
        .limit(1)
        .maybeSingle();
      if (regByNim) {
        registryMatch = regByNim as RegistryMatchRow;
      }
    }

    const resolvedMemberId = await resolveOrGenerateUniqueMemberId(admin, {
      userId: target.id,
      nim: target.nim,
      explicitMemberId: parsed.member_id,
      presetMemberId: registryMatch?.preset_member_id,
      existingMemberId: target.member_id,
    });

    const resolvedCadreLevel =
      parsed.cadre_level ??
      (target.cadre_level && target.cadre_level >= 1 ? target.cadre_level : 1);

    const { error: updateErr } = await admin
      .from("profiles")
      .update({
        cadre_status: "verified",
        cadre_level: resolvedCadreLevel,
        member_id: resolvedMemberId,
      })
      .eq("id", target.id);

    if (updateErr) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal memverifikasi akun sebagai kader",
        conflictMessage: "Nomor e-KTA tersebut sudah digunakan oleh kader lain",
        conflictCode: "MEMBER_ID_ALREADY_EXISTS",
      });
    }

    if (registryMatch && registryMatch.matched_profile_id !== target.id) {
      await admin
        .from("cadre_registry")
        .update({ matched_profile_id: target.id })
        .eq("id", registryMatch.id);
    }

    const updatedCadre = await fetchMappedUserProfile(target.id);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await Promise.all([
      createUserNotification({
        userId: target.id,
        category: "cadre",
        title: "Keanggotaan Kader Terverifikasi",
        message: `Selamat! Akun Anda resmi diverifikasi sebagai Kader HIPMI PT. Nomor e-KTA: ${resolvedMemberId}.`,
        sourceRoute: "/personal/keanggotaan",
      }),
      recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "VERIFY_CADRE_ACCOUNT",
        resourceType: "User",
        resourceId: target.id,
        beforeState: {
          cadre_status: target.cadre_status,
          cadre_level: target.cadre_level,
          member_id: target.member_id,
        },
        afterState: {
          cadre_status: "verified",
          cadre_level: resolvedCadreLevel,
          member_id: resolvedMemberId,
        },
      }),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "memverifikasi akun menjadi Kader Resmi",
        target: `${target.name} (${resolvedMemberId})`,
        module: "Verifikasi Kader",
      }),
    ]);

    return apiOk({
      cadre: updatedCadre,
      member_id: resolvedMemberId,
      matched_registry_id: registryMatch?.id ?? null,
    });
  } catch (error) {
    return apiError(error);
  }
}
