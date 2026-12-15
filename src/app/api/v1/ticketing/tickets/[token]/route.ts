import { NextRequest } from "next/server";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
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
        "id, ticket_token, event_id, ticket_type_id, reservation_id, participant_name, participant_nim, participant_email, is_checked_in, checked_in_at, issued_at, events(id, title, organizer_unit, schedule_start, schedule_end, location, poster_key, whatsapp_group_url, cabinets(name, logo_key), projects(id, name, logo_key)), event_ticket_types(id, name, price), ticket_reservations(id, user_id, order_code, participant_faculty, participant_study_program)",
      )
      .eq("ticket_token", cleanToken)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "E-Tiket tidak ditemukan", "NOT_FOUND");
    }

    const raw = data as Record<string, unknown>;
    const rawEvent = (Array.isArray(raw.events) ? raw.events[0] : raw.events) as
      | Record<string, unknown>
      | null
      | undefined;
    const rawCab = rawEvent?.cabinets
      ? ((Array.isArray(rawEvent.cabinets) ? rawEvent.cabinets[0] : rawEvent.cabinets) as Record<string, unknown>)
      : null;
    const rawProj = rawEvent?.projects
      ? ((Array.isArray(rawEvent.projects) ? rawEvent.projects[0] : rawEvent.projects) as Record<string, unknown>)
      : null;
    const rawRes = raw.ticket_reservations
      ? ((Array.isArray(raw.ticket_reservations) ? raw.ticket_reservations[0] : raw.ticket_reservations) as Record<string, unknown>)
      : null;

    // Valid high-entropy ticket_token acts as bearer credential (consistent with /pdf, /qr, /barcode)
    const { ticket_reservations: _res, ...restTicket } = raw;
    const enrichedEvent = rawEvent
      ? {
          ...rawEvent,
          poster_url: resolvePublicAssetUrl(
            typeof rawEvent.poster_key === "string" ? rawEvent.poster_key : null,
          ),
          cabinet_logo_url: resolvePublicAssetUrl(
            typeof rawCab?.logo_key === "string" ? rawCab.logo_key : null,
          ),
          project_name: typeof rawProj?.name === "string" ? rawProj.name : null,
          project_logo_url: resolvePublicAssetUrl(
            typeof rawProj?.logo_key === "string" ? rawProj.logo_key : null,
          ),
        }
      : null;

    const safeTicket = {
      ...restTicket,
      events: enrichedEvent,
      order_code: typeof rawRes?.order_code === "string" ? rawRes.order_code : null,
      participant_faculty:
        typeof rawRes?.participant_faculty === "string" ? rawRes.participant_faculty : null,
      participant_study_program:
        typeof rawRes?.participant_study_program === "string"
          ? rawRes.participant_study_program
          : null,
    };

    const response = apiOk({ ticket: safeTicket });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
