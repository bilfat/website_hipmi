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

const fundRequestItemSchema = z
  .object({
    description: z.string().trim().min(1).max(300),
    amount: z.number().int().positive(),
  })
  .strict();

const createFundRequestSchema = z
  .object({
    cabinet_id: idParamSchema.optional(),
    project_id: optionalNullableId,
    unit_name: z.string().trim().min(2).max(200),
    purpose: z.string().trim().min(3).max(2000),
    requested_amount: z.number().int().positive().optional(),
    items: z.array(fundRequestItemSchema).min(1).max(100).optional(),
    proposal_key: nullableTrimmed(300).optional(),
    proposal_external_url: nullableTrimmed(500).optional(),
    disbursement_bank: nullableTrimmed(80).optional(),
    disbursement_account_number: nullableTrimmed(80).optional(),
    status: z.enum(["draft", "submitted"]).optional().default("submitted"),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses pengajuan dana ditolak", "FORBIDDEN");
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("project_id");

    const db = auth.perms.isSystemAdmin
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();
    let query = db
      .from("fund_requests")
      .select(
        "*, fund_request_items(id, description, amount, sort_order), fund_disbursement_tranches(id, tranche_number, amount, disbursement_status, proof_object_key, proof_file_name, transferred_by, transferred_at, confirmed_by, confirmed_at)",
      )
      .order("created_at", { ascending: false });

    if (!auth.perms.isSystemAdmin) query = query.eq("cabinet_id", auth.perms.activeCabinetId ?? "");
    if (projectId) query = query.eq("project_id", projectId);

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat pengajuan dana" });
    }

    const canSeeAll =
      auth.perms.isSystemAdmin ||
      auth.perms.isTopManagement ||
      auth.perms.isBendum;

    const rows = (data ?? []) as Array<{
      submitter_user_id: string;
      project_id: string | null;
    }>;

    const allowed = canSeeAll
      ? rows
      : rows.filter(
          (r) =>
            r.submitter_user_id === auth.userId ||
            (r.project_id && auth.perms.managedProjectIds.includes(r.project_id)),
        );

    return apiOk({ requests: allowed });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canCreateFundRequest) {
      throw new ApiError(403, "Anda tidak memiliki izin mengajukan dana", "FORBIDDEN");
    }

    const parsed = createFundRequestSchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id wajib diisi", "CABINET_ID_REQUIRED");
    }

    const computedAmount = parsed.items
      ? parsed.items.reduce((sum, item) => sum + item.amount, 0)
      : parsed.requested_amount;
    if (!computedAmount || computedAmount <= 0) {
      throw new ApiError(400, "Rincian RAB atau nominal pengajuan wajib lebih dari 0", "INVALID_AMOUNT");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    await assertWritableProjectScope(admin, auth.perms, cabinet.id, parsed.project_id);

    const { data, error } = await admin
      .from("fund_requests")
      .insert({
        cabinet_id: cabinet.id,
        project_id: parsed.project_id ?? null,
        submitter_user_id: auth.userId,
        unit_name: parsed.unit_name,
        purpose: parsed.purpose,
        requested_amount: computedAmount,
        proposal_key: parsed.proposal_key ?? null,
        proposal_external_url: parsed.proposal_external_url ?? null,
        disbursement_bank: parsed.disbursement_bank ?? null,
        disbursement_account_number: parsed.disbursement_account_number ?? null,
        status: parsed.status,
      })
      .select("*")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal membuat pengajuan dana" });
    }

    const createdId = (data as { id: string }).id;
    let insertedItems: unknown[] = [];
    if (parsed.items && parsed.items.length > 0) {
      const { data: itemsData, error: itemsError } = await admin
        .from("fund_request_items")
        .insert(
          parsed.items.map((item, idx) => ({
            fund_request_id: createdId,
            description: item.description,
            amount: item.amount,
            sort_order: idx,
          })),
        )
        .select("id, description, amount, sort_order")
        .order("sort_order", { ascending: true });

      if (itemsError) {
        await admin.from("fund_requests").delete().eq("id", createdId);
        throwMappedDbError(itemsError, { defaultMessage: "Gagal menyimpan rincian item RAB" });
      }
      insertedItems = itemsData ?? [];
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_FUND_REQUEST",
      resourceType: "FundRequest",
      resourceId: createdId,
      beforeState: null,
      afterState: { ...data, items: insertedItems },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "mengajukan RAB / permohonan dana",
      target: `${parsed.purpose} (Rp ${computedAmount.toLocaleString("id-ID")})`,
      module: "Keuangan",
    });

    return apiOk({ request: { ...data, fund_request_items: insertedItems } }, 201);
  } catch (error) {
    return apiError(error);
  }
}
