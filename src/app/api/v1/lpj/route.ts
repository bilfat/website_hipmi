import { z } from "zod";
import {
  assertCabinetActive,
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
import { recordActivityLog } from "@/lib/server/logging";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const upsertLpjSchema = z
  .object({
    project_id: idParamSchema,
    title: z.string().trim().min(2).max(200),
    section_1_identity: z.string().trim().max(8000).optional().default(""),
    section_2_summary: z.string().trim().max(8000).optional().default(""),
    section_3_execution: z.string().trim().max(8000).optional().default(""),
    section_4_attendance: z.string().trim().max(8000).optional().default(""),
    section_5_finance: z.string().trim().max(8000).optional().default(""),
    section_6_documentation: z.string().trim().max(8000).optional().default(""),
    section_7_evaluation: z.string().trim().max(8000).optional().default(""),
    attachment_key: nullableTrimmed(300).optional(),
    status: z.enum(["draft", "submitted"]).optional().default("draft"),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses laporan LPJ ditolak", "FORBIDDEN");
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("project_id");

    const db = auth.perms.isSystemAdmin
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();
    let query = db
      .from("lpj_reports")
      .select("*")
      .order("updated_at", { ascending: false });
    if (!auth.perms.isSystemAdmin) query = query.eq("cabinet_id", auth.perms.activeCabinetId ?? "");
    if (projectId) query = query.eq("project_id", projectId);

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar LPJ" });
    }

    return apiOk({ lpjs: data ?? [] });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization || auth.perms.isBendum) {
      throw new ApiError(403, "Anda tidak memiliki izin mengajukan LPJ", "FORBIDDEN");
    }

    const parsed = upsertLpjSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const { data: project } = await admin
      .from("projects")
      .select("id, cabinet_id, compartment_id, name")
      .eq("id", parsed.project_id)
      .maybeSingle();

    if (!project) {
      throw new ApiError(404, "Program kerja tidak ditemukan", "PROJECT_NOT_FOUND");
    }

    const cabinet = await assertCabinetActive(
      admin,
      (project as { cabinet_id: string }).cabinet_id,
    );
    assertActiveCabinetScope(auth.perms, cabinet.id);
    if (
      !auth.perms.managedProjectIds.includes(parsed.project_id) &&
      !(auth.perms.isKakom && project.compartment_id &&
        auth.perms.managedCompartmentIds.includes(project.compartment_id))
    ) {
      throw new ApiError(403, "Anda tidak mengelola proker LPJ ini", "PROJECT_FORBIDDEN");
    }
    const { data: existingLpj, error: existingError } = await admin.from("lpj_reports")
      .select("id, submitter_user_id, status, attachment_key")
      .eq("project_id", parsed.project_id).maybeSingle();
    if (existingError) throwMappedDbError(existingError, { defaultMessage: "Gagal memeriksa LPJ" });
    if (existingLpj && !["draft", "revision_needed"].includes(existingLpj.status)) {
      throw new ApiError(409, "LPJ yang sudah diajukan atau disetujui tidak dapat disunting lagi", "LPJ_LOCKED");
    }

    const { data, error } = await admin
      .from("lpj_reports")
      .upsert(
        {
          cabinet_id: cabinet.id,
          project_id: parsed.project_id,
          submitter_user_id: auth.userId,
          title: parsed.title,
          section_1_identity: parsed.section_1_identity,
          section_2_summary: parsed.section_2_summary,
          section_3_execution: parsed.section_3_execution,
          section_4_attendance: parsed.section_4_attendance,
          section_5_finance: parsed.section_5_finance,
          section_6_documentation: parsed.section_6_documentation,
          section_7_evaluation: parsed.section_7_evaluation,
          attachment_key: parsed.attachment_key ?? null,
          status: parsed.status,
        },
        { onConflict: "project_id" },
      )
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menyimpan LPJ" });
    }

    if (parsed.attachment_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "private",
        oldKey: (existingLpj as { attachment_key?: string | null } | null)?.attachment_key,
        newKey: parsed.attachment_key ?? null,
      });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: parsed.status === "submitted" ? "mengajukan LPJ 7-Bab" : "menyimpan draf LPJ",
      target: parsed.title,
      module: "Dokumen & LPJ",
    });

    return apiOk({ lpj: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
