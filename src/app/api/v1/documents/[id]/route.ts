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
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { assertActiveCabinetScope, assertWritableProjectScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const patchDocumentSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    category: z.enum(["Proposal", "Surat", "LPJ", "Dokumentasi", "Lainnya"]).optional(),
    project_id: optionalNullableId,
    status: z.enum(["draft", "active", "archived"]).optional(),
    file_object_key: z.string().trim().min(3).max(300).optional(),
    external_url: z.string().trim().url().max(500).optional().nullable(),
    change_notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses dokumen ditolak", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Document ID");

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("documents")
      .select(
        "*, document_versions(id, version_number, file_object_key, external_url, change_notes, uploaded_by, created_at)",
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Dokumen tidak ditemukan", "NOT_FOUND");
    }

    assertActiveCabinetScope(auth.perms, (data as { cabinet_id: string }).cabinet_id);
    return apiOk({ document: data });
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
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah dokumen", "FORBIDDEN");
    }

    const { id } = await context.params;
    assertValidId(id, "Document ID");
    const parsed = patchDocumentSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from("documents")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !existing) {
      throw new ApiError(404, "Dokumen tidak ditemukan", "NOT_FOUND");
    }

    const doc = existing as {
      id: string;
      cabinet_id: string;
      project_id: string | null;
      uploader_user_id: string;
      title: string;
      category: string;
      current_version: number;
      status: string;
    };

    await assertCabinetActive(admin, doc.cabinet_id);
    assertActiveCabinetScope(auth.perms, doc.cabinet_id);

    const canEdit =
      auth.perms.isSystemAdmin ||
      auth.perms.isTopManagement ||
      auth.perms.isSekum ||
      doc.uploader_user_id === auth.userId ||
      Boolean(doc.project_id && auth.perms.managedProjectIds.includes(doc.project_id));

    if (!canEdit) {
      throw new ApiError(403, "Anda tidak berwenang mengubah dokumen ini", "FORBIDDEN");
    }

    if (parsed.project_id !== undefined) {
      await assertWritableProjectScope(admin, auth.perms, doc.cabinet_id, parsed.project_id);
    }

    let hasNewVersion = Boolean(parsed.file_object_key || parsed.external_url);
    if (hasNewVersion) {
      const { data: latestVer } = await admin
        .from("document_versions")
        .select("file_object_key, external_url")
        .eq("document_id", doc.id)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      const latest = latestVer as {
        file_object_key?: string | null;
        external_url?: string | null;
      } | null;
      const sameFileKey = (parsed.file_object_key ?? null) === (latest?.file_object_key ?? null);
      const sameExternalUrl = (parsed.external_url ?? null) === (latest?.external_url ?? null);
      if (latest && sameFileKey && sameExternalUrl) {
        hasNewVersion = false;
      }
    }
    const nextVersion = hasNewVersion ? doc.current_version + 1 : doc.current_version;

    if (hasNewVersion) {
      const { error: verErr } = await admin.from("document_versions").insert({
        document_id: doc.id,
        version_number: nextVersion,
        file_object_key: parsed.file_object_key ?? null,
        external_url: parsed.external_url ?? null,
        change_notes: parsed.change_notes ?? "",
        uploaded_by: auth.userId,
      });
      if (verErr) {
        throwMappedDbError(verErr, { defaultMessage: "Gagal menambah versi baru dokumen" });
      }
    }

    const updatePayload: Record<string, unknown> = {
      current_version: nextVersion,
    };
    if (parsed.title !== undefined) updatePayload.title = parsed.title;
    if (parsed.category !== undefined) updatePayload.category = parsed.category;
    if (parsed.project_id !== undefined) updatePayload.project_id = parsed.project_id;
    if (parsed.status !== undefined) updatePayload.status = parsed.status;

    const { data: updated, error: updErr } = await admin
      .from("documents")
      .update(updatePayload)
      .eq("id", doc.id)
      .select(
        "*, document_versions(id, version_number, file_object_key, external_url, change_notes, uploaded_by, created_at)",
      )
      .single();

    if (updErr || !updated) {
      throwMappedDbError(updErr, { defaultMessage: "Gagal memperbarui dokumen" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: hasNewVersion ? "ADD_DOCUMENT_VERSION" : "UPDATE_DOCUMENT_METADATA",
      resourceType: "Document",
      resourceId: doc.id,
      beforeState: { title: doc.title, current_version: doc.current_version, status: doc.status },
      afterState: {
        title: (updated as { title: string }).title,
        current_version: nextVersion,
        status: (updated as { status: string }).status,
      },
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: hasNewVersion ? `mengunggah versi v${nextVersion} dokumen` : "memperbarui metadata dokumen",
      target: (updated as { title: string }).title,
      module: "Dokumen & LPJ",
    });

    return apiOk({ document: updated });
  } catch (error) {
    return apiError(error);
  }
}
