import { z } from "zod";
import {
  assertCabinetActive,
  escapeLikePattern,
  idParamSchema,
  nullableTrimmed,
  optionalNullableId,
  requireSystemAdmin,
  resolveActorName,
  resolveMasterPositionForAssignment,
  STRUCTURAL_LEADERSHIP_ROLES,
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
  recordAuditLog,
} from "@/lib/server/logging";
import { syncLeadershipOnRoleAssigned } from "@/lib/server/leadership-sync";
import { assertCanAssignStructuralRole } from "@/lib/server/permissions";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { BaseRole, CadreStatus, AccountStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

const assignLeadershipSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    user_id: idParamSchema.optional(),
    nim: z.string().trim().min(3).max(40).optional(),
    base_role: z.enum(STRUCTURAL_LEADERSHIP_ROLES),
    master_position_id: optionalNullableId,
    position_title: z.string().trim().min(2).max(150).optional(),
    field_id: optionalNullableId,
    compartment_id: optionalNullableId,
    sk_number: nullableTrimmed(120).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.user_id || data.nim), {
    message: "user_id atau nim wajib disertakan",
    path: ["user_id"],
  });

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const rawBody = await parseJsonBody(request);
    const parsed = assignLeadershipSchema.parse(rawBody);

    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(
        400,
        "cabinet_id wajib disertakan karena tidak ada kabinet aktif",
        "CABINET_ID_REQUIRED",
      );
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);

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

    if (target.account_status !== "active") {
      throw new ApiError(
        400,
        "Akun pengguna target harus berstatus aktif",
        "ACCOUNT_INACTIVE",
      );
    }
    if (target.cadre_status !== "verified") {
      throw new ApiError(
        400,
        "Hanya kader terverifikasi yang dapat ditempatkan ke jabatan struktural",
        "CADRE_NOT_VERIFIED",
      );
    }

    let resolvedFieldId: string | null = parsed.field_id ?? null;
    let resolvedCompartmentId: string | null = parsed.compartment_id ?? null;

    if (parsed.base_role === "kabid") {
      if (!resolvedFieldId) {
        throw new ApiError(
          400,
          "field_id wajib diisi untuk penempatan Kepala Bidang",
          "FIELD_REQUIRED",
        );
      }
      const { data: fieldRow, error: fieldErr } = await admin
        .from("fields")
        .select("id")
        .eq("id", resolvedFieldId)
        .eq("cabinet_id", cabinet.id)
        .maybeSingle();
      if (fieldErr) {
        throwMappedDbError(fieldErr, {
          defaultMessage: "Gagal memvalidasi bidang tujuan",
          treatInvalidUuidAsNotFound: true,
        });
      }
      if (!fieldRow) {
        throw new ApiError(
          404,
          "Bidang tidak ditemukan pada kabinet ini",
          "FIELD_NOT_FOUND",
        );
      }
      resolvedCompartmentId = null;
    } else if (parsed.base_role === "kakom") {
      if (!resolvedCompartmentId) {
        throw new ApiError(
          400,
          "compartment_id wajib diisi untuk penempatan Kepala Kompartemen",
          "COMPARTMENT_REQUIRED",
        );
      }
      const { data: compRow, error: compErr } = await admin
        .from("compartments")
        .select("id, field_id")
        .eq("id", resolvedCompartmentId)
        .eq("cabinet_id", cabinet.id)
        .maybeSingle();
      if (compErr) {
        throwMappedDbError(compErr, {
          defaultMessage: "Gagal memvalidasi kompartemen tujuan",
          treatInvalidUuidAsNotFound: true,
        });
      }
      if (!compRow) {
        throw new ApiError(
          404,
          "Kompartemen tidak ditemukan pada kabinet ini",
          "COMPARTMENT_NOT_FOUND",
        );
      }
      const comp = compRow as { id: string; field_id: string };
      if (resolvedFieldId && resolvedFieldId !== comp.field_id) {
        throw new ApiError(
          400,
          "field_id tidak cocok dengan bidang induk kompartemen",
          "FIELD_MISMATCH",
        );
      }
      resolvedFieldId = comp.field_id;
    } else {
      if (resolvedFieldId) {
        const { data: fieldRow } = await admin
          .from("fields")
          .select("id")
          .eq("id", resolvedFieldId)
          .eq("cabinet_id", cabinet.id)
          .maybeSingle();
        if (!fieldRow) {
          throw new ApiError(
            404,
            "Bidang tidak ditemukan pada kabinet ini",
            "FIELD_NOT_FOUND",
          );
        }
      }
      if (resolvedCompartmentId) {
        const { data: compRow } = await admin
          .from("compartments")
          .select("id")
          .eq("id", resolvedCompartmentId)
          .eq("cabinet_id", cabinet.id)
          .maybeSingle();
        if (!compRow) {
          throw new ApiError(
            404,
            "Kompartemen tidak ditemukan pada kabinet ini",
            "COMPARTMENT_NOT_FOUND",
          );
        }
      }
    }

    // Fetch existing active assignments in the target cabinet
    const { data: activeRows, error: activeErr } = await admin
      .from("cabinet_assignments")
      .select("id, base_role, field_id, compartment_id")
      .eq("user_id", target.id)
      .eq("cabinet_id", cabinet.id)
      .eq("status", "active");

    if (activeErr) {
      throwMappedDbError(activeErr, {
        defaultMessage: "Gagal memeriksa penugasan aktif pengguna",
      });
    }

    const existingActive = (activeRows ?? []) as Array<{
      id: string;
      base_role: BaseRole;
      field_id: string | null;
      compartment_id: string | null;
    }>;

    assertCanAssignStructuralRole(
      auth.perms,
      parsed.base_role,
      resolvedCompartmentId,
      existingActive.map((a) => a.base_role),
    );

    const hasExactSameActive = existingActive.some(
      (a) =>
        a.base_role === parsed.base_role &&
        (a.field_id ?? null) === resolvedFieldId &&
        (a.compartment_id ?? null) === resolvedCompartmentId,
    );
    if (hasExactSameActive) {
      throw new ApiError(
        409,
        "Pengguna sudah memegang penugasan aktif yang sama pada kabinet ini",
        "DUPLICATE_ASSIGNMENT",
      );
    }

    const masterPos = await resolveMasterPositionForAssignment(
      admin,
      cabinet.id,
      parsed.base_role,
      parsed.master_position_id,
    );

    const positionTitle = parsed.position_title ?? masterPos.title;

    const { data: inserted, error: insertErr } = await admin
      .from("cabinet_assignments")
      .insert({
        user_id: target.id,
        cabinet_id: cabinet.id,
        master_position_id: masterPos.id,
        base_role: parsed.base_role,
        position_title: positionTitle,
        field_id: resolvedFieldId,
        compartment_id: resolvedCompartmentId,
        assigned_by: auth.userId,
        sk_number: parsed.sk_number ?? null,
        status: "active",
      })
      .select(
        "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, assigned_by, sk_number, status, started_at, ended_at",
      )
      .single();

    if (insertErr || !inserted) {
      throwMappedDbError(insertErr, {
        defaultMessage: "Gagal menyimpan penugasan kepemimpinan kabinet",
        conflictMessage:
          "Konflik penugasan kepemimpinan (Bendahara Umum dan Sekretaris Umum saling eksklusif)",
        conflictCode: "ROLE_CONFLICT",
      });
    }

    const asgRow = inserted as { id: string };
    await syncLeadershipOnRoleAssigned(admin, {
      cabinetId: cabinet.id,
      leaderRole: parsed.base_role,
      targetUserId: target.id,
    });
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await createUserNotification({
      userId: target.id,
      category: "system",
      title: `Penempatan Jabatan: ${positionTitle}`,
      message: `Anda telah ditetapkan sebagai ${positionTitle} pada ${cabinet.name}.`,
      sourceRoute: "/personal/keanggotaan",
    });

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "ASSIGN_LEADERSHIP_ROLE",
      resourceType: "CabinetAssignment",
      resourceId: asgRow.id,
      beforeState: null,
      afterState: inserted,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menetapkan jabatan pimpinan kabinet",
      target: `${target.name} -> ${positionTitle}`,
      module: "Penempatan Struktural",
    });

    return apiOk({ assignment: inserted }, 201);
  } catch (error) {
    return apiError(error);
  }
}
