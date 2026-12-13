import { assertValidId } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { dispatchIssuedTicketEmail } from "@/lib/server/ticket-email-dispatch";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; ticketId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (
      auth.perms.isBendum ||
      (!auth.perms.canManageEvents && !auth.perms.canVerifyTicketPayment)
    ) {
      throw new ApiError(403, "Anda tidak memiliki izin mengirim ulang e-tiket", "FORBIDDEN");
    }

    const { id: eventId, ticketId } = await context.params;
    assertValidId(eventId, "Event ID");
    assertValidId(ticketId, "Ticket ID");

    const admin = createSupabaseAdminClient();
    assertCanManageEvent(auth.perms, await fetchEventScope(admin, eventId));
    const { data: ticketRow } = await admin
      .from("issued_tickets")
      .select("id, ticket_token, event_id, participant_email")
      .eq("id", ticketId)
      .eq("event_id", eventId)
      .maybeSingle();

    if (!ticketRow) {
      throw new ApiError(404, "Tiket tidak ditemukan", "TICKET_NOT_FOUND");
    }

    const ticket = ticketRow as {
      id: string;
      ticket_token: string;
      participant_email: string;
    };

    const { count: prevAttempts } = await admin
      .from("ticket_delivery_logs")
      .select("id", { count: "exact", head: true })
      .eq("ticket_id", ticket.id);

    const nextAttempts = (prevAttempts ?? 0) + 1;
    const result = await dispatchIssuedTicketEmail(ticket.ticket_token, request);

    await admin.from("ticket_delivery_logs").insert({
      ticket_id: ticket.id,
      recipient_email: ticket.participant_email,
      status: result.status,
      attempts: nextAttempts,
      last_error: result.error,
      sent_by: auth.userId,
    });

    if (result.status === "failed") {
      throw new ApiError(502, result.error || "Gagal mengirim email e-tiket", "EMAIL_SEND_FAILED");
    }

    return apiOk({
      resent: true,
      ticket_id: ticket.id,
      ticket_token: ticket.ticket_token,
      attempts: nextAttempts,
    });
  } catch (error) {
    return apiError(error);
  }
}
