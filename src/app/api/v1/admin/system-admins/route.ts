import { z } from "zod";
import {
  escapeLikePattern,
  idParamSchema,
  parseOptionalJsonBody,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  mapProfileRowToUser,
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
import {
  createUserNotification,
  recordActivityLog,
  recordAuditLog,
} from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const grantAdminSchema = z
  .object({
    user_id: idParamSchema.optional(),
    nim: z.string().trim().min(3).max(40).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.user_id || data.nim), {
    message: "user_id atau nim wajib diisi",
    path: ["user_id"],
  });

const revokeAdminBodySchema = z
  .object({
    user_id: idParamSchema.optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("is_system_admin", true)
      .order("name", { ascending: true });

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar Admin Sistem",
      });
    }

    const systemAdmins = ((data ?? []) as RawProfileRow[]).map((row) =>
      mapProfileRowToUser(row),
    );

    return apiOk({ systemAdmins });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const rawBody = await parseJsonBody(request);
    const parsed = grantAdminSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const baseQuery = admin.from("profiles").select(PROFILE_SELECT_COLUMNS);

    const { data: targetRow, error: lookupErr } = parsed.user_id
      ? await baseQuery.eq("id", parsed.user_id).maybeSingle()
      : await baseQuery
          .ilike("nim", escapeLikePattern(parsed.nim ?? ""))
          .limit(1)
          .maybeSingle();

    if (lookupErr) {
      throwMappedDbError(lookupErr, {
        defaultMessage: "Gagal mencari profil akun target",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Pengguna target tidak ditemukan",
      });
    }
    if (!targetRow) {
      throw new ApiError(
        404,
        "Pengguna target tidak ditemukan",
        "USER_NOT_FOUND",
      );
    }

    const target = targetRow as RawProfileRow;
    if (target.account_status !== "active") {
      throw new ApiError(
        400,
        "Akun pengguna harus berstatus aktif sebelum diberi akses Admin Sistem",
        "ACCOUNT_INACTIVE",
      );
    }

    if (target.is_system_admin) {
      return apiOk({
        user: mapProfileRowToUser(target),
        changed: false,
      });
    }

    const { data: updated, error: updateErr } = await admin
      .from("profiles")
      .update({ is_system_admin: true })
      .eq("id", target.id)
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (updateErr || !updated) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal memberikan hak akses Admin Sistem",
      });
    }

    const updatedRow = updated as RawProfileRow;
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "GRANT_SYSTEM_ADMIN",
      resourceType: "User",
      resourceId: target.id,
      beforeState: { is_system_admin: false },
      afterState: { is_system_admin: true },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memberikan hak akses Admin Sistem",
      target: `${updatedRow.name} (${updatedRow.nim ?? updatedRow.email})`,
      module: "Hak Akses Admin",
    });

    await createUserNotification({
      userId: target.id,
      category: "system",
      title: "Hak Akses Admin Sistem Diaktifkan",
      message:
        "Akun Anda kini memiliki akses Panel Admin Sistem HIPMI CENTRAL.",
      sourceRoute: "/admin",
    });

    return apiOk({
      user: mapProfileRowToUser(updatedRow),
      changed: true,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { searchParams } = new URL(request.url);
    const queryUserId = searchParams.get("user_id");
    const rawBody = await parseOptionalJsonBody(request);
    const parsedBody = revokeAdminBodySchema.parse(rawBody);

    const rawTargetId = queryUserId ?? parsedBody.user_id;
    if (!rawTargetId) {
      throw new ApiError(
        400,
        "user_id target wajib disertakan melalui query parameter atau body JSON",
        "USER_ID_REQUIRED",
      );
    }

    const targetUserId = idParamSchema.parse(rawTargetId);

    if (targetUserId === auth.perms.userId) {
      throw new ApiError(
        400,
        "SELF_REVOKE_FORBIDDEN: Tidak dapat mencabut hak akses Admin Sistem milik akun sendiri",
        "SELF_REVOKE_FORBIDDEN",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: targetRow, error: lookupErr } = await admin
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", targetUserId)
      .maybeSingle();

    if (lookupErr) {
      throwMappedDbError(lookupErr, {
        defaultMessage: "Gagal memuat profil Admin Sistem target",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Pengguna target tidak ditemukan",
      });
    }
    if (!targetRow) {
      throw new ApiError(
        404,
        "Pengguna target tidak ditemukan",
        "USER_NOT_FOUND",
      );
    }

    const target = targetRow as RawProfileRow;
    if (!target.is_system_admin) {
      throw new ApiError(
        400,
        "Pengguna target tidak sedang memegang hak akses Admin Sistem",
        "NOT_SYSTEM_ADMIN",
      );
    }

    const { data: activeAdminRows, error: adminsErr } = await admin
      .from("profiles")
      .select("id")
      .eq("is_system_admin", true)
      .eq("account_status", "active");

    if (adminsErr) {
      throwMappedDbError(adminsErr, {
        defaultMessage: "Gagal memverifikasi jumlah Admin Sistem aktif",
      });
    }

    const remainingActiveAdmins = (
      (activeAdminRows ?? []) as Array<{ id: string }>
    ).filter((row) => row.id !== targetUserId);

    if (remainingActiveAdmins.length < 1) {
      throw new ApiError(
        409,
        "Minimal satu Admin Sistem aktif harus tetap tersedia di dalam sistem",
        "LAST_SYSTEM_ADMIN",
      );
    }

    const { data: updated, error: updateErr } = await admin
      .from("profiles")
      .update({ is_system_admin: false })
      .eq("id", targetUserId)
      .select(PROFILE_SELECT_COLUMNS)
      .single();

    if (updateErr || !updated) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal mencabut hak akses Admin Sistem",
      });
    }

    const updatedRow = updated as RawProfileRow;
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "REVOKE_SYSTEM_ADMIN",
      resourceType: "User",
      resourceId: targetUserId,
      beforeState: { is_system_admin: true },
      afterState: { is_system_admin: false },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mencabut hak akses Admin Sistem",
      target: updatedRow.name,
      module: "Hak Akses Admin",
    });

    await createUserNotification({
      userId: targetUserId,
      category: "system",
      title: "Hak Akses Admin Sistem Dicabut",
      message:
        "Hak akses Panel Admin Sistem pada akun Anda telah dicabut oleh Admin Sistem.",
      sourceRoute: "/personal/dashboard",
    });

    return apiOk({
      user: mapProfileRowToUser(updatedRow),
      revoked: true,
    });
  } catch (error) {
    return apiError(error);
  }
}
