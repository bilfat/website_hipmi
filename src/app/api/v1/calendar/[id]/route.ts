import { z } from "zod";
import {
  assertCabinetActive,
  assertValidId,
  optionalNullableId,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertActiveCabinetScope, assertWritableProjectScope } from "@/lib/server/scope-access";
import {
  CALENDAR_CATEGORIES,
  VISIBILITY_VALUES,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const updateCalendarSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    category: z.enum(CALENDAR_CATEGORIES).optional(),
    start_time: z.string().trim().min(8).optional(),
    end_time: z.string().trim().min(8).optional(),
    location: z.string().trim().max(300).optional(),
    description: z.string().trim().max(3000).optional(),
    visibility: z.enum(VISIBILITY_VALUES).optional(),
    field_id: optionalNullableId,
    compartment_id: optionalNullableId,
    project_id: optionalNullableId,
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Calendar Event ID");

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("calendar_events")
      .select(
        "id, cabinet_id, title, category, start_time, end_time, location, description, visibility, field_id, compartment_id, project_id, owner_user_id, created_at, updated_at",
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Agenda kalender tidak ditemukan", "NOT_FOUND");
    }

    const row = data as { visibility: string; cabinet_id: string };
    if (
      row.visibility !== "public" &&
      !auth.perms.isSystemAdmin &&
      (!auth.perms.canAccessOrganization ||
        row.cabinet_id !== auth.perms.activeCabinetId)
    ) {
      throw new ApiError(403, "Agenda ini bersifat internal", "FORBIDDEN");
    }

    return apiOk({ event: data });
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
    const { id } = await context.params;
    assertValidId(id, "Calendar Event ID");
    const parsed = updateCalendarSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("calendar_events")
      .select("id, cabinet_id, owner_user_id, field_id, compartment_id, project_id, start_time, end_time")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Agenda kalender tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      owner_user_id: string;
      field_id: string | null;
      compartment_id: string | null;
      project_id: string | null;
      start_time: string;
      end_time: string;
    };
    const nextStartMs = new Date(parsed.start_time ?? row.start_time).getTime();
    const nextEndMs = new Date(parsed.end_time ?? row.end_time).getTime();
    if (!Number.isFinite(nextStartMs) || !Number.isFinite(nextEndMs) || nextEndMs <= nextStartMs) {
      throw new ApiError(400, "Waktu selesai harus lebih akhir dari waktu mulai", "INVALID_TIME_RANGE");
    }
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);
    if (parsed.project_id) {
      await assertWritableProjectScope(admin, auth.perms, row.cabinet_id, parsed.project_id);
    }

    const isCabinetScopeEvent = !row.field_id && !row.compartment_id && !row.project_id;
    const canEdit =
      (auth.perms.canAccessOrganization && row.owner_user_id === auth.userId) ||
      auth.perms.isSystemAdmin ||
      (auth.perms.isTopManagement && isCabinetScopeEvent) ||
      auth.perms.isSekum ||
      ((auth.perms.isKakom || auth.perms.isStaff) &&
        row.compartment_id !== null &&
        auth.perms.managedCompartmentIds.includes(row.compartment_id));
    if (!canEdit) {
      throw new ApiError(403, "Anda tidak berwenang mengubah agenda ini", "FORBIDDEN");
    }

    const { data, error } = await admin
      .from("calendar_events")
      .update(parsed)
      .eq("id", id)
      .select(
        "id, cabinet_id, title, category, start_time, end_time, location, description, visibility, field_id, compartment_id, project_id, owner_user_id, created_at, updated_at",
      )
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui agenda kalender" });
    }

    return apiOk({ event: data });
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
    const { id } = await context.params;
    assertValidId(id, "Calendar Event ID");

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("calendar_events")
      .select("id, cabinet_id, owner_user_id, field_id, compartment_id, project_id, start_time, end_time")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Agenda kalender tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      cabinet_id: string;
      owner_user_id: string;
      field_id: string | null;
      compartment_id: string | null;
      project_id: string | null;
    };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const isCabinetScopeEvent = !row.field_id && !row.compartment_id && !row.project_id;
    const canDelete =
      (auth.perms.canAccessOrganization && row.owner_user_id === auth.userId) ||
      auth.perms.isSystemAdmin ||
      (auth.perms.isTopManagement && isCabinetScopeEvent) ||
      auth.perms.isSekum ||
      ((auth.perms.isKakom || auth.perms.isStaff) &&
        row.compartment_id !== null &&
        auth.perms.managedCompartmentIds.includes(row.compartment_id));
    if (!canDelete) {
      throw new ApiError(403, "Anda tidak berwenang menghapus agenda ini", "FORBIDDEN");
    }

    const { error } = await admin.from("calendar_events").delete().eq("id", id);
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal menghapus agenda kalender" });
    }

    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
