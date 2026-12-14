import {
  assertValidId,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import {
  createUserNotification,
  recordActivityLog,
  recordAuditLog,
} from "@/lib/server/logging";
import { unlinkLeadershipOnRoleEnded } from "@/lib/server/leadership-sync";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { BaseRole } from "@/types/domain";

export const dynamic = "force-dynamic";

const ASSIGNMENT_SELECT =
  "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, assigned_by, sk_number, status, started_at, ended_at";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Assignment ID");

    const admin = createSupabaseAdminClient();
    const { data: existingRow, error: fetchErr } = await admin
      .from("cabinet_assignments")
      .select(ASSIGNMENT_SELECT)
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, {
        defaultMessage: "Gagal memuat data penugasan",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Penugasan tidak ditemukan",
      });
    }
    if (!existingRow) {
      throw new ApiError(
        404,
        "Penugasan kabinet tidak ditemukan",
        "ASSIGNMENT_NOT_FOUND",
      );
    }

    const asg = existingRow as {
      id: string;
      user_id: string;
      cabinet_id: string;
      master_position_id: string;
      base_role: BaseRole;
      position_title: string;
      field_id: string | null;
      compartment_id: string | null;
      status: "active" | "ended";
      started_at: string;
      ended_at: string | null;
    };

    if (asg.status === "ended") {
      throw new ApiError(
        409,
        "Penugasan ini sudah berstatus berakhir",
        "ASSIGNMENT_ALREADY_ENDED",
      );
    }

    if (asg.base_role === "staff") {
      const isKakomOfCompartment =
        Boolean(asg.compartment_id) &&
        asg.cabinet_id === auth.perms.activeCabinetId &&
        auth.perms.activeAssignments.some(
          (a) =>
            a.status === "active" &&
            a.base_role === "kakom" &&
            a.compartment_id === asg.compartment_id,
        );

      if (!isKakomOfCompartment) {
        throw new ApiError(
          403,
          "FORBIDDEN: Hanya Kepala Kompartemen aktif pada unit ini yang dapat mengakhiri penugasan Staff",
          "FORBIDDEN",
        );
      }
    } else if (!auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "FORBIDDEN: Hanya Admin Sistem aktif yang dapat mengakhiri penugasan pimpinan/kepala unit",
        "FORBIDDEN",
      );
    }

    const endedAt = new Date().toISOString();
    const { data: updatedRow, error: updateErr } = await admin
      .from("cabinet_assignments")
      .update({
        status: "ended",
        ended_at: endedAt,
      })
      .eq("id", asg.id)
      .select(ASSIGNMENT_SELECT)
      .single();

    if (updateErr || !updatedRow) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal mengakhiri penugasan kabinet",
      });
    }

    await unlinkLeadershipOnRoleEnded(admin, {
      cabinetId: asg.cabinet_id,
      baseRole: asg.base_role,
      userId: asg.user_id,
    });

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await createUserNotification({
      userId: asg.user_id,
      category: "system",
      title: `Penugasan Berakhir: ${asg.position_title}`,
      message: `Masa penugasan Anda sebagai ${asg.position_title} telah diakhiri. Riwayat tetap tersimpan di halaman Keanggotaan.`,
      sourceRoute: "/personal/keanggotaan",
    });

    if (auth.perms.isSystemAdmin && asg.base_role !== "staff") {
      await recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "END_CABINET_ASSIGNMENT",
        resourceType: "CabinetAssignment",
        resourceId: asg.id,
        beforeState: asg,
        afterState: updatedRow,
      });
    }

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action:
        asg.base_role === "staff"
          ? "mengakhiri penugasan Staff Kompartemen"
          : "mengakhiri penugasan struktural kabinet",
      target: asg.position_title,
      module:
        asg.base_role === "staff"
          ? "Workspace Kompartemen"
          : "Penempatan Struktural",
    });

    return apiOk({ assignment: updatedRow });
  } catch (error) {
    return apiError(error);
  }
}
