import { z } from "zod";
import {
  assertValidId,
  emptyStringToNull,
  escapeLikePattern,
  nullableTrimmed,
  optionalNullableId,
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
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { syncLeadershipFromProfileUpdate } from "@/lib/server/leadership-sync";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const patchCadreSchema = z
  .object({
    cadre_level: z.coerce.number().int().min(1).max(3).nullable().optional(),
    cadre_status: z
      .enum([
        "not_verified",
        "candidate",
        "pending_verification",
        "verified",
        "rejected",
      ])
      .optional(),
    member_id: nullableTrimmed(80).optional(),
    name: z.string().trim().min(2).max(150).optional(),
    phone: nullableTrimmed(30).optional(),
    faculty_id: optionalNullableId,
    study_program_id: optionalNullableId,
    study_program: nullableTrimmed(150).optional(),
    batch_year: nullableTrimmed(16).optional(),
    notes: z.string().trim().max(1000).optional(),
    nim: z
      .preprocess(emptyStringToNull, z.string().trim().min(3).max(40).nullable())
      .optional(),
    account_status: z
      .enum(["active", "verification_pending", "inactive", "suspended"])
      .optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Cadre ID");
    if (auth.userId !== id && !auth.perms.canManageCadres) {
      throw new ApiError(
        403,
        "FORBIDDEN: Anda tidak memiliki akses ke profil kader",
        "FORBIDDEN",
      );
    }

    const cadre = await fetchMappedUserProfile(id);
    if (!cadre) {
      throw new ApiError(404, "Kader tidak ditemukan", "USER_NOT_FOUND");
    }

    return apiOk({ cadre });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const { id } = await context.params;
    assertValidId(id, "Cadre ID");

    const rawBody = await parseJsonBody(request);
    if (
      rawBody &&
      typeof rawBody === "object" &&
      !Array.isArray(rawBody) &&
      "is_system_admin" in rawBody
    ) {
      throw new ApiError(
        403,
        "FORBIDDEN: Hak akses Admin Sistem hanya dapat diubah melalui endpoint /api/v1/admin/system-admins",
        "FORBIDDEN",
      );
    }

    const parsed = patchCadreSchema.parse(rawBody);

    if (
      !auth.perms.isSystemAdmin &&
      (parsed.nim !== undefined || parsed.account_status !== undefined)
    ) {
      throw new ApiError(
        403,
        "FORBIDDEN: Hanya Admin Sistem yang berhak mengoreksi NIM atau mengubah status akun",
        "FORBIDDEN",
      );
    }

    if (
      auth.perms.isSystemAdmin &&
      id === auth.perms.userId &&
      parsed.account_status !== undefined &&
      parsed.account_status !== "active"
    ) {
      throw new ApiError(
        400,
        "SELF_SUSPEND_FORBIDDEN: Tidak dapat menangguhkan akun sendiri",
        "SELF_SUSPEND_FORBIDDEN",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: existingRow, error: fetchErr } = await admin
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, {
        defaultMessage: "Gagal memuat profil kader",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Kader tidak ditemukan",
      });
    }
    if (!existingRow) {
      throw new ApiError(404, "Kader tidak ditemukan", "USER_NOT_FOUND");
    }

    const existing = existingRow as RawProfileRow;

    if (parsed.nim !== undefined && parsed.nim !== null) {
      const { data: dupNim, error: nimErr } = await admin
        .from("profiles")
        .select("id")
        .ilike("nim", escapeLikePattern(parsed.nim))
        .neq("id", id)
        .limit(1)
        .maybeSingle();

      if (nimErr) {
        throwMappedDbError(nimErr, {
          defaultMessage: "Gagal memeriksa keunikan NIM",
        });
      }
      if (dupNim) {
        throw new ApiError(
          409,
          "NIM tersebut sudah terdaftar pada akun lain",
          "NIM_ALREADY_EXISTS",
        );
      }
    }

    if (parsed.member_id !== undefined && parsed.member_id !== null) {
      const { data: dupMember, error: memberErr } = await admin
        .from("profiles")
        .select("id")
        .eq("member_id", parsed.member_id)
        .neq("id", id)
        .limit(1)
        .maybeSingle();

      if (memberErr) {
        throwMappedDbError(memberErr, {
          defaultMessage: "Gagal memeriksa keunikan nomor e-KTA",
        });
      }
      if (dupMember) {
        throw new ApiError(
          409,
          "Nomor e-KTA tersebut sudah digunakan oleh kader lain",
          "MEMBER_ID_ALREADY_EXISTS",
        );
      }
    }

    const updates: Record<string, unknown> = {};
    if (parsed.cadre_level !== undefined) {
      updates.cadre_level = parsed.cadre_level;
    }
    if (parsed.cadre_status !== undefined) {
      updates.cadre_status = parsed.cadre_status;
    }
    if (parsed.member_id !== undefined) updates.member_id = parsed.member_id;
    if (parsed.name !== undefined) updates.name = parsed.name;
    if (parsed.phone !== undefined) updates.phone = parsed.phone;
    if (parsed.faculty_id !== undefined) updates.faculty_id = parsed.faculty_id;
    if (parsed.study_program_id !== undefined) {
      updates.study_program_id = parsed.study_program_id;
    }
    if (parsed.study_program !== undefined) {
      updates.study_program = parsed.study_program;
    }
    if (parsed.batch_year !== undefined) updates.batch_year = parsed.batch_year;
    if (auth.perms.isSystemAdmin) {
      if (parsed.nim !== undefined) updates.nim = parsed.nim;
      if (parsed.account_status !== undefined) {
        updates.account_status = parsed.account_status;
      }
    }

    if (
      parsed.cadre_status === "verified" &&
      parsed.member_id === undefined &&
      !existing.member_id
    ) {
      updates.member_id = await resolveOrGenerateUniqueMemberId(admin, {
        userId: id,
        nim: (updates.nim as string | null | undefined) ?? existing.nim,
        existingMemberId: existing.member_id,
      });
    }
    if (
      parsed.cadre_status === "verified" &&
      parsed.cadre_level === undefined &&
      (!existing.cadre_level || existing.cadre_level < 1)
    ) {
      updates.cadre_level = 1;
    }

    if (Object.keys(updates).length === 0 && parsed.notes === undefined) {
      throw new ApiError(
        400,
        "Minimal satu kolom kader harus disertakan untuk diperbarui",
        "EMPTY_UPDATE",
      );
    }

    if (Object.keys(updates).length > 0) {
      const { error: updateErr } = await admin
        .from("profiles")
        .update(updates)
        .eq("id", id);

      if (updateErr) {
        throwMappedDbError(updateErr, {
          defaultMessage: "Gagal memperbarui data kader",
          conflictMessage: "NIM atau nomor e-KTA sudah digunakan",
        });
      }
      await syncLeadershipFromProfileUpdate(admin, id);
    }

    const updatedCadre = await fetchMappedUserProfile(id);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_CADRE",
      resourceType: "User",
      resourceId: id,
      beforeState: {
        cadre_status: existing.cadre_status,
        cadre_level: existing.cadre_level,
        member_id: existing.member_id,
        nim: existing.nim,
      },
      afterState: {
        ...updates,
        ...(parsed.notes ? { notes: parsed.notes } : {}),
      },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui data kader",
      target: updatedCadre?.name ?? existing.name,
      module: "Database Kader",
    });

    return apiOk({ cadre: updatedCadre });
  } catch (error) {
    return apiError(error);
  }
}
