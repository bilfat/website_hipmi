import { z } from "zod";
import {
  assertCabinetActive,
  idParamSchema,
  nullableTrimmed,
} from "@/lib/server/admin-domain";
import {
  buildTermOfficerRows,
  computePersonalDuesSummary,
  DUES_ROLE_KEYS,
  loadCabinetStructuralOfficers,
  normalizeRoleAmounts,
  pickPrimaryOfficerAssignment,
  serializeDuesConfig,
  serializeDuesPayment,
  serializeDuesTerm,
} from "@/lib/server/dues-sync";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { cleanupReplacedR2Object, sanitizePrivateObjectKey } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const roleAmountsShape = Object.fromEntries(
  DUES_ROLE_KEYS.map((k) => [k, z.number().int().min(0).max(1_000_000_000).optional()]),
);

const updateConfigSchema = z.object({
  cabinet_id: idParamSchema.optional(),
  annual_amounts: z.object(roleAmountsShape).optional(),
  qris_image_key: nullableTrimmed(300).optional(),
  payment_note: z.string().max(1000).optional(),
});

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const admin = createSupabaseAdminClient();
    const { searchParams } = new URL(request.url);
    const requestedMode = searchParams.get("mode");

    let cabinetId = auth.perms.activeCabinetId;
    if (!cabinetId) {
      const { data: activeCab } = await admin
        .from("cabinets")
        .select("id")
        .eq("status", "active")
        .maybeSingle();
      cabinetId = (activeCab as { id?: string } | null)?.id ?? null;
    }

    if (!cabinetId) {
      return apiOk({
        eligible: false,
        can_manage: false,
        config: null,
        terms: [],
        officers: [],
        rows_by_term_id: {},
        own_payments: [],
        summary: null,
      });
    }

    const canInspectAll =
      auth.perms.isBendum ||
      auth.perms.isTopManagement ||
      auth.perms.isSekum ||
      auth.perms.isSystemAdmin;
    const isAdminMode = canInspectAll && requestedMode !== "personal";

    const [cfgRes, termsRes] = await Promise.all([
      admin
        .from("cabinet_dues_configs")
        .select("id, cabinet_id, annual_amounts, qris_image_key, payment_note, updated_by, updated_at")
        .eq("cabinet_id", cabinetId)
        .maybeSingle(),
      admin
        .from("cabinet_dues_terms")
        .select("id, cabinet_id, term_number, title, due_at, role_amounts, created_at, updated_at")
        .eq("cabinet_id", cabinetId)
        .order("term_number", { ascending: true }),
    ]);

    if (cfgRes.error || termsRes.error) {
      throw new ApiError(502, "Gagal memuat konfigurasi & termin kas", "DUES_QUERY_FAILED");
    }

    const config = serializeDuesConfig(
      cabinetId,
      (cfgRes.data as Record<string, unknown> | null) ?? null,
    );
    const terms = ((termsRes.data ?? []) as Record<string, unknown>[]).map(
      serializeDuesTerm,
    );

    if (isAdminMode) {
      const [officers, paymentsRes] = await Promise.all([
        loadCabinetStructuralOfficers(admin, cabinetId),
        admin
          .from("cabinet_dues_payments")
          .select(
            "id, cabinet_id, term_id, user_id, role_at_payment, expected_amount, paid_amount, proof_object_key, proof_file_name, status, rejection_reason, submitted_at, is_late, reviewed_by, reviewed_at, finance_transaction_id, created_at, updated_at",
          )
          .eq("cabinet_id", cabinetId),
      ]);

      if (paymentsRes.error) {
        throw new ApiError(502, "Gagal memuat riwayat pembayaran kas", "DUES_PAYMENTS_FAILED");
      }

      const payments = ((paymentsRes.data ?? []) as Record<string, unknown>[]).map(
        serializeDuesPayment,
      );
      const nowMs = Date.now();
      const rowsByTermId: Record<string, ReturnType<typeof buildTermOfficerRows>> = {};
      for (const term of terms) {
        rowsByTermId[term.id] = buildTermOfficerRows({
          officers,
          term,
          payments,
          nowMs,
        });
      }

      return apiOk({
        eligible: true,
        can_manage: auth.perms.isBendum || auth.perms.isSystemAdmin,
        config,
        terms,
        officers,
        rows_by_term_id: rowsByTermId,
        payments,
      });
    }

    // Personal officer view
    const primaryRole = pickPrimaryOfficerAssignment(
      auth.perms.activeAssignments,
      cabinetId,
    );
    if (!primaryRole) {
      return apiOk({
        eligible: false,
        can_manage: false,
        role: null,
        position_title: null,
        config: null,
        terms: [],
        own_payments: [],
        summary: null,
      });
    }

    const { data: ownPayRows, error: ownPayErr } = await admin
      .from("cabinet_dues_payments")
      .select(
        "id, cabinet_id, term_id, user_id, role_at_payment, expected_amount, paid_amount, proof_object_key, proof_file_name, status, rejection_reason, submitted_at, is_late, reviewed_by, reviewed_at, finance_transaction_id, created_at, updated_at",
      )
      .eq("cabinet_id", cabinetId)
      .eq("user_id", auth.userId);

    if (ownPayErr) {
      throw new ApiError(502, "Gagal memuat status pembayaran Anda", "DUES_OWN_QUERY_FAILED");
    }

    const ownPayments = ((ownPayRows ?? []) as Record<string, unknown>[]).map(
      serializeDuesPayment,
    );
    const summary = computePersonalDuesSummary({
      cabinetId,
      role: primaryRole.baseRole,
      positionTitle: primaryRole.positionTitle,
      config,
      terms,
      ownPayments,
    });

    return apiOk({
      eligible: true,
      can_manage: auth.perms.isBendum || auth.perms.isSystemAdmin,
      role: primaryRole.baseRole,
      position_title: primaryRole.positionTitle,
      config,
      terms,
      own_payments: ownPayments,
      summary,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isBendum && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya Bendahara Umum yang dapat mengatur tarif kas & QRIS.",
        "FORBIDDEN",
      );
    }

    const parsed = updateConfigSchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id aktif tidak ditemukan", "CABINET_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    const { data: existingRow } = await admin
      .from("cabinet_dues_configs")
      .select("*")
      .eq("cabinet_id", cabinet.id)
      .maybeSingle();

    const prevConfig = serializeDuesConfig(
      cabinet.id,
      (existingRow as Record<string, unknown> | null) ?? null,
    );

    const nextAnnualAmounts = parsed.annual_amounts
      ? {
          ...prevConfig.annual_amounts,
          ...normalizeRoleAmounts(parsed.annual_amounts),
        }
      : prevConfig.annual_amounts;

    // Keep explicit values from prevConfig for omitted keys when partial
    if (parsed.annual_amounts) {
      for (const key of DUES_ROLE_KEYS) {
        if (parsed.annual_amounts[key] === undefined) {
          nextAnnualAmounts[key] = prevConfig.annual_amounts[key];
        } else {
          nextAnnualAmounts[key] = parsed.annual_amounts[key]!;
        }
      }
    }

    let nextQrisKey = prevConfig.qris_image_key;
    if (parsed.qris_image_key !== undefined) {
      if (parsed.qris_image_key) {
        const clean = sanitizePrivateObjectKey(parsed.qris_image_key);
        if (!clean.startsWith("finance/dues-qris/")) {
          throw new ApiError(400, "Key QRIS Kas tidak valid", "INVALID_OBJECT_KEY");
        }
        nextQrisKey = clean;
      } else {
        nextQrisKey = null;
      }
    }

    const nextNote =
      parsed.payment_note !== undefined
        ? parsed.payment_note.trim()
        : prevConfig.payment_note;

    const { data: saved, error: upsertErr } = await admin
      .from("cabinet_dues_configs")
      .upsert(
        {
          cabinet_id: cabinet.id,
          annual_amounts: nextAnnualAmounts,
          qris_image_key: nextQrisKey,
          payment_note: nextNote,
          updated_by: auth.userId,
        },
        { onConflict: "cabinet_id" },
      )
      .select("*")
      .single();

    if (upsertErr || !saved) {
      throw new ApiError(
        500,
        upsertErr?.message || "Gagal menyimpan konfigurasi kas",
        "DUES_CONFIG_SAVE_FAILED",
      );
    }

    if (parsed.qris_image_key !== undefined) {
      await cleanupReplacedR2Object({
        bucketType: "public",
        oldKey: prevConfig.qris_image_key,
        newKey: nextQrisKey,
      });
    }

    const resultConfig = serializeDuesConfig(
      cabinet.id,
      saved as Record<string, unknown>,
    );

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_CABINET_DUES_CONFIG",
      resourceType: "CabinetDuesConfig",
      resourceId: resultConfig.id,
      beforeState: existingRow ?? null,
      afterState: saved,
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "memperbarui pengaturan kas pengurus kabinet",
      target: cabinet.name,
      module: "Keuangan",
    });

    return apiOk({ config: resultConfig });
  } catch (error) {
    return apiError(error);
  }
}
