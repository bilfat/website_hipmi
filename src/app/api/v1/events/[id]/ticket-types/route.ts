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
    price: z.number().int().nonnegative(),
    quota_total: z.number().int().positive(),
    status: z.enum(["open", "closed", "sold_out"]).optional().default("open"),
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
    const { data, error } = await admin
      .from("event_ticket_types")
      .insert({
        event_id: eventId,
        name: parsed.name,
        price: parsed.price,
        quota_total: parsed.quota_total,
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
    const { data, error } = await admin
      .from("event_ticket_types")
      .update({
        name: parsed.name,
        price: parsed.price,
        quota_total: parsed.quota_total,
        status: parsed.status,
      })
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
