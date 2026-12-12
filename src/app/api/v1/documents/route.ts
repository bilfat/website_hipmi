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
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createDocumentSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    project_id: optionalNullableId,
    title: z.string().trim().min(2).max(200),
    category: z.enum(["Proposal", "Surat", "LPJ", "Dokumentasi", "Lainnya"]),
    object_key: z.string().trim().min(3).max(300),
    file_name: z.string().trim().min(1).max(200),
    mime_type: z.string().trim().min(3).max(120),
    size_bytes: z.number().int().positive(),
    notes: z.string().trim().max(1000).optional().default(""),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses repositori dokumen ditolak", "FORBIDDEN");
    }

    const db = auth.perms.isSystemAdmin
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();
    let query = db
      .from("documents")
      .select(
        "*, document_versions(id, version_number, object_key, file_name, mime_type, size_bytes, notes, uploaded_by, created_at)",
      )
      .order("created_at", { ascending: false });
    if (!auth.perms.isSystemAdmin) query = query.eq("cabinet_id", auth.perms.activeCabinetId ?? "");
    const { data, error } = await query;

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar dokumen" });
    }

    return apiOk({ documents: data ?? [] });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin mengunggah dokumen", "FORBIDDEN");
    }

    const parsed = createDocumentSchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    await assertWritableProjectScope(admin, auth.perms, cabinet.id, parsed.project_id);

    const { data: doc, error: docErr } = await admin
      .from("documents")
      .insert({
        cabinet_id: cabinet.id,
        project_id: parsed.project_id ?? null,
        uploader_user_id: auth.userId,
        title: parsed.title,
        category: parsed.category,
        current_version: 1,
        status: "active",
      })
      .select("*")
      .single();

    if (docErr || !doc) {
      throwMappedDbError(docErr, { defaultMessage: "Gagal menyimpan dokumen" });
    }

    await admin.from("document_versions").insert({
      document_id: (doc as { id: string }).id,
      version_number: 1,
      object_key: parsed.object_key,
      file_name: parsed.file_name,
      mime_type: parsed.mime_type,
      size_bytes: parsed.size_bytes,
      notes: parsed.notes,
      uploaded_by: auth.userId,
    });

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mengunggah dokumen organisasi",
      target: `${parsed.title} (${parsed.category})`,
      module: "Dokumen & LPJ",
    });

    return apiOk({ document: doc }, 201);
  } catch (error) {
    return apiError(error);
  }
}
