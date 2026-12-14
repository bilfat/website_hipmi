import { z } from "zod";
import {
  assertValidId,
  emptyStringToNull,
  escapeLikePattern,
  nullableTrimmed,
  optionalNullableId,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  mapProfileRowToUser,
  PROFILE_SELECT_COLUMNS,
  type RawProfileRow,
} from "@/lib/server/bootstrap";
import { syncProfileWithCadreRegistry } from "@/lib/server/cadre-registry-sync";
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

const adminPatchUserSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    phone: nullableTrimmed(30).optional(),
    faculty_id: optionalNullableId,
    study_program_id: optionalNullableId,
    study_program: nullableTrimmed(150).optional(),
    batch_year: nullableTrimmed(16).optional(),
    account_status: z
      .enum(["active", "verification_pending", "inactive", "suspended"])
      .optional(),
    nim: z
      .preprocess(emptyStringToNull, z.string().trim().min(3).max(40).nullable())
      .optional(),
    cadre_status: z
      .enum([
        "not_verified",
        "candidate",
        "pending_verification",
        "verified",
        "rejected",
      ])
      .optional(),
    cadre_level: z.coerce.number().int().min(1).max(3).nullable().optional(),
    member_id: nullableTrimmed(80).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id } = await context.params;
    assertValidId(id, "User ID");

    const rawBody = await parseJsonBody(request);
    const parsed = adminPatchUserSchema.parse(rawBody);

    if (
      id === auth.perms.userId &&
      parsed.account_status !== undefined &&
      parsed.account_status !== "active"
    ) {
      throw new ApiError(
        400,
        "SELF_SUSPEND_FORBIDDEN: Admin Sistem tidak dapat menangguhkan atau menonaktifkan akun sendiri",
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
        defaultMessage: "Gagal memuat profil pengguna",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Pengguna tidak ditemukan",
      });
    }
    if (!existingRow) {
      throw new ApiError(404, "Pengguna tidak ditemukan", "USER_NOT_FOUND");
    }

    const existing = existingRow as RawProfileRow;

    if (parsed.nim !== undefined && parsed.nim !== null) {
      const { data: dupNimRow, error: nimErr } = await admin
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
      if (dupNimRow) {
        throw new ApiError(
          409,
          "NIM tersebut sudah terdaftar pada akun lain",
          "NIM_ALREADY_EXISTS",
        );
      }
    }

    if (parsed.member_id !== undefined && parsed.member_id !== null) {
      const { data: dupMemberRow, error: memberErr } = await admin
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
      if (dupMemberRow) {
        throw new ApiError(
          409,
          "Nomor e-KTA tersebut sudah digunakan oleh kader lain",
          "MEMBER_ID_ALREADY_EXISTS",
        );
      }
    }

    const updates: Record<string, unknown> = {};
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
    if (parsed.account_status !== undefined) {
      updates.account_status = parsed.account_status;
    }
    if (parsed.nim !== undefined) updates.nim = parsed.nim;
    if (parsed.cadre_status !== undefined) {
      updates.cadre_status = parsed.cadre_status;
    }
    if (parsed.cadre_level !== undefined) {
      updates.cadre_level = parsed.cadre_level;
    }
    if (parsed.member_id !== undefined) updates.member_id = parsed.member_id;

    if (Object.keys(updates).length === 0) {
      throw new ApiError(
        400,
        "Minimal satu kolom pengguna harus disertakan untuk diperbarui",
        "EMPTY_UPDATE",
      );
    }

    const { data: updatedRow, error: updateErr } = await admin
      .from("profiles")
      .update(updates)
      .eq("id", id)
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (updateErr || !updatedRow) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal memperbarui data pengguna",
        conflictMessage: "NIM atau nomor e-KTA sudah digunakan oleh akun lain",
        conflictCode: "CONFLICT",
      });
    }

    let updated = updatedRow as RawProfileRow;

    // When Admin activates an account that was waiting for email verification,
    // also confirm email in Supabase Auth so the user can sign in cleanly.
    if (
      parsed.account_status === "active" &&
      existing.account_status === "verification_pending"
    ) {
      try {
        const authAdmin = admin.auth?.admin as
          | {
              updateUserById?: (
                userId: string,
                attributes: { email_confirm?: boolean },
              ) => Promise<unknown>;
            }
          | undefined;
        if (typeof authAdmin?.updateUserById === "function") {
          await authAdmin.updateUserById(id, { email_confirm: true });
        }
      } catch (confirmErr) {
        console.warn("[admin/users PATCH] Failed to sync auth email_confirm:", confirmErr);
      }
    }

    await syncLeadershipFromProfileUpdate(admin, id);

    // Automatic cadre sync: if Admin updated/kept NIM and it matches cadre_registry
    // (unless explicitly set to 'rejected' or already 'verified')
    const effectiveNimForSync = parsed.nim ?? updated.nim;
    const nimChanged =
      parsed.nim !== undefined &&
      parsed.nim !== null &&
      parsed.nim.trim().toLowerCase() !== (existing.nim ?? "").trim().toLowerCase();
    const shouldCheckRegistry =
      Boolean(effectiveNimForSync) &&
      parsed.cadre_status !== "rejected" &&
      updated.cadre_status !== "verified" &&
      (nimChanged || parsed.cadre_status === undefined || parsed.cadre_status === "not_verified");

    if (shouldCheckRegistry && effectiveNimForSync) {
      const { data: matchedReg } = await admin
        .from("cadre_registry")
        .select("id, preset_member_id")
        .ilike("nim", escapeLikePattern(effectiveNimForSync))
        .limit(1)
        .maybeSingle();

      if (matchedReg) {
        await admin
          .from("cadre_registry")
          .update({ matched_profile_id: id })
          .eq("id", (matchedReg as { id: string }).id)
          .is("matched_profile_id", null);

        const syncRes = await syncProfileWithCadreRegistry(
          admin,
          {
            id,
            nim: updated.nim,
            account_status: updated.account_status,
            cadre_status: updated.cadre_status,
            cadre_level: updated.cadre_level,
            member_id: updated.member_id,
          },
          effectiveNimForSync,
          (matchedReg as { preset_member_id?: string | null }).preset_member_id,
        );

        if (syncRes.outcome === "auto_verified") {
          updated = {
            ...updated,
            cadre_status: "verified",
            cadre_level: updated.cadre_level ?? 1,
            member_id: syncRes.memberId ?? updated.member_id,
          };
        }
      }
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "ADMIN_UPDATE_USER",
      resourceType: "User",
      resourceId: id,
      beforeState: {
        nim: existing.nim,
        account_status: existing.account_status,
        cadre_status: existing.cadre_status,
        cadre_level: existing.cadre_level,
        member_id: existing.member_id,
      },
      afterState: {
        nim: updated.nim,
        account_status: updated.account_status,
        cadre_status: updated.cadre_status,
        cadre_level: updated.cadre_level,
        member_id: updated.member_id,
      },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui data akun/NIM pengguna",
      target: `${updated.name} (NIM: ${updated.nim ?? "-"})`,
      module: "Manajemen Pengguna",
    });

    return apiOk({ user: mapProfileRowToUser(updated) });
  } catch (error) {
    return apiError(error);
  }
}
