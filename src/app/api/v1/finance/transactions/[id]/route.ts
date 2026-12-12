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
import { recordAuditLog } from "@/lib/server/logging";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const reviewTxSchema = z
  .object({
    status: z.enum(["posted", "rejected"]),
    rejection_reason: nullableTrimmed(1000).optional(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isBendum) {
      throw new ApiError(
        403,
        "Hanya Bendahara Umum yang dapat memverifikasi atau menolak transaksi kas pusat",
        "BENDUM_REQUIRED",
      );
    }

    const { id } = await context.params;
    assertValidId(id, "Transaction ID");
    const parsed = reviewTxSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("finance_transactions")
      .select("id, cabinet_id, status")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Transaksi tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as { id: string; cabinet_id: string; status: string };
    await assertCabinetActive(admin, row.cabinet_id);
    assertActiveCabinetScope(auth.perms, row.cabinet_id);

    const { data, error } = await admin
      .from("finance_transactions")
      .update({
        status: parsed.status,
        confirmed_by: auth.userId,
        confirmed_at: new Date().toISOString(),
        rejection_reason: parsed.status === "rejected" ? parsed.rejection_reason ?? null : null,
      })
      .eq("id", row.id)
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal memperbarui status transaksi" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "REVIEW_FINANCE_TRANSACTION",
      resourceType: "FinanceTransaction",
      resourceId: row.id,
      beforeState: { status: row.status },
      afterState: { status: parsed.status },
    });

    return apiOk({ transaction: data });
  } catch (error) {
    return apiError(error);
  }
}
