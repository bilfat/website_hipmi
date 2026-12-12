import { NextRequest } from "next/server";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { assertReservationAccess } from "@/lib/server/guest-reservation-access";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { parseTicketTokenParam } from "@/lib/server/ticket-assets";
import {
  readTicketClaimCookie,
  verifyTicketClaimToken,
} from "@/lib/server/ticket-claim-access";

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
        "id, ticket_token, event_id, ticket_type_id, reservation_id, participant_name, participant_nim, participant_email, is_checked_in, checked_in_at, status, issued_at, events(id, title, organizer_unit, schedule_start, schedule_end, location, cabinets(name)), event_ticket_types(id, name, price), ticket_reservations(id, user_id)",
      )
      .eq("ticket_token", cleanToken)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "E-Tiket tidak ditemukan", "NOT_FOUND");
    }

    const row = data as {
      id: string;
      ticket_token: string;
      reservation_id: string | null;
      participant_nim: string;
      ticket_reservations?: { id?: string; user_id?: string | null } | Array<{ id?: string; user_id?: string | null }> | null;
    };

    const claimOk = verifyTicketClaimToken(readTicketClaimCookie(req), row.participant_nim);
    if (!claimOk) {
      const resRel = Array.isArray(row.ticket_reservations)
        ? row.ticket_reservations[0]
        : row.ticket_reservations;
      if (resRel?.id) {
        await assertReservationAccess(req, {
          id: resRel.id,
          user_id: resRel.user_id ?? null,
        });
      } else {
        throw new ApiError(404, "E-Tiket tidak ditemukan", "NOT_FOUND");
      }
    }

    const { ticket_reservations: _res, ...safeTicket } = data as Record<string, unknown>;
    const response = apiOk({ ticket: safeTicket });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
