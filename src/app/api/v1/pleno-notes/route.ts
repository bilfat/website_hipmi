import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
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
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createPlenoSchema = z
  .object({
    compartment_id: idParamSchema,
    calendar_event_id: optionalNullableId,
    title: z.string().trim().min(2).max(200),
    meeting_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    leader_name: z.string().trim().min(2).max(150),
    summary: z.string().trim().max(4000).optional().default(""),
    decisions: z.array(z.string().trim().min(1).max(500)).optional().default([]),
    follow_ups: z.array(z.string().trim().min(1).max(500)).optional().default([]),
    deadline: nullableTrimmed(20).optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses notulen pleno ditolak", "FORBIDDEN");
    }

    const { searchParams } = new URL(request.url);
    const compartmentId = searchParams.get("compartment_id");
    const cabinetId = searchParams.get("cabinet_id");

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("pleno_notes")
      .select(
        "id, cabinet_id, compartment_id, calendar_event_id, title, meeting_date, leader_name, summary, decisions, follow_ups, deadline, created_by, created_at, updated_at",
      )
      .order("meeting_date", { ascending: false });

    if (compartmentId) query = query.eq("compartment_id", compartmentId);
    if (!auth.perms.isSystemAdmin) query = query.eq("cabinet_id", auth.perms.activeCabinetId ?? "");
    if (cabinetId) query = query.eq("cabinet_id", cabinetId);

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat notulen pleno" });
    }

    // Scope visibility for Kakom/Staff/Kabid
    const rows = (data ?? []) as Array<{ compartment_id: string }>;
    const canSeeAll =
      auth.perms.isSystemAdmin ||
      auth.perms.isTopManagement ||
      auth.perms.isSekum;

    let allowed = rows;
    if (!canSeeAll) {
      const compSet = new Set(auth.perms.managedCompartmentIds);
      if (auth.perms.isKabid && auth.perms.managedFieldIds.length > 0) {
        const { data: fieldComps } = await admin
          .from("compartments")
          .select("id")
          .in("field_id", auth.perms.managedFieldIds);
        for (const fc of fieldComps ?? []) compSet.add((fc as { id: string }).id);
      }
      allowed = rows.filter((r) => compSet.has(r.compartment_id));
    }

    return apiOk({ notes: allowed });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    const parsed = createPlenoSchema.parse(await parseJsonBody(request));

    const canWrite =
      (auth.perms.isKakom || auth.perms.isStaff) &&
      auth.perms.managedCompartmentIds.includes(parsed.compartment_id);
    if (!canWrite) {
      throw new ApiError(
        403,
        "Hanya Kepala Kompartemen atau Staff aktif kompartemen tersebut yang dapat mencatat notulen pleno",
        "PLENO_WRITE_FORBIDDEN",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: comp } = await admin
      .from("compartments")
      .select("id, cabinet_id, name")
      .eq("id", parsed.compartment_id)
      .maybeSingle();

    if (!comp) {
      throw new ApiError(404, "Kompartemen tidak ditemukan", "COMPARTMENT_NOT_FOUND");
    }

    const cabinet = await assertCabinetActive(
      admin,
      (comp as { cabinet_id: string }).cabinet_id,
    );
    assertActiveCabinetScope(auth.perms, cabinet.id);

    const { data, error } = await admin
      .from("pleno_notes")
      .insert({
        cabinet_id: cabinet.id,
        compartment_id: parsed.compartment_id,
        calendar_event_id: parsed.calendar_event_id ?? null,
        title: parsed.title,
        meeting_date: parsed.meeting_date,
        leader_name: parsed.leader_name,
        summary: parsed.summary,
        decisions: parsed.decisions,
        follow_ups: parsed.follow_ups,
        deadline: parsed.deadline ?? null,
        created_by: auth.userId,
      })
      .select(
        "id, cabinet_id, compartment_id, calendar_event_id, title, meeting_date, leader_name, summary, decisions, follow_ups, deadline, created_by, created_at, updated_at",
      )
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menyimpan notulen pleno" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mencatat notulen rapat pleno",
      target: `${parsed.title} (${(comp as { name: string }).name})`,
      module: "Workspace & Proker",
    });

    return apiOk({ note: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
