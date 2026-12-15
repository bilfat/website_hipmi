import { z } from "zod";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const lookupOrderSchema = z
  .object({
    order_code: z.string().trim().min(4).max(64),
    verifier: z.string().trim().min(3).max(150), // NIM or Email matching the order
  })
  .strict();

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "ticket-lookup-order", 30, 600);
    const parsed = lookupOrderSchema.parse(await parseJsonBody(request));
    const codeUpper = parsed.order_code.trim().toUpperCase();
    const verifierLower = parsed.verifier.trim().toLowerCase();

    const admin = createSupabaseAdminClient();

    // First look up by ticket_reservations.order_code (or uuid id if full uuid provided)
    let { data: resRow } = await admin
      .from("ticket_reservations")
      .select(
        "id, order_code, event_id, ticket_type_id, participant_name, participant_nim, participant_email, participant_faculty, participant_study_program, amount, sale_channel, payment_method, payment_status, registration_status, reservation_expires_at, rejection_reason, created_at, events(id, title, schedule_start, schedule_end, location, whatsapp_group_url, poster_key, organizer_unit), event_ticket_types(id, name, price), issued_tickets(id, ticket_token, is_checked_in, checked_in_at, issued_at)",
      )
      .eq("order_code", codeUpper)
      .maybeSingle();

    // Fallback: allow searching by ticket_token (e.g. EVT-...) too!
    if (!resRow && codeUpper.startsWith("EVT-")) {
      const { data: ticketMatch } = await admin
        .from("issued_tickets")
        .select("reservation_id")
        .eq("ticket_token", codeUpper)
        .maybeSingle();
      if (ticketMatch && (ticketMatch as { reservation_id?: string }).reservation_id) {
        const res = await admin
          .from("ticket_reservations")
          .select(
            "id, order_code, event_id, ticket_type_id, participant_name, participant_nim, participant_email, participant_faculty, participant_study_program, amount, sale_channel, payment_method, payment_status, registration_status, reservation_expires_at, rejection_reason, created_at, events(id, title, schedule_start, schedule_end, location, whatsapp_group_url, poster_key, organizer_unit), event_ticket_types(id, name, price), issued_tickets(id, ticket_token, is_checked_in, checked_in_at, issued_at)",
          )
          .eq("id", (ticketMatch as { reservation_id: string }).reservation_id)
          .maybeSingle();
        resRow = res.data;
      }
    }

    if (!resRow) {
      throw new ApiError(
        404,
        "ID Order atau kode tiket tidak ditemukan.",
        "ORDER_NOT_FOUND",
      );
    }

    const rec = resRow as Record<string, unknown> & {
      participant_nim?: string;
      participant_email?: string;
      events?:
        | { poster_key?: string | null; [k: string]: unknown }
        | Array<{ poster_key?: string | null; [k: string]: unknown }>
        | null;
    };

    const matchesVerifier =
      (rec.participant_nim || "").trim().toLowerCase() === verifierLower ||
      (rec.participant_email || "").trim().toLowerCase() === verifierLower;

    if (!matchesVerifier) {
      throw new ApiError(
        403,
        "NIM atau Email tidak cocok dengan ID Order tersebut.",
        "VERIFIER_MISMATCH",
      );
    }

    const ev = Array.isArray(rec.events) ? rec.events[0] : rec.events;
    const posterUrl = ev?.poster_key ? resolvePublicAssetUrl(ev.poster_key) : null;

    const response = apiOk({
      reservation: {
        ...rec,
        events: ev ? { ...ev, poster_url: posterUrl } : null,
      },
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
