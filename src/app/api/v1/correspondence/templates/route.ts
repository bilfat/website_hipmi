import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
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
import { recordActivityLog } from "@/lib/server/logging";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createTemplateSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    name: z.string().trim().min(2).max(200),
    template_url: safeHttpUrlSchema.refine(
      (url): url is string => typeof url === "string" && url.length > 0,
      "Link template wajib berupa URL http:// atau https://",
    ),
    description: z.string().trim().max(2000).optional().default(""),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isPureProjectManager && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses daftar template surat ditolak", "FORBIDDEN");
    }

    const cabinetId = auth.perms.activeCabinetId;
    const admin = createSupabaseAdminClient();
    let query = admin
      .from("correspondence_templates")
      .select("*")
      .order("created_at", { ascending: false });
    if (cabinetId && !auth.perms.isSystemAdmin) {
      query = query.eq("cabinet_id", cabinetId);
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar template surat" });
    }

    return apiOk({ templates: data ?? [] });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewLetter && !auth.perms.isTopManagement && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya Sekretaris Umum atau Pimpinan Kabinet yang dapat mengelola template surat",
        "SEKUM_REQUIRED",
      );
    }

    const parsed = createTemplateSchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "Kabinet aktif tidak ditemukan", "NO_ACTIVE_CABINET");
    }

    const admin = createSupabaseAdminClient();
    await assertCabinetActive(admin, cabinetId);
    assertActiveCabinetScope(auth.perms, cabinetId);

    const { data, error } = await admin
      .from("correspondence_templates")
      .insert({
        cabinet_id: cabinetId,
        name: parsed.name,
        template_url: parsed.template_url,
        description: parsed.description,
        created_by: auth.userId,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menyimpan template surat" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan template surat resmi",
      target: parsed.name,
      module: "Persuratan",
    });

    return apiOk({ template: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
