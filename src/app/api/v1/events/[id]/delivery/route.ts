import { assertValidId, throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertCanViewEventOps, fetchEventScope } from "@/lib/server/event-access";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (
      auth.perms.isBendum ||
      (!auth.perms.isTopManagement &&
        !auth.perms.isSekum &&
        !auth.perms.isKabid &&
        !auth.perms.canManageEvents &&
        !auth.perms.canVerifyTicketPayment &&
        !auth.perms.isSystemAdmin)
    ) {
      throw new ApiError(403, "Anda tidak memiliki izin melihat log pengiriman e-tiket", "FORBIDDEN");
    }

    const { id: eventId } = await context.params;
    assertValidId(eventId, "Event ID");

    const admin = createSupabaseAdminClient();
    assertCanViewEventOps(auth.perms, await fetchEventScope(admin, eventId));

    const { data: tickets, error: tErr } = await admin
      .from("issued_tickets")
      .select("id")
      .eq("event_id", eventId);

    if (tErr) {
      throwMappedDbError(tErr, { defaultMessage: "Gagal memuat daftar tiket" });
    }

    const ticketIds = (tickets ?? []).map((t) => (t as { id: string }).id);
    if (ticketIds.length === 0) {
      return apiOk({ logs: [] });
    }

    const { data: logs, error: lErr } = await admin
      .from("ticket_delivery_logs")
      .select("id, ticket_id, recipient_email, status, attempts, last_error, sent_by, sent_at")
      .in("ticket_id", ticketIds)
      .order("sent_at", { ascending: false });

    if (lErr) {
      throwMappedDbError(lErr, { defaultMessage: "Gagal memuat log pengiriman tiket" });
    }

    return apiOk({ logs: logs ?? [] });
  } catch (error) {
    return apiError(error);
  }
}
