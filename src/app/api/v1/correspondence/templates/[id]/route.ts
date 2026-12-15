import { z } from "zod";
import {
  assertCabinetActive,
  assertValidId,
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

const patchTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    template_url: safeHttpUrlSchema
      .refine(
        (url): url is string => typeof url === "string" && url.length > 0,
        "Link template wajib berupa URL http:// atau https://",
      )
      .optional(),
    description: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReviewLetter && !auth.perms.isTopManagement && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya Sekretaris Umum atau Pimpinan Kabinet yang dapat mengubah template surat",
        "SEKUM_REQUIRED",
      );
    }

    const { id } = await context.params;
    assertValidId(id, "Template ID");
    const parsed = patchTemplateSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("correspondence_templates")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Template surat tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as { id: string; cabinet_id: string; name: string };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const patch: Record<string, unknown> = {};
    if (parsed.name !== undefined) patch.name = parsed.name;
    if (parsed.template_url !== undefined) patch.template_url = parsed.template_url;
    if (parsed.description !== undefined) patch.description = parsed.description;

    const { data: updated, error } =
      Object.keys(patch).length > 0
        ? await admin
            .from("correspondence_templates")
            .update(patch)
            .eq("id", id)
            .select("*")
            .single()
        : { data: existing, error: null };

    if (error || !updated) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui template surat" });
    }

    return apiOk({ template: updated });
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
    if (!auth.perms.canReviewLetter && !auth.perms.isTopManagement && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya Sekretaris Umum atau Pimpinan Kabinet yang dapat menghapus template surat",
        "SEKUM_REQUIRED",
      );
    }

    const { id } = await context.params;
    assertValidId(id, "Template ID");

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("correspondence_templates")
      .select("id, cabinet_id, name")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Template surat tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as { id: string; cabinet_id: string; name: string };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const { error } = await admin
      .from("correspondence_templates")
      .delete()
      .eq("id", id);

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal menghapus template surat" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menghapus template surat resmi",
      target: row.name,
      module: "Persuratan",
    });

    return apiOk({ deletedId: id });
  } catch (error) {
    return apiError(error);
  }
}
