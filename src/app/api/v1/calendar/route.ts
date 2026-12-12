import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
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
import { assertWritableProjectScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/server/supabase";
import {
  CALENDAR_CATEGORIES,
  resolveActorName,
  VISIBILITY_VALUES,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createCalendarSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    title: z.string().trim().min(2).max(200),
    category: z.enum(CALENDAR_CATEGORIES).optional().default("Lainnya"),
    start_time: z.string().trim().min(8),
    end_time: z.string().trim().min(8),
    location: z.string().trim().max(300).optional().default(""),
    description: z.string().trim().max(3000).optional().default(""),
    visibility: z.enum(VISIBILITY_VALUES).optional().default("internal"),
    field_id: optionalNullableId,
    compartment_id: optionalNullableId,
    project_id: optionalNullableId,
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const cabinetId = searchParams.get("cabinet_id");
    const compartmentId = searchParams.get("compartment_id");
    const projectId = searchParams.get("project_id");

    const db = auth.perms.isSystemAdmin
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();
    let query = db
      .from("calendar_events")
      .select(
        "id, cabinet_id, title, category, start_time, end_time, location, description, visibility, field_id, compartment_id, project_id, owner_user_id, created_at, updated_at",
      )
      .order("start_time", { ascending: true });

    if (cabinetId) query = query.eq("cabinet_id", cabinetId);
    if (compartmentId) query = query.eq("compartment_id", compartmentId);
    if (projectId) query = query.eq("project_id", projectId);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      query = query.eq("visibility", "public");
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat kalender organisasi" });
    }

    const events = (data ?? []).filter((row) =>
      auth.perms.isSystemAdmin || row.visibility === "public" ||
      (auth.perms.canAccessOrganization && row.cabinet_id === auth.perms.activeCabinetId),
    );
    return apiOk({ events });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin menambahkan agenda kalender", "FORBIDDEN");
    }

    const parsed = createCalendarSchema.parse(await parseJsonBody(request));
    const startMs = new Date(parsed.start_time).getTime();
    const endMs = new Date(parsed.end_time).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      throw new ApiError(400, "Waktu selesai harus lebih akhir dari waktu mulai", "INVALID_TIME_RANGE");
    }
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    await assertWritableProjectScope(admin, auth.perms, cabinet.id, parsed.project_id);

    const { data, error } = await admin
      .from("calendar_events")
      .insert({
        cabinet_id: cabinet.id,
        title: parsed.title,
        category: parsed.category,
        start_time: parsed.start_time,
        end_time: parsed.end_time,
        location: parsed.location,
        description: parsed.description,
        visibility: parsed.visibility,
        field_id: parsed.field_id ?? null,
        compartment_id: parsed.compartment_id ?? null,
        project_id: parsed.project_id ?? null,
        owner_user_id: auth.userId,
      })
      .select(
        "id, cabinet_id, title, category, start_time, end_time, location, description, visibility, field_id, compartment_id, project_id, owner_user_id, created_at, updated_at",
      )
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menambahkan agenda kalender" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan agenda kalender",
      target: parsed.title,
      module: "Kalender Organisasi",
    });

    return apiOk({ event: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
