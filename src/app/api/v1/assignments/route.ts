import {
  assertValidId,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const ASSIGNMENT_SELECT =
  "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, assigned_by, sk_number, status, started_at, ended_at";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const { searchParams } = new URL(request.url);

    const cabinetId = searchParams.get("cabinet_id");
    const status = searchParams.get("status");
    const compartmentId = searchParams.get("compartment_id");
    const fieldId = searchParams.get("field_id");
    const userIdParam = searchParams.get("user_id");
    const baseRoleParam = searchParams.get("base_role");

    const canReadAllAssignments =
      auth.perms.isSystemAdmin ||
      auth.perms.isTopManagement ||
      auth.perms.isSekum ||
      auth.perms.isBendum ||
      auth.perms.isKabid ||
      auth.perms.isKakom ||
      (auth.perms.isStaff && auth.perms.managedCompartmentIds.length > 0);

    if (!canReadAllAssignments && userIdParam && userIdParam !== auth.userId) {
      throw new ApiError(
        403,
        "FORBIDDEN: Anda hanya dapat melihat riwayat penugasan milik sendiri",
        "FORBIDDEN",
      );
    }

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("cabinet_assignments")
      .select(ASSIGNMENT_SELECT)
      .order("started_at", { ascending: false });

    if (!canReadAllAssignments) {
      query = query.eq("user_id", auth.userId);
    } else if (userIdParam) {
      assertValidId(userIdParam, "User ID");
      query = query.eq("user_id", userIdParam);
    }

    if (cabinetId) {
      assertValidId(cabinetId, "Cabinet ID");
      query = query.eq("cabinet_id", cabinetId);
    }
    if (status) {
      if (status !== "active" && status !== "ended") {
        throw new ApiError(
          400,
          "Filter status harus 'active' atau 'ended'",
          "INVALID_STATUS",
        );
      }
      query = query.eq("status", status);
    }
    if (compartmentId) {
      assertValidId(compartmentId, "Compartment ID");
      query = query.eq("compartment_id", compartmentId);
    }
    if (fieldId) {
      assertValidId(fieldId, "Field ID");
      query = query.eq("field_id", fieldId);
    }
    if (baseRoleParam) {
      query = query.eq("base_role", baseRoleParam);
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar penugasan kabinet",
      });
    }

    return apiOk({ assignments: data ?? [] });
  } catch (error) {
    return apiError(error);
  }
}
