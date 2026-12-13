import { z } from "zod";
import { assertValidId, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";

export const dynamic = "force-dynamic";

const ticketTypeSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(1000).optional().default(""),
    price: z.number().int().nonnegative(),
    quota_total: z.number().int().positive(),
    sales_start: z.string().trim().min(8).optional(),
    sales_end: z.string().trim().min(8).optional(),
    status: z.enum(["draft", "open", "closed", "sold_out"]).optional().default("open"),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageEvents && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin mengelola jenis tiket", "FORBIDDEN");
    }

    const { id: eventId } = await context.params;
    assertValidId(eventId, "Event ID");
    const parsed = ticketTypeSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    assertCanManageEvent(auth.perms, await fetchEventScope(admin, eventId));

    const { data: evRow } = await admin
      .from("events")
      .select("schedule_end")
      .eq("id", eventId)
      .maybeSingle();

    const salesStart = parsed.sales_start
      ? new Date(parsed.sales_start).toISOString()
      : new Date().toISOString();
    const defaultEnd =
      (evRow as { schedule_end?: string } | null)?.schedule_end ??
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const salesEnd = parsed.sales_end
      ? new Date(parsed.sales_end).toISOString()
      : defaultEnd;
    if (new Date(salesEnd).getTime() < new Date(salesStart).getTime()) {
      throw new ApiError(
        400,
        "Waktu akhir penjualan tiket tidak boleh lebih awal dari waktu mulai",
        "INVALID_SALES_WINDOW",
      );
    }

    if (new Date(salesEnd).getTime() < new Date(salesStart).getTime()) {
      throw new ApiError(400, "Jadwal akhir penjualan harus setelah jadwal mulai", "INVALID_SALES_WINDOW");
    }

    const { data, error } = await admin
      .from("event_ticket_types")
      .insert({
        event_id: eventId,
        name: parsed.name,
        description: parsed.description,
        price: parsed.price,
        quota_total: parsed.quota_total,
        sales_start: salesStart,
        sales_end: salesEnd,
        status: parsed.status,
      })
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal menambah jenis tiket" });
    return apiOk({ ticket_type: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageEvents && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin mengubah jenis tiket", "FORBIDDEN");
    }

    const { id: eventId } = await context.params;
    assertValidId(eventId, "Event ID");
    const parsed = ticketTypeSchema.parse(await parseJsonBody(request));
    if (!parsed.id) throw new ApiError(400, "id jenis tiket wajib diisi", "ID_REQUIRED");

    const admin = createSupabaseAdminClient();
    assertCanManageEvent(auth.perms, await fetchEventScope(admin, eventId));

    const { data: existingTier } = await admin
      .from("event_ticket_types")
      .select("id, quota_reserved, quota_sold, sales_start, sales_end")
      .eq("id", parsed.id)
      .eq("event_id", eventId)
      .maybeSingle();
    if (!existingTier) {
      throw new ApiError(404, "Jenis tiket tidak ditemukan", "NOT_FOUND");
    }
    const existingRow = existingTier as {
      quota_reserved: number;
      quota_sold: number;
      sales_start: string;
      sales_end: string;
    };
    const minQuota = (existingRow.quota_reserved || 0) + (existingRow.quota_sold || 0);
    if (parsed.quota_total < minQuota) {
      throw new ApiError(
        400,
        `Total kuota tidak boleh kurang dari jumlah tiket terpesan & terjual (${minQuota})`,
        "QUOTA_BELOW_USED",
      );
    }
    const startMs = new Date(parsed.sales_start || existingRow.sales_start).getTime();
    const endMs = new Date(parsed.sales_end || existingRow.sales_end).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs < startMs) {
      throw new ApiError(
        400,
        "Waktu akhir penjualan tiket tidak boleh lebih awal dari waktu mulai",
        "INVALID_SALES_WINDOW",
      );
    }

    const updatePayload: Record<string, unknown> = {
      name: parsed.name,
      description: parsed.description,
      price: parsed.price,
      quota_total: parsed.quota_total,
      status: parsed.status,
    };
    if (parsed.sales_start) {
      updatePayload.sales_start = new Date(parsed.sales_start).toISOString();
    }
    if (parsed.sales_end) {
      updatePayload.sales_end = new Date(parsed.sales_end).toISOString();
    }

    const { data, error } = await admin
      .from("event_ticket_types")
      .update(updatePayload)
      .eq("id", parsed.id)
      .eq("event_id", eventId)
      .select("*")
      .single();

    if (error || !data) throwMappedDbError(error, { defaultMessage: "Gagal mengubah jenis tiket" });
    return apiOk({ ticket_type: data });
  } catch (error) {
    return apiError(error);
  }
}
