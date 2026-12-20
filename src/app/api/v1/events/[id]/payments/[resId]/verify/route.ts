import { z } from "zod";
import { assertValidId } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { scheduleIssuedTicketEmail } from "@/lib/server/ticket-email-schedule";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import { syncEventRevenueToUnitWallet } from "@/lib/server/finance-sync";

export const dynamic = "force-dynamic";

const verifyPaymentSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    rejection_reason: z.string().trim().max(500).optional(),
  })
  .strict();

type PaymentResult = {
  reservation: {
    id: string;
    participant_email: string;
    payment_status: string;
    registration_status: string;
  };
  ticket: { id: string; ticket_token: string } | null;
  email_needed: boolean;
};

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; resId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canVerifyTicketPayment) {
      throw new ApiError(403, "Anda tidak memiliki izin memverifikasi pembayaran tiket", "FORBIDDEN");
    }

    const { id: eventId, resId } = await context.params;
    assertValidId(eventId, "Event ID");
    assertValidId(resId, "Reservation ID");
    const parsed = verifyPaymentSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    assertCanManageEvent(auth.perms, await fetchEventScope(admin, eventId));

    const { data, error } = await admin.rpc("verify_event_ticket_payment", {
      p_event_id: eventId,
      p_reservation_id: resId,
      p_actor_id: auth.userId,
      p_decision: parsed.decision,
      p_rejection_reason: parsed.rejection_reason ?? null,
    });
    if (error || !data) {
      throw new ApiError(409, "Reservasi tidak dapat diverifikasi pada status saat ini", "PAYMENT_VERIFY_FAILED");
    }

    const result = data as PaymentResult;
    if (!result.reservation?.id) {
      throw new ApiError(502, "Hasil verifikasi pembayaran tidak valid", "PAYMENT_VERIFY_FAILED");
    }

    const syncedFinanceTx = await syncEventRevenueToUnitWallet(admin, eventId);

    let emailDelivery: { status: string; error: string | null } | null = null;
    if (parsed.decision === "approve" && result.email_needed && result.ticket) {
      try {
        emailDelivery = await scheduleIssuedTicketEmail({
          ticketId: result.ticket.id,
          ticketToken: result.ticket.ticket_token,
          recipientEmail: result.reservation.participant_email,
          request,
          sentBy: auth.userId,
        });
      } catch (cause) {
        console.error("ticket_email_schedule_failed", {
          ticketId: result.ticket.id,
          error: cause instanceof Error ? cause.message : "unknown",
        });
        emailDelivery = { status: "failed", error: "Email belum berhasil dijadwalkan" };
      }
    }

    return apiOk({
      reservation: result.reservation,
      ticket: result.ticket,
      email_delivery: emailDelivery,
      synced_transaction: syncedFinanceTx,
    });
  } catch (error) {
    return apiError(error);
  }
}
