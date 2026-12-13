import { NextRequest } from "next/server";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { parseTicketTokenParam } from "@/lib/server/ticket-assets";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    await enforcePublicRateLimit(req, "ticket-detail", 30, 60);
    const { token } = await context.params;
    const cleanToken = parseTicketTokenParam(token);

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("issued_tickets")
      .select(
        "id, ticket_token, event_id, ticket_type_id, reservation_id, participant_name, participant_nim, participant_email, is_checked_in, checked_in_at, issued_at, events(id, title, organizer_unit, schedule_start, schedule_end, location, cabinets(name)), event_ticket_types(id, name, price), ticket_reservations(id, user_id)",
      )
      .eq("ticket_token", cleanToken)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "E-Tiket tidak ditemukan", "NOT_FOUND");
    }

    // Valid high-entropy ticket_token acts as bearer credential (consistent with /pdf, /qr, /barcode)
    const { ticket_reservations: _res, ...safeTicket } = data as Record<string, unknown>;
    const response = apiOk({ ticket: safeTicket });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
