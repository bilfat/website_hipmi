import { z } from "zod";
import {
  assertCabinetActive,
  fetchCabinetOrThrow,
  idParamSchema,
  lpjReviewerScopeSchema,
  requireSystemAdmin,
  resolveActorName,
  SPECIAL_SERVICE_KEYS,
  specialServiceKeySchema,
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
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { SpecialServiceKey } from "@/types/domain";

export const dynamic = "force-dynamic";

const putServicesSchema = z
  .object({
    service_owners: z
      .partialRecord(specialServiceKeySchema, idParamSchema)
      .optional(),
    assignments: z
      .array(
        z
          .object({
            service_key: specialServiceKeySchema,
            compartment_id: idParamSchema,
          })
          .strict(),
      )
      .optional(),
    lpj_reviewer_scope: lpjReviewerScopeSchema.optional(),
    ticket_reservation_ttl_sec: z.number().int().min(60).max(3600).optional(),
  })
  .strict();

async function loadCabinetServicesState(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  cabinetId: string,
) {
  const [svcRes, policyRes] = await Promise.all([
    admin
      .from("cabinet_service_assignments")
      .select("id, cabinet_id, service_key, compartment_id, updated_by, updated_at")
      .eq("cabinet_id", cabinetId),
    admin
      .from("cabinet_policies")
      .select(
        "cabinet_id, lpj_reviewer_scope, ticket_reservation_ttl_sec, updated_by, updated_at",
      )
      .eq("cabinet_id", cabinetId)
      .maybeSingle(),
  ]);

  if (svcRes.error) {
    throwMappedDbError(svcRes.error, {
      defaultMessage: "Gagal memuat distribusi 7 layanan khusus",
    });
  }
  if (policyRes.error) {
    throwMappedDbError(policyRes.error, {
      defaultMessage: "Gagal memuat kebijakan kabinet",
    });
  }

  const rows = (svcRes.data ?? []) as Array<{
    id: string;
    cabinet_id: string;
    service_key: SpecialServiceKey;
    compartment_id: string;
    updated_by: string | null;
    updated_at: string;
  }>;

  const serviceOwners: Partial<Record<SpecialServiceKey, string>> = {};
  for (const key of SPECIAL_SERVICE_KEYS) {
    const match = rows.find((r) => r.service_key === key);
    if (match) {
      serviceOwners[key] = match.compartment_id;
    }
  }

  const policy = (policyRes.data ?? null) as {
    cabinet_id: string;
    lpj_reviewer_scope: "top_management" | "sekum" | "both";
    ticket_reservation_ttl_sec: number;
    updated_by: string | null;
    updated_at: string;
  } | null;

  return {
    cabinet_id: cabinetId,
    service_owners: serviceOwners,
    assignments: rows,
    lpj_reviewer_scope: policy?.lpj_reviewer_scope ?? "both",
    ticket_reservation_ttl_sec: Number(policy?.ticket_reservation_ttl_sec ?? 180),
    policy,
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuth(request);
    const { id } = await context.params;
    const admin = createSupabaseAdminClient();

    await fetchCabinetOrThrow(admin, id);
    const state = await loadCabinetServicesState(admin, id);

    return apiOk(state);
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id } = await context.params;
    const rawBody = await parseJsonBody(request);
    const parsed = putServicesSchema.parse(rawBody);

    const mergedOwners = new Map<SpecialServiceKey, string>();
    if (parsed.service_owners) {
      for (const [k, compId] of Object.entries(parsed.service_owners)) {
        if (compId) {
          mergedOwners.set(k as SpecialServiceKey, compId);
        }
      }
    }
    if (parsed.assignments) {
      for (const item of parsed.assignments) {
        mergedOwners.set(item.service_key, item.compartment_id);
      }
    }

    const hasPolicyUpdate =
      parsed.lpj_reviewer_scope !== undefined ||
      parsed.ticket_reservation_ttl_sec !== undefined;

    if (mergedOwners.size === 0 && !hasPolicyUpdate) {
      throw new ApiError(
        400,
        "Minimal satu layanan khusus atau kebijakan kabinet harus diperbarui",
        "EMPTY_UPDATE",
      );
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, id);
    const beforeState = await loadCabinetServicesState(admin, cabinet.id);

    if (mergedOwners.size > 0) {
      const targetCompIds = Array.from(new Set(mergedOwners.values()));
      const { data: compRows, error: compErr } = await admin
        .from("compartments")
        .select("id, cabinet_id")
        .eq("cabinet_id", cabinet.id)
        .in("id", targetCompIds);

      if (compErr) {
        throwMappedDbError(compErr, {
          defaultMessage: "Gagal memvalidasi kompartemen pengelola layanan",
        });
      }

      const validCompSet = new Set(
        ((compRows ?? []) as Array<{ id: string }>).map((c) => c.id),
      );
      const invalidComp = targetCompIds.find((cid) => !validCompSet.has(cid));
      if (invalidComp) {
        throw new ApiError(
          400,
          `Kompartemen '${invalidComp}' tidak ditemukan dalam kabinet ini`,
          "INVALID_COMPARTMENT",
        );
      }

      const upsertRows = Array.from(mergedOwners.entries()).map(
        ([service_key, compartment_id]) => ({
          cabinet_id: cabinet.id,
          service_key,
          compartment_id,
          updated_by: auth.userId,
        }),
      );

      const { error: svcUpsertErr } = await admin
        .from("cabinet_service_assignments")
        .upsert(upsertRows, { onConflict: "cabinet_id,service_key" });

      if (svcUpsertErr) {
        throwMappedDbError(svcUpsertErr, {
          defaultMessage: "Gagal menyimpan distribusi layanan khusus",
        });
      }
    }

    if (hasPolicyUpdate) {
      const { error: polUpsertErr } = await admin
        .from("cabinet_policies")
        .upsert(
          {
            cabinet_id: cabinet.id,
            lpj_reviewer_scope:
              parsed.lpj_reviewer_scope ?? beforeState.lpj_reviewer_scope,
            ticket_reservation_ttl_sec:
              parsed.ticket_reservation_ttl_sec ??
              beforeState.ticket_reservation_ttl_sec,
            updated_by: auth.userId,
          },
          { onConflict: "cabinet_id" },
        );

      if (polUpsertErr) {
        throwMappedDbError(polUpsertErr, {
          defaultMessage: "Gagal menyimpan kebijakan kabinet",
        });
      }
    }

    const afterState = await loadCabinetServicesState(admin, cabinet.id);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_CABINET_SERVICES_AND_POLICY",
      resourceType: "CabinetServices",
      resourceId: cabinet.id,
      beforeState,
      afterState,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui distribusi 7 layanan khusus & kebijakan kabinet",
      target: cabinet.name,
      module: "Distribusi Layanan",
    });

    return apiOk(afterState);
  } catch (error) {
    return apiError(error);
  }
}
