import { z } from "zod";
import {
  assertCabinetActive,
  escapeLikePattern,
  idParamSchema,
  optionalNullableId,
  resolveActorName,
  resolveMasterPositionForAssignment,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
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
} from "@/lib/server/logging";
import { assertCanAssignStructuralRole } from "@/lib/server/permissions";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { AccountStatus, BaseRole, CadreStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

const assignStaffSchema = z
  .object({
    compartment_id: idParamSchema,
    user_id: idParamSchema.optional(),
    nim: z.string().trim().min(3).max(40).optional(),
    cabinet_id: idParamSchema.optional(),
    master_position_id: optionalNullableId,
    position_title: z.string().trim().min(2).max(150).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.user_id || data.nim), {
    message: "user_id atau nim wajib disertakan",
    path: ["user_id"],
  });

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    const rawBody = await parseJsonBody(request);
    const parsed = assignStaffSchema.parse(rawBody);

    // Enforce Kakom ownership of compartment_id BEFORE querying target user data
    assertCanAssignStructuralRole(
      auth.perms,
      "staff",
      parsed.compartment_id,
      [],
    );

    const admin = createSupabaseAdminClient();
    const { data: compRow, error: compErr } = await admin
      .from("compartments")
      .select("id, cabinet_id, field_id, name")
      .eq("id", parsed.compartment_id)
      .maybeSingle();

    if (compErr) {
      throwMappedDbError(compErr, {
        defaultMessage: "Gagal memuat data kompartemen",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Kompartemen tidak ditemukan",
      });
    }
    if (!compRow) {
      throw new ApiError(
        404,
        "Kompartemen tidak ditemukan",
        "COMPARTMENT_NOT_FOUND",
      );
    }

    const compartment = compRow as {
      id: string;
      cabinet_id: string;
      field_id: string;
      name: string;
    };

    if (parsed.cabinet_id && parsed.cabinet_id !== compartment.cabinet_id) {
      throw new ApiError(
        400,
        "cabinet_id tidak sesuai dengan kompartemen target",
        "CABINET_MISMATCH",
      );
    }

    const cabinet = await assertCabinetActive(admin, compartment.cabinet_id);

    // Lookup target user by user_id or nim
    const profileQuery = admin
      .from("profiles")
      .select("id, name, email, nim, account_status, cadre_status");
    const { data: targetProfile, error: targetErr } = parsed.user_id
      ? await profileQuery.eq("id", parsed.user_id).maybeSingle()
      : await profileQuery
          .ilike("nim", escapeLikePattern(parsed.nim ?? ""))
          .limit(1)
          .maybeSingle();

    if (targetErr) {
      throwMappedDbError(targetErr, {
        defaultMessage: "Gagal mencari profil kader target",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Pengguna target tidak ditemukan",
      });
    }
    if (!targetProfile) {
      throw new ApiError(
        404,
        "Pengguna target tidak ditemukan",
        "USER_NOT_FOUND",
      );
    }

    const target = targetProfile as {
      id: string;
      name: string;
      email: string;
      nim: string | null;
      account_status: AccountStatus;
      cadre_status: CadreStatus;
    };

    if (target.cadre_status !== "verified") {
      throw new ApiError(
        400,
        "Hanya kader terverifikasi (cadre_status = 'verified') yang dapat ditunjuk menjadi Staff Kompartemen",
        "CADRE_NOT_VERIFIED",
      );
    }
    if (target.account_status !== "active") {
      throw new ApiError(
        400,
        "Akun pengguna target harus berstatus aktif",
        "ACCOUNT_INACTIVE",
      );
    }

    const { data: existingRows, error: existingErr } = await admin
      .from("cabinet_assignments")
      .select("id, base_role, compartment_id")
      .eq("user_id", target.id)
      .eq("cabinet_id", cabinet.id)
      .eq("status", "active");

    if (existingErr) {
      throwMappedDbError(existingErr, {
        defaultMessage: "Gagal memeriksa penugasan aktif pengguna",
      });
    }

    const existingActive = (existingRows ?? []) as Array<{
      id: string;
      base_role: BaseRole;
      compartment_id: string | null;
    }>;

    assertCanAssignStructuralRole(
      auth.perms,
      "staff",
      compartment.id,
      existingActive.map((a) => a.base_role),
    );

    const alreadyActiveStaff = existingActive.some(
      (a) => a.base_role === "staff" && a.compartment_id === compartment.id,
    );
    if (alreadyActiveStaff) {
      throw new ApiError(
        409,
        "Kader sudah menjabat sebagai Staff aktif pada kompartemen ini",
        "DUPLICATE_ASSIGNMENT",
      );
    }

    if (existingActive.length > 0) {
      throw new ApiError(
        409,
        "Akun ini sudah memiliki jabatan struktural aktif di kabinet dan tidak dapat ditunjuk sebagai Staff Kompartemen",
        "ROLE_CONFLICT",
      );
    }

    const masterPos = await resolveMasterPositionForAssignment(
      admin,
      cabinet.id,
      "staff",
      parsed.master_position_id,
    );

    const positionTitle = parsed.position_title ?? `Staff ${compartment.name}`;

    const { data: inserted, error: insertErr } = await admin
      .from("cabinet_assignments")
      .insert({
        user_id: target.id,
        cabinet_id: cabinet.id,
        master_position_id: masterPos.id,
        base_role: "staff",
        position_title: positionTitle,
        field_id: compartment.field_id,
        compartment_id: compartment.id,
        assigned_by: auth.userId,
        sk_number: null,
        status: "active",
      })
      .select(
        "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, assigned_by, sk_number, status, started_at, ended_at",
      )
      .single();

    if (insertErr || !inserted) {
      throwMappedDbError(insertErr, {
        defaultMessage: "Gagal menunjuk Staff Kompartemen",
      });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await createUserNotification({
      userId: target.id,
      category: "system",
      title: `Penugasan Staff: ${compartment.name}`,
      message: `Anda telah ditunjuk sebagai ${positionTitle} di ${compartment.name} (${cabinet.name}).`,
      sourceRoute: `/workspace/${compartment.id}`,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menunjuk Staff Kompartemen",
      target: `${target.name} -> ${compartment.name}`,
      module: "Workspace Kompartemen",
    });

    return apiOk({ assignment: inserted }, 201);
  } catch (error) {
    return apiError(error);
  }
}
