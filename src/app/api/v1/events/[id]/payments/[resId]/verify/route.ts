import crypto from "crypto";
import { z } from "zod";
import { assertValidId } from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { dispatchIssuedTicketEmail } from "@/lib/server/ticket-email-dispatch";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";

export const dynamic = "force-dynamic";

const verifyPaymentSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    rejection_reason: z.string().trim().max(500).optional(),
  })
  .strict();

function buildEventUniqueTicketToken(eventId: string): string {
  const cleanEvent = eventId.replace(/-/g, "").toUpperCase().slice(0, 6);
  const rand = crypto.randomBytes(6).toString("hex").toUpperCase();
  return `EVT-${cleanEvent}-${rand}`;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; resId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canVerifyTicketPayment) {
      throw new ApiError(
        403,
        "Anda tidak memiliki izin memverifikasi pembayaran tiket",
        "FORBIDDEN",
      );
    }

    const { id: eventId, resId } = await context.params;
    assertValidId(eventId, "Event ID");
    assertValidId(resId, "Reservation ID");
    const parsed = verifyPaymentSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    assertCanManageEvent(auth.perms, await fetchEventScope(admin, eventId));
    const { data: resRow, error: resErr } = await admin
      .from("ticket_reservations")
      .select("*")
      .eq("id", resId)
      .eq("event_id", eventId)
      .maybeSingle();

    if (resErr || !resRow) {
      throw new ApiError(404, "Reservasi tiket tidak ditemukan", "NOT_FOUND");
    }

    const reservation = resRow as {
      id: string;
      event_id: string;
      ticket_type_id: string;
      participant_name: string;
      participant_nim: string;
      participant_email: string;
      payment_status: string;
      registration_status: string;
    };

    if (["expired", "cancelled"].includes(reservation.registration_status)) {
      throw new ApiError(
        409,
        `Reservasi berstatus "${reservation.registration_status}" tidak dapat diverifikasi`,
        "RESERVATION_NOT_VERIFIABLE",
      );
    }

    const { data: tierRow } = await admin
      .from("event_ticket_types")
      .select("id, quota_reserved, quota_sold, quota_total")
      .eq("id", reservation.ticket_type_id)
      .maybeSingle();

    const tier = tierRow as {
      id: string;
      quota_reserved: number;
      quota_sold: number;
      quota_total: number;
    } | null;

    if (parsed.decision === "reject") {
      if (reservation.payment_status === "paid") {
        throw new ApiError(409, "Pembayaran yang sudah lunas tidak dapat ditolak", "ALREADY_PAID");
      }
      const { data: rejected, error: rejErr } = await admin
        .from("ticket_reservations")
        .update({
          payment_status: "rejected",
          registration_status: "rejected",
          rejection_reason: parsed.rejection_reason ?? null,
          verified_by: auth.userId,
          verified_at: new Date().toISOString(),
        })
        .eq("id", reservation.id)
        .select("*")
        .single();
      if (rejErr) {
        throw new ApiError(500, "Gagal menolak pembayaran tiket", "PAYMENT_REJECT_FAILED");
      }
      if (tier && reservation.registration_status !== "rejected" && tier.quota_reserved > 0) {
        await admin
          .from("event_ticket_types")
          .update({ quota_reserved: Math.max(0, tier.quota_reserved - 1) })
          .eq("id", tier.id);
      }
      return apiOk({ reservation: rejected });
    }

    if (reservation.payment_status === "paid") {
      const { data: alreadyTicket } = await admin
        .from("issued_tickets")
        .select("*")
        .eq("reservation_id", reservation.id)
        .maybeSingle();
      return apiOk({ reservation, ticket: alreadyTicket ?? null });
    }

    const { data: updatedRes, error: updErr } = await admin
      .from("ticket_reservations")
      .update({
        payment_status: "paid",
        registration_status: "confirmed",
        verified_by: auth.userId,
        verified_at: new Date().toISOString(),
      })
      .eq("id", reservation.id)
      .neq("payment_status", "paid")
      .select("*")
      .maybeSingle();

    if (updErr) {
      throw new ApiError(500, "Gagal memperbarui status pembayaran tiket", "PAYMENT_VERIFY_FAILED");
    }
    if (!updatedRes) {
      throw new ApiError(409, "Pembayaran tiket sudah diverifikasi sebelumnya", "ALREADY_PAID");
    }

    if (tier) {
      const nextReserved = Math.max(0, tier.quota_reserved - 1);
      const nextSold = tier.quota_sold + 1;
      await admin
        .from("event_ticket_types")
        .update({
          quota_reserved: nextReserved,
          quota_sold: nextSold,
          ...(nextSold >= tier.quota_total ? { status: "sold_out" } : {}),
        })
        .eq("id", tier.id);
    }

    const { data: existingTicket } = await admin
      .from("issued_tickets")
      .select("*")
      .eq("reservation_id", reservation.id)
      .maybeSingle();

    let ticket = existingTicket as { id: string; ticket_token: string } | null;
    if (!ticket) {
      const token = buildEventUniqueTicketToken(eventId);
      const { data: createdTicket, error: tErr } = await admin
        .from("issued_tickets")
        .insert({
          reservation_id: reservation.id,
          event_id: eventId,
          ticket_type_id: reservation.ticket_type_id,
          ticket_token: token,
          participant_name: reservation.participant_name,
          participant_nim: reservation.participant_nim,
          participant_email: reservation.participant_email,
        })
        .select("*")
        .single();
      if (tErr || !createdTicket) {
        throw new ApiError(500, "Gagal menerbitkan e-tiket", "TICKET_ISSUE_FAILED");
      }
      ticket = createdTicket as { id: string; ticket_token: string };
    }

    const delivery = await dispatchIssuedTicketEmail(ticket.ticket_token, request);

    await admin.from("ticket_delivery_logs").insert({
      ticket_id: ticket.id,
      recipient_email: reservation.participant_email,
      status: delivery.status,
      attempts: 1,
      last_error: delivery.error,
      sent_by: auth.userId,
    });

    return apiOk({
      reservation: updatedRes,
      ticket,
      email_delivery: delivery,
    });
  } catch (error) {
    return apiError(error);
  }
}
