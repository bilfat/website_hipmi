import { z } from "zod";
import {
  assertCabinetActive,
  assertValidId,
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
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";

export const dynamic = "force-dynamic";

const updatePlenoSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    meeting_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    leader_name: z.string().trim().min(2).max(150).optional(),
    summary: z.string().trim().max(4000).optional(),
    decisions: z.array(z.string().trim().min(1).max(500)).optional(),
    follow_ups: z.array(z.string().trim().min(1).max(500)).optional(),
    deadline: nullableTrimmed(20).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Pleno Note ID");
    const parsed = updatePlenoSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("pleno_notes")
      .select("id, cabinet_id, compartment_id")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Notulen pleno tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as { id: string; cabinet_id: string; compartment_id: string };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const canWrite =
      (auth.perms.isKakom || auth.perms.isStaff) &&
      auth.perms.managedCompartmentIds.includes(row.compartment_id);
    if (!canWrite) {
      throw new ApiError(403, "Anda tidak berwenang mengubah notulen ini", "FORBIDDEN");
    }

    const { data, error } = await admin
      .from("pleno_notes")
      .update(parsed)
      .eq("id", id)
      .select(
        "id, cabinet_id, compartment_id, calendar_event_id, title, meeting_date, leader_name, summary, decisions, follow_ups, deadline, created_by, created_at, updated_at",
      )
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui notulen pleno" });
    }

    return apiOk({ note: data });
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
    const { id } = await context.params;
    assertValidId(id, "Pleno Note ID");

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("pleno_notes")
      .select("id, cabinet_id, compartment_id")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Notulen pleno tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as { id: string; cabinet_id: string; compartment_id: string };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const canWrite =
      auth.perms.isKakom &&
      auth.perms.managedCompartmentIds.includes(row.compartment_id);
    if (!canWrite) {
      throw new ApiError(
        403,
        "Hanya Kepala Kompartemen pemilik yang dapat menghapus notulen pleno",
        "FORBIDDEN",
      );
    }

    const { error } = await admin.from("pleno_notes").delete().eq("id", id);
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal menghapus notulen pleno" });
    }

    return apiOk({ deleted: true, id });
  } catch (error) {
    return apiError(error);
  }
}
