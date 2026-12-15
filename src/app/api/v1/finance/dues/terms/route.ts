import { z } from "zod";
import { assertCabinetActive, idParamSchema } from "@/lib/server/admin-domain";
import {
  DUES_ROLE_KEYS,
  normalizeRoleAmounts,
  serializeDuesConfig,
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
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const roleAmountsSchema = z.object(
  Object.fromEntries(
    DUES_ROLE_KEYS.map((k) => [k, z.number().int().min(0).max(1_000_000_000)]),
  ),
);

const singleTermInputSchema = z.object({
  term_number: z.number().int().min(1).max(12),
  title: z.string().trim().min(2).max(80),
  due_at: z.string().trim().refine((val) => !Number.isNaN(new Date(val).getTime()), {
    message: "Tanggal & waktu batas bayar termin tidak valid",
  }),
  role_amounts: roleAmountsSchema,
});

const upsertTermsBodySchema = z.union([
  z.object({
    cabinet_id: idParamSchema.optional(),
    annual_amounts: roleAmountsSchema.optional(),
    terms: z.array(singleTermInputSchema).min(1).max(12),
  }),
  z.object({
    cabinet_id: idParamSchema.optional(),
    term_number: z.number().int().min(1).max(12),
    title: z.string().trim().min(2).max(80),
    due_at: z.string().trim().refine((val) => !Number.isNaN(new Date(val).getTime()), {
      message: "Tanggal & waktu batas bayar termin tidak valid",
    }),
    role_amounts: roleAmountsSchema,
  }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isBendum && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya Bendahara Umum yang dapat mengatur termin kas.",
        "FORBIDDEN",
      );
    }

    const parsed = upsertTermsBodySchema.parse(await parseJsonBody(request));
    const cabinetId = parsed.cabinet_id ?? auth.perms.activeCabinetId;
    if (!cabinetId) {
      throw new ApiError(400, "cabinet_id aktif tidak ditemukan", "CABINET_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, cabinetId);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    let savedConfig = null;
    if ("annual_amounts" in parsed && parsed.annual_amounts) {
      const normalizedAnnual = normalizeRoleAmounts(parsed.annual_amounts);
      const { data: cfgRow, error: cfgErr } = await admin
        .from("cabinet_dues_configs")
        .upsert(
          {
            cabinet_id: cabinet.id,
            annual_amounts: normalizedAnnual,
            updated_by: auth.userId,
          },
          { onConflict: "cabinet_id" },
        )
        .select("*")
        .single();
      if (cfgErr || !cfgRow) {
        throw new ApiError(
          500,
          cfgErr?.message || "Gagal menyimpan nominal tahunan kas",
          "DUES_CONFIG_SAVE_FAILED",
        );
      }
      savedConfig = serializeDuesConfig(cabinet.id, cfgRow as Record<string, unknown>);
    }

    const termInputs =
      "terms" in parsed
        ? parsed.terms
        : [
            {
              term_number: parsed.term_number,
              title: parsed.title,
              due_at: parsed.due_at,
              role_amounts: parsed.role_amounts,
            },
          ];

    const seenNumbers = new Set<number>();
    for (const t of termInputs) {
      if (seenNumbers.has(t.term_number)) {
        throw new ApiError(
          400,
          `Nomor Termin ${t.term_number} duplikat`,
          "DUPLICATE_TERM_NUMBER",
        );
      }
      seenNumbers.add(t.term_number);
    }

    const savedTerms = [];
    for (const term of termInputs) {
      const normalizedAmounts = normalizeRoleAmounts(term.role_amounts);
      const { data: savedRow, error: termErr } = await admin
        .from("cabinet_dues_terms")
        .upsert(
          {
            cabinet_id: cabinet.id,
            term_number: term.term_number,
            title: term.title.trim(),
            due_at: new Date(term.due_at).toISOString(),
            role_amounts: normalizedAmounts,
            created_by: auth.userId,
          },
          { onConflict: "cabinet_id,term_number" },
        )
        .select("*")
        .single();

      if (termErr || !savedRow) {
        throw new ApiError(
          500,
          termErr?.message || `Gagal menyimpan ${term.title}`,
          "DUES_TERM_SAVE_FAILED",
        );
      }
      savedTerms.push(serializeDuesTerm(savedRow as Record<string, unknown>));
    }

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPSERT_CABINET_DUES_TERMS",
      resourceType: "CabinetDuesTerm",
      resourceId: cabinet.id,
      beforeState: null,
      afterState: { terms: savedTerms, config: savedConfig },
    });
    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: `mengatur ${savedTerms.length} termin kas pengurus`,
      target: savedTerms.map((t) => t.title).join(", "),
      module: "Keuangan",
    });

    return apiOk({
      config: savedConfig,
      terms: savedTerms.sort((a, b) => a.term_number - b.term_number),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.isBendum && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Hanya Bendahara Umum yang dapat menghapus termin kas.",
        "FORBIDDEN",
      );
    }

    const { searchParams } = new URL(request.url);
    const termId = searchParams.get("termId");
    if (!termId) {
      throw new ApiError(400, "Parameter termId wajib diisi", "TERM_ID_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    const { data: existingTerm } = await admin
      .from("cabinet_dues_terms")
      .select("id, cabinet_id, title")
      .eq("id", termId)
      .maybeSingle();

    if (!existingTerm) {
      throw new ApiError(404, "Termin kas tidak ditemukan", "NOT_FOUND");
    }

    const { count } = await admin
      .from("cabinet_dues_payments")
      .select("id", { count: "exact", head: true })
      .eq("term_id", termId)
      .in("status", ["approved", "pending_review"]);

    if ((count ?? 0) > 0) {
      throw new ApiError(
        409,
        "Termin tidak dapat dihapus karena sudah ada bukti pembayaran atau pembayaran lunas.",
        "TERM_HAS_PAYMENTS",
      );
    }

    const { error: delErr } = await admin
      .from("cabinet_dues_terms")
      .delete()
      .eq("id", termId);

    if (delErr) {
      throw new ApiError(500, delErr.message, "TERM_DELETE_FAILED");
    }

    return apiOk({ deleted_term_id: termId });
  } catch (error) {
    return apiError(error);
  }
}
