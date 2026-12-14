import { after } from "next/server";
import { createSupabaseAdminClient } from "./supabase";
import { dispatchIssuedTicketEmail } from "./ticket-email-dispatch";

export async function scheduleIssuedTicketEmail(input: {
  ticketId: string;
  ticketToken: string;
  recipientEmail: string;
  request: Request;
  sentBy?: string | null;
}): Promise<{ status: "pending" | "failed"; error: string | null }> {
  const admin = createSupabaseAdminClient();
  const { data: log, error: insertError } = await admin
    .from("ticket_delivery_logs")
    .insert({
      ticket_id: input.ticketId,
      recipient_email: input.recipientEmail,
      status: "pending",
      attempts: 1,
      last_error: null,
      sent_by: input.sentBy ?? null,
    })
    .select("id")
    .single();

  if (insertError || !log?.id) {
    console.error("ticket_email_schedule_failed", { ticketId: input.ticketId });
    return { status: "failed", error: "Email belum berhasil dijadwalkan" };
  }

  after(async () => {
    let delivery: { status: "sent" | "failed"; error: string | null };
    try {
      delivery = await dispatchIssuedTicketEmail(input.ticketToken, input.request);
    } catch {
      delivery = { status: "failed", error: "Pengiriman email gagal" };
    }
    const { error } = await createSupabaseAdminClient()
      .from("ticket_delivery_logs")
      .update({ status: delivery.status, last_error: delivery.error, sent_at: new Date().toISOString() })
      .eq("id", log.id);
    if (error) {
      console.error("ticket_email_delivery_log_update_failed", { ticketId: input.ticketId });
    }
  });

  return { status: "pending", error: null };
}
