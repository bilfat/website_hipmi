import { z } from "zod";
import { assertValidId, nullableTrimmed, optionalNullableId, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const createHistorySchema = z
  .object({
    project_id: optionalNullableId,
    project_name_snapshot: nullableTrimmed(200).optional(),
    interaction_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    notes: z.string().trim().min(2).max(2000),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManagePartnerships) {
      throw new ApiError(403, "Hanya kompartemen Mitra yang dapat mencatat riwayat kerja sama", "FORBIDDEN");
    }

    const { id: companyId } = await context.params;
    assertValidId(companyId, "Company ID");
    const parsed = createHistorySchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: company } = await admin
      .from("company_partners")
      .select("id")
      .eq("id", companyId)
      .maybeSingle();

    if (!company) {
      throw new ApiError(404, "Mitra perusahaan tidak ditemukan", "NOT_FOUND");
    }

    const { data, error } = await admin
      .from("partnership_histories")
      .insert({
        company_id: companyId,
        project_id: parsed.project_id ?? null,
        project_name_snapshot: parsed.project_name_snapshot ?? null,
        interaction_date: parsed.interaction_date ?? new Date().toISOString().slice(0, 10),
        notes: parsed.notes,
        recorded_by: auth.userId,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal menyimpan riwayat kerja sama" });
    }

    return apiOk({ history: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
