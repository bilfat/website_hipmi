import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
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
import { assertWritableProjectScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const createTransactionSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    field_id: optionalNullableId,
    compartment_id: optionalNullableId,
    project_id: optionalNullableId,
    event_id: optionalNullableId,
    medpart_submission_id: optionalNullableId,
    tranche_id: optionalNullableId,
    tx_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    type: z.enum(["income", "expense", "transfer"]),
    category: z.string().trim().min(2).max(120),
    amount: z.number().int().positive(),
    description: z.string().trim().max(2000).optional().default(""),
    source_account: z.string().trim().min(2).max(150),
    destination_account: nullableTrimmed(150).optional(),
    reference_code: nullableTrimmed(120).optional(),
    proof_object_key: nullableTrimmed(300).optional(),
    proof_file_name: nullableTrimmed(200).optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses buku kas ditolak", "FORBIDDEN");
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("project_id");
    const status = searchParams.get("status");

    const db = auth.perms.isSystemAdmin
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();
    let query = db
      .from("finance_transactions")
      .select("*")
      .order("tx_date", { ascending: false });

    if (!auth.perms.isSystemAdmin) query = query.eq("cabinet_id", auth.perms.activeCabinetId ?? "");
    if (projectId) query = query.eq("project_id", projectId);
    if (status) query = query.eq("status", status);

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat transaksi buku kas" });
    }

    return apiOk({ transactions: data ?? [] });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization) {
      throw new ApiError(403, "Anda tidak memiliki izin mencatat transaksi", "FORBIDDEN");
    }

    const parsed = createTransactionSchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    await assertWritableProjectScope(admin, auth.perms, cabinet.id, parsed.project_id);
    if (!auth.perms.isBendum) {
      if (parsed.type !== "income") {
        throw new ApiError(403, "Hanya Bendahara Umum yang dapat mencatat pengeluaran atau transfer", "BENDUM_REQUIRED");
      }
      if (
        !auth.perms.isTopManagement && !auth.perms.isSekum &&
        !(parsed.project_id && auth.perms.managedProjectIds.includes(parsed.project_id)) &&
        !(parsed.field_id && auth.perms.managedFieldIds.includes(parsed.field_id)) &&
        !(parsed.compartment_id && auth.perms.managedCompartmentIds.includes(parsed.compartment_id))
      ) {
        throw new ApiError(403, "Sumber setoran berada di luar unit atau proker Anda", "FINANCE_SCOPE_FORBIDDEN");
      }
    }

    // 2-step deposit invariant: non-Bendum income deposits enter as pending_confirmation
    const initialStatus =
      auth.perms.isBendum ? "posted" : parsed.type === "income" ? "pending_confirmation" : "draft";

    const { data, error } = await admin
      .from("finance_transactions")
      .insert({
        cabinet_id: cabinet.id,
        field_id: parsed.field_id ?? null,
        compartment_id: parsed.compartment_id ?? null,
        project_id: parsed.project_id ?? null,
        event_id: parsed.event_id ?? null,
        medpart_submission_id: parsed.medpart_submission_id ?? null,
        tranche_id: parsed.tranche_id ?? null,
        tx_date: parsed.tx_date,
        type: parsed.type,
        category: parsed.category,
        amount: parsed.amount,
        description: parsed.description,
        source_account: parsed.source_account,
        destination_account: parsed.destination_account ?? null,
        status: initialStatus,
        reference_code: parsed.reference_code ?? null,
        proof_object_key: parsed.proof_object_key ?? null,
        proof_file_name: parsed.proof_file_name ?? null,
        recorded_by: auth.userId,
        confirmed_by: auth.perms.isBendum ? auth.userId : null,
        confirmed_at: auth.perms.isBendum ? new Date().toISOString() : null,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal mencatat transaksi keuangan" });
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_FINANCE_TRANSACTION",
      resourceType: "FinanceTransaction",
      resourceId: (data as { id: string }).id,
      beforeState: null,
      afterState: data,
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: `mencatat transaksi ${parsed.type} (${initialStatus})`,
      target: `${parsed.category} - Rp ${parsed.amount.toLocaleString("id-ID")}`,
      module: "Keuangan",
    });

    return apiOk({ transaction: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
