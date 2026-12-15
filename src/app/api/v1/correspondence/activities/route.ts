import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  isoDateSchema,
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
import { recordActivityLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertActiveCabinetScope,
  assertWritableProjectScope,
} from "@/lib/server/scope-access";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createActivitySchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    activity_name: z.string().trim().min(2).max(200),
    activity_date: isoDateSchema,
    scope_type: z.enum(["project", "compartment", "field"]).optional(),
    project_id: optionalNullableId,
    compartment_id: optionalNullableId,
    field_id: optionalNullableId,
    unit_name: z.string().trim().min(2).max(200).optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const url = new URL(request.url);
    const projectId = url.searchParams.get("project_id");
    const compartmentId = url.searchParams.get("compartment_id");
    const cabinetId = url.searchParams.get("cabinet_id") ?? auth.perms.activeCabinetId;

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("correspondence_activities")
      .select("*")
      .order("activity_date", { ascending: true })
      .order("created_at", { ascending: false });

    if (cabinetId) {
      assertActiveCabinetScope(auth.perms, cabinetId);
      query = query.eq("cabinet_id", cabinetId);
    }
    if (projectId) query = query.eq("project_id", projectId);
    if (compartmentId) query = query.eq("compartment_id", compartmentId);

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar kegiatan persuratan",
      });
    }

    const rows = (data ?? []) as Array<{
      id: string;
      cabinet_id: string;
      project_id: string | null;
      compartment_id: string | null;
      field_id: string | null;
      created_by: string;
    }>;

    const visible = rows.filter((act) => {
      if (auth.perms.isSystemAdmin || auth.perms.isTopManagement || auth.perms.isSekum) {
        return true;
      }
      if (act.created_by === auth.userId) return true;
      if (auth.perms.isBendum) return false;
      if (act.project_id && auth.perms.managedProjectIds.includes(act.project_id)) {
        return true;
      }
      if (
        act.compartment_id &&
        auth.perms.managedCompartmentIds.includes(act.compartment_id)
      ) {
        return true;
      }
      if (act.field_id && auth.perms.managedFieldIds.includes(act.field_id)) {
        return true;
      }
      return false;
    });

    return apiOk({ activities: visible });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (auth.perms.isSekum || !auth.perms.canCreateLetter) {
      throw new ApiError(
        403,
        "Hanya unit pengaju (Kakom, Kabid, atau Pengelola Proker) yang dapat menambahkan kegiatan persuratan",
        "ACTIVITY_FORBIDDEN",
      );
    }

    const parsed = createActivitySchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "Kabinet aktif tidak ditemukan", "NO_ACTIVE_CABINET");
    }

    await assertCabinetActive(admin, cabinetId);
    assertActiveCabinetScope(auth.perms, cabinetId);

    let resolvedScopeType = parsed.scope_type;
    let projectId = parsed.project_id ?? null;
    let compartmentId =
      parsed.compartment_id ?? auth.perms.managedCompartmentId ?? null;
    let fieldId = parsed.field_id ?? auth.perms.managedFieldId ?? null;
    let unitName = parsed.unit_name ?? "";

    if (projectId) {
      await assertWritableProjectScope(admin, auth.perms, cabinetId, projectId);
      const { data: proj } = await admin
        .from("projects")
        .select("id, name, field_id, compartment_id")
        .eq("id", projectId)
        .maybeSingle();
      if (!proj) {
        throw new ApiError(404, "Program kerja tidak ditemukan", "PROJECT_NOT_FOUND");
      }
      resolvedScopeType = "project";
      compartmentId = proj.compartment_id;
      fieldId = proj.field_id;
      if (!unitName) unitName = `Proker: ${proj.name}`;
    } else if (compartmentId || resolvedScopeType === "compartment") {
      resolvedScopeType = "compartment";
      if (!compartmentId) {
        throw new ApiError(400, "Kompartemen unit wajib dipilih", "COMPARTMENT_REQUIRED");
      }
      const canAccessComp =
        auth.perms.isSystemAdmin ||
        auth.perms.isTopManagement ||
        auth.perms.isSekum ||
        auth.perms.managedCompartmentIds.includes(compartmentId);
      const { data: comp } = await admin
        .from("compartments")
        .select("id, name, field_id, cabinet_id")
        .eq("id", compartmentId)
        .maybeSingle();
      if (!comp || comp.cabinet_id !== cabinetId) {
        throw new ApiError(404, "Kompartemen tidak ditemukan", "COMPARTMENT_NOT_FOUND");
      }
      const canAccessViaField =
        comp.field_id && auth.perms.managedFieldIds.includes(comp.field_id);
      if (!canAccessComp && !canAccessViaField) {
        throw new ApiError(403, "Anda tidak berwenang pada kompartemen ini", "FORBIDDEN");
      }
      fieldId = comp.field_id;
      if (!unitName) unitName = comp.name;
    } else if (fieldId || resolvedScopeType === "field") {
      resolvedScopeType = "field";
      if (!fieldId) {
        throw new ApiError(400, "Bidang unit wajib dipilih", "FIELD_REQUIRED");
      }
      const canAccessField =
        auth.perms.isSystemAdmin ||
        auth.perms.isTopManagement ||
        auth.perms.isSekum ||
        auth.perms.managedFieldIds.includes(fieldId);
      if (!canAccessField) {
        throw new ApiError(403, "Anda tidak berwenang pada bidang ini", "FORBIDDEN");
      }
      const { data: fld } = await admin
        .from("fields")
        .select("id, name, cabinet_id")
        .eq("id", fieldId)
        .maybeSingle();
      if (!fld || fld.cabinet_id !== cabinetId) {
        throw new ApiError(404, "Bidang tidak ditemukan", "FIELD_NOT_FOUND");
      }
      if (!unitName) unitName = fld.name;
    } else {
      // Sekum / Topman fallback unit activity
      resolvedScopeType = "compartment";
      if (!auth.perms.isSystemAdmin && !auth.perms.isTopManagement && !auth.perms.isSekum) {
        throw new ApiError(
          400,
          "Pilih proker atau kompartemen untuk kegiatan surat ini",
          "SCOPE_REQUIRED",
        );
      }
      if (!unitName) unitName = "Pengurus Harian / Sekum";
    }

    const { data: inserted, error } = await admin
      .from("correspondence_activities")
      .insert({
        cabinet_id: cabinetId,
        scope_type: resolvedScopeType,
        project_id: projectId,
        compartment_id: compartmentId,
        field_id: fieldId,
        unit_name: unitName,
        created_by: auth.userId,
        activity_name: parsed.activity_name,
        activity_date: parsed.activity_date,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal menyimpan agenda kegiatan persuratan",
      });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan agenda surat kegiatan",
      target: `${parsed.activity_name} (${parsed.activity_date})`,
      module: "Persuratan",
      projectId,
    });

    return apiOk(
      {
        activity: {
          ...inserted,
          creator_name: actorName,
        },
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
