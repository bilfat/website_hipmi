import { z } from "zod";
import {
  assertCabinetActive,
  assertSafePublicObjectKey,
  idParamSchema,
  nullableTrimmed,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  canReadProject,
  mapProjectRow,
  PROJECT_OPERATIONAL_STATUSES,
  PROJECT_PUBLICATION_STATUSES,
  PROJECT_SELECT,
  resolveActorName,
  type ProjectDbRow,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createProjectSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    compartment_id: idParamSchema,
    name: z.string().trim().min(2, "Nama proker minimal 2 karakter").max(200),
    purpose: z.string().trim().max(2000).optional().default(""),
    description: z.string().trim().max(4000).optional().default(""),
    start_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
    main_event_date: nullableTrimmed(20).optional(),
    target_date: nullableTrimmed(20).optional(),
    hide_main_event_date_public: z.boolean().optional().default(false),
    location: z.string().trim().max(300).optional().default(""),
    logo_key: nullableTrimmed(300).optional(),
    cover_key: nullableTrimmed(300).optional(),
    tag: nullableTrimmed(100).optional(),
    operational_status: z
      .enum(PROJECT_OPERATIONAL_STATUSES)
      .exclude(["archived"])
      .optional()
      .default("draft"),
    publication_status: z
      .enum(PROJECT_PUBLICATION_STATUSES)
      .optional()
      .default("unpublished"),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const cabinetId = searchParams.get("cabinet_id");
    const compartmentId = searchParams.get("compartment_id");
    const fieldId = searchParams.get("field_id");

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("projects")
      .select(PROJECT_SELECT)
      .order("created_at", { ascending: false });

    if (cabinetId) query = query.eq("cabinet_id", cabinetId);
    if (compartmentId) query = query.eq("compartment_id", compartmentId);
    if (fieldId) query = query.eq("field_id", fieldId);

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar program kerja" });
    }

    const rows = ((data ?? []) as ProjectDbRow[]).filter((p) =>
      canReadProject(auth.perms, p),
    );
    return apiOk({ projects: rows.map(mapProjectRow) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isKakom) {
      throw new ApiError(
        403,
        "Hanya Kepala Kompartemen aktif yang dapat membuat program kerja baru",
        "KAKOM_REQUIRED",
      );
    }

    const rawBody = await parseJsonBody(request);
    const parsed = createProjectSchema.parse(rawBody);

    if (!auth.perms.managedCompartmentIds.includes(parsed.compartment_id)) {
      throw new ApiError(
        403,
        "Anda hanya dapat membuat program kerja di kompartemen yang Anda pimpin",
        "COMPARTMENT_FORBIDDEN",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: compRow, error: compErr } = await admin
      .from("compartments")
      .select("id, cabinet_id, field_id, name")
      .eq("id", parsed.compartment_id)
      .maybeSingle();

    if (compErr || !compRow) {
      throw new ApiError(404, "Kompartemen tidak ditemukan", "COMPARTMENT_NOT_FOUND");
    }

    const comp = compRow as { id: string; cabinet_id: string; field_id: string; name: string };
    const cabinet = await assertCabinetActive(admin, comp.cabinet_id);

    const logoKey = parsed.logo_key
      ? assertSafePublicObjectKey(parsed.logo_key, "logo_key")
      : null;
    const coverKey = parsed.cover_key
      ? assertSafePublicObjectKey(parsed.cover_key, "cover_key")
      : null;

    const { data: inserted, error: insertErr } = await admin
      .from("projects")
      .insert({
        cabinet_id: cabinet.id,
        field_id: comp.field_id,
        compartment_id: comp.id,
        name: parsed.name,
        purpose: parsed.purpose,
        description: parsed.description,
        start_date: parsed.start_date,
        main_event_date: parsed.main_event_date ?? null,
        target_date: parsed.target_date ?? null,
        hide_main_event_date_public: parsed.hide_main_event_date_public,
        location: parsed.location,
        logo_key: logoKey,
        cover_key: coverKey,
        tag: parsed.tag ?? null,
        operational_status: parsed.operational_status,
        publication_status: parsed.publication_status,
        created_by: auth.userId,
      })
      .select(PROJECT_SELECT)
      .single();

    if (insertErr || !inserted) {
      throwMappedDbError(insertErr, { defaultMessage: "Gagal membuat program kerja baru" });
    }

    const row = inserted as ProjectDbRow;
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await Promise.all([
      recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "CREATE_PROJECT",
        resourceType: "Project",
        resourceId: row.id,
        beforeState: null,
        afterState: row,
      }),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "membuat program kerja baru",
        target: `${row.name} (${comp.name})`,
        module: "Workspace & Proker",
      }),
    ]);

    return apiOk({ project: mapProjectRow(row) }, 201);
  } catch (error) {
    return apiError(error);
  }
}
