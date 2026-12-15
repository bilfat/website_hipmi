import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
  optionalNullableId,
  safeHttpUrlSchema,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { createUserNotification, recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { assertWritableProjectScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createCorrespondenceSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    project_id: optionalNullableId,
    compartment_id: optionalNullableId,
    field_id: optionalNullableId,
    unit_name: z.string().trim().min(2).max(200),
    title: z.string().trim().min(2).max(250),
    destination_scope: z.enum(["internal", "external"]),
    destination_target: z.string().trim().min(2).max(250),
    event_name: z.string().trim().min(1).max(200),
    routing: z.enum(["Surat Umum", "Untuk Ditmawa"]).optional().default("Surat Umum"),
    description: z.string().trim().max(4000).optional().default(""),
    document_external_url: safeHttpUrlSchema.optional(),
    document_key: nullableTrimmed(300).optional(),
    status: z.enum(["draft", "submitted"]).optional().default("submitted"),
    checklists: z.array(z.string().trim().min(1).max(300)).optional().default([]),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses persuratan ditolak", "FORBIDDEN");
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("project_id");
    const routing = searchParams.get("routing");

    const db = auth.perms.isSystemAdmin
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();
    let query = db
      .from("correspondence_requests")
      .select(
        "id, cabinet_id, project_id, compartment_id, field_id, submitter_user_id, unit_name, title, destination_scope, destination_target, event_name, routing, description, document_external_url, document_key, status, reviewer_user_id, reviewer_notes, completed_at, ditmawa_status, created_at, updated_at, correspondence_checklists(id, item_label, is_checked, checked_by, sort_order, checked_at)",
      )
      .order("created_at", { ascending: false });

    if (!auth.perms.isSystemAdmin) query = query.eq("cabinet_id", auth.perms.activeCabinetId ?? "");
    if (projectId) query = query.eq("project_id", projectId);
    if (routing) query = query.eq("routing", routing);

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar pengajuan surat" });
    }

    // Scope non-BPH/non-Sekum users to their own submissions or managed projects
    const canSeeAll =
      auth.perms.isSystemAdmin ||
      auth.perms.isTopManagement ||
      auth.perms.isSekum;

    const rows = (data ?? []) as Array<{
      submitter_user_id: string;
      project_id: string | null;
      compartment_id?: string | null;
      field_id?: string | null;
    }>;

    const allowed = canSeeAll
      ? rows
      : rows.filter(
          (r) =>
            r.submitter_user_id === auth.userId ||
            (r.project_id && auth.perms.managedProjectIds.includes(r.project_id)) ||
            (r.compartment_id && auth.perms.managedCompartmentIds.includes(r.compartment_id)) ||
            (r.field_id && auth.perms.managedFieldIds.includes(r.field_id)),
        );

    return apiOk({ requests: allowed });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canCreateLetter) {
      throw new ApiError(403, "Anda tidak memiliki izin mengajukan surat", "FORBIDDEN");
    }

    const parsed = createCorrespondenceSchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    await assertWritableProjectScope(admin, auth.perms, cabinet.id, parsed.project_id);

    let resolvedCompartmentId =
      parsed.compartment_id ?? auth.perms.managedCompartmentId ?? null;
    let resolvedFieldId = parsed.field_id ?? auth.perms.managedFieldId ?? null;

    if (parsed.project_id) {
      const { data: proj } = await admin
        .from("projects")
        .select("compartment_id, field_id")
        .eq("id", parsed.project_id)
        .maybeSingle();
      if (proj) {
        resolvedCompartmentId = resolvedCompartmentId ?? proj.compartment_id;
        resolvedFieldId = resolvedFieldId ?? proj.field_id;
      }
    } else if (resolvedCompartmentId && !resolvedFieldId) {
      const { data: comp } = await admin
        .from("compartments")
        .select("field_id")
        .eq("id", resolvedCompartmentId)
        .maybeSingle();
      if (comp) {
        resolvedFieldId = comp.field_id;
      }
    }

    const { data: created, error: createErr } = await admin
      .from("correspondence_requests")
      .insert({
        cabinet_id: cabinet.id,
        project_id: parsed.project_id ?? null,
        compartment_id: resolvedCompartmentId,
        field_id: resolvedFieldId,
        submitter_user_id: auth.userId,
        unit_name: parsed.unit_name,
        title: parsed.title,
        destination_scope: parsed.destination_scope,
        destination_target: parsed.destination_target,
        event_name: parsed.event_name,
        routing: parsed.routing,
        description: parsed.description,
        document_external_url: parsed.document_external_url ?? null,
        document_key: parsed.document_key ?? null,
        status: parsed.status,
        ditmawa_status:
          parsed.routing === "Untuk Ditmawa" ? "not_dispatched" : "not_required",
      })
      .select("*")
      .single();

    if (createErr || !created) {
      throwMappedDbError(createErr, { defaultMessage: "Gagal membuat pengajuan surat" });
    }

    const letterId = (created as { id: string }).id;
    let checklistRows: Record<string, unknown>[] = [];
    if (parsed.checklists.length > 0) {
      const { data: clData } = await admin
        .from("correspondence_checklists")
        .insert(
          parsed.checklists.map((label, idx) => ({
            correspondence_id: letterId,
            item_label: label,
            is_checked: false,
            sort_order: idx,
          })),
        )
        .select("*");
      checklistRows = (clData ?? []) as Record<string, unknown>[];
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    const { data: sekumUsers } = await admin
      .from("cabinet_assignments")
      .select("user_id")
      .eq("cabinet_id", cabinet.id)
      .eq("base_role", "sekum")
      .eq("status", "active");

    await Promise.all([
      ...((sekumUsers ?? []) as Array<{ user_id: string }>).map((s) =>
        createUserNotification({
          userId: s.user_id,
          category: "correspondence",
          title: `Pengajuan Surat Baru: ${parsed.title}`,
          message: `${parsed.unit_name} (${actorName}) mengajukan ${parsed.destination_target}.`,
          sourceRoute: "/organization/correspondence",
        }),
      ),
      recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "CREATE_CORRESPONDENCE_REQUEST",
        resourceType: "CorrespondenceRequest",
        resourceId: letterId,
        beforeState: null,
        afterState: created,
      }),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "mengajukan surat baru ke Sekretaris Umum",
        target: `${parsed.title} (${parsed.destination_scope})`,
        module: "Persuratan",
        projectId: parsed.project_id ?? null,
      }),
    ]);

    return apiOk(
      {
        request: {
          ...created,
          submitter_name: actorName,
          correspondence_checklists: checklistRows,
        },
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
