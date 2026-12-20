import { after } from "next/server";
import { z } from "zod";
import { assertValidId } from "@/lib/server/admin-domain";
import { loadActiveCabinetEmailBranding } from "@/lib/server/auth-email";
import { sendTicketRejectionEmail } from "@/lib/server/brevo";
import { getAppUrl } from "@/lib/server/env";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import { syncEventRevenueToUnitWallet } from "@/lib/server/finance-sync";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { deletePrivateObject } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { scheduleIssuedTicketEmail } from "@/lib/server/ticket-email-schedule";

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
    order_code?: string | null;
    participant_name?: string | null;
    participant_email: string;
    proof_object_key?: string | null;
    payment_status: string;
    registration_status: string;
  };
  ticket: { id: string; ticket_token: string } | null;
  email_needed: boolean;
  deleted?: boolean;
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
    if (parsed.decision === "reject" && !parsed.rejection_reason?.trim()) {
      throw new ApiError(400, "Alasan penolakan pembayaran wajib diisi", "REASON_REQUIRED");
    }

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

    if (parsed.decision === "reject") {
      const oldProofKey = result.reservation.proof_object_key;
      if (oldProofKey) {
        await deletePrivateObject(oldProofKey);
      }

      const recipientEmail = result.reservation.participant_email;
      const participantName = result.reservation.participant_name?.trim() || "Peserta";
      const orderCode = result.reservation.order_code ?? null;
      const rejectionReason = parsed.rejection_reason?.trim() || "Bukti transfer tidak sesuai";

      if (recipientEmail && recipientEmail.includes("@")) {
        const [{ data: evMeta }, branding] = await Promise.all([
          admin.from("events").select("title").eq("id", eventId).maybeSingle(),
          loadActiveCabinetEmailBranding(request),
        ]);
        const eventTitle =
          (evMeta as { title?: string | null } | null)?.title?.trim() || "Event HIPMI PT";
        const appUrl = getAppUrl(request).replace(/\/+$/, "");
        const rebuyUrl = `${appUrl}/aktivitas/agenda/${encodeURIComponent(eventId)}/tiket`;

        after(async () => {
          try {
            await sendTicketRejectionEmail({
              toEmail: recipientEmail,
              participantName,
              eventTitle,
              orderCode,
              rejectionReason,
              rebuyUrl,
              cabinetName: branding.cabinetName,
              hipmiLogoUrl: branding.hipmiLogoUrl,
              cabinetLogoUrl: branding.cabinetLogoUrl,
            });
          } catch (cause) {
            console.warn("ticket_rejection_email_failed", {
              reservationId: resId,
              error: cause instanceof Error ? cause.message : "unknown",
            });
          }
        });
      }

      return apiOk({
        deleted: Boolean(result.deleted ?? true),
        reservation: result.reservation,
        ticket: null,
        email_delivery: null,
        synced_transaction: null,
      });
    }

    const syncedFinanceTx = await syncEventRevenueToUnitWallet(admin, eventId);

    let emailDelivery: { status: string; error: string | null } | null = null;
    if (result.email_needed && result.ticket) {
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
      deleted: false,
      reservation: result.reservation,
      ticket: result.ticket,
      email_delivery: emailDelivery,
      synced_transaction: syncedFinanceTx,
    });
  } catch (error) {
    return apiError(error);
  }
}
