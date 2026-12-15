import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
  optionalNullableId,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  createTwoWalletTransactions,
  serializeFinanceTransaction,
} from "@/lib/server/finance-sync";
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

const singleTxSchema = z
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
    wallet_scope: z.enum(["cabinet", "unit"]).optional(),
    transfer_kind: z
      .enum(["standard", "bendum_to_unit", "unit_claim_from_bendum", "unit_to_bendum"])
      .optional(),
    activity_name: z.string().trim().max(180).optional().default(""),
    category: z.string().trim().min(2).max(120),
    amount: z.number().int().positive(),
    description: z.string().trim().max(2000).optional().default(""),
    source_account: z.string().trim().min(2).max(150),
    destination_account: nullableTrimmed(150).optional(),
    reference_code: nullableTrimmed(120).optional(),
    proof_object_key: nullableTrimmed(300).optional(),
    proof_file_name: nullableTrimmed(200).optional(),
    proof_external_url: nullableTrimmed(600).optional(),
  })
  .strict();

const batchTxSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    field_id: optionalNullableId,
    compartment_id: optionalNullableId,
    project_id: optionalNullableId,
    entries: z.array(singleTxSchema).min(1).max(300),
  })
  .strict();

const createBodySchema = z.union([batchTxSchema, singleTxSchema]);

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses buku kas ditolak", "FORBIDDEN");
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("project_id");
    const status = searchParams.get("status");
    const walletScope = searchParams.get("wallet_scope");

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
    if (walletScope === "cabinet" || walletScope === "unit") {
      query = query.eq("wallet_scope", walletScope);
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat transaksi buku kas" });
    }

    return apiOk({
      transactions: ((data ?? []) as Array<Record<string, unknown>>).map(
        serializeFinanceTransaction,
      ),
    });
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

    const parsed = createBodySchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    if ("entries" in parsed) {
      const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
      if (!cabinetId) {
        throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
      }
      const cabinet = await assertCabinetActive(admin, cabinetId);
      const createdTransactions: Array<Record<string, unknown>> = [];

      for (const entry of parsed.entries) {
        const effProjectId = entry.project_id ?? parsed.project_id ?? null;
        await assertWritableProjectScope(admin, auth.perms, cabinet.id, effProjectId);
        const { primary, linked } = await createTwoWalletTransactions(
          admin,
          auth.userId,
          auth.perms,
          {
            ...entry,
            cabinet_id: cabinet.id,
            project_id: effProjectId,
            compartment_id: entry.compartment_id ?? parsed.compartment_id ?? null,
            field_id: entry.field_id ?? parsed.field_id ?? null,
          },
        );
        createdTransactions.push(serializeFinanceTransaction(primary));
        if (linked) createdTransactions.push(serializeFinanceTransaction(linked));
      }

      await recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "IMPORT_FINANCE_TRANSACTIONS_BATCH",
        resourceType: "FinanceTransaction",
        resourceId: cabinet.id,
        beforeState: null,
        afterState: { imported_count: parsed.entries.length },
      });

      return apiOk({ transactions: createdTransactions, count: parsed.entries.length }, 201);
    }

    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
    }

    const cabinet = await assertCabinetActive(admin, cabinetId);
    await assertWritableProjectScope(admin, auth.perms, cabinet.id, parsed.project_id);

    const { primary, linked } = await createTwoWalletTransactions(admin, auth.userId, auth.perms, {
      ...parsed,
      cabinet_id: cabinet.id,
    });

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_FINANCE_TRANSACTION",
      resourceType: "FinanceTransaction",
      resourceId: String(primary.id),
      beforeState: null,
      afterState: primary,
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: `mencatat transaksi ${parsed.type}`,
      target: `${parsed.category} - Rp ${parsed.amount.toLocaleString("id-ID")}`,
      module: "Keuangan",
    });

    return apiOk(
      {
        transaction: serializeFinanceTransaction(primary),
        ...(linked ? { linked_transaction: serializeFinanceTransaction(linked) } : {}),
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
