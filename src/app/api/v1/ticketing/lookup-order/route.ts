import { z } from "zod";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { safePurgeExpiredTicketReservations } from "@/lib/server/ticket-reservation-cleanup";

export const dynamic = "force-dynamic";

const RESERVATION_SELECT =
  "id, order_code, event_id, ticket_type_id, participant_name, participant_nim, participant_email, participant_faculty, participant_study_program, amount, sale_channel, payment_method, payment_status, registration_status, reservation_expires_at, rejection_reason, created_at, events(id, title, schedule_start, schedule_end, location, whatsapp_group_url, poster_key, organizer_unit), event_ticket_types(id, name, price), issued_tickets(id, ticket_token, is_checked_in, checked_in_at, issued_at)";

const lookupOrderSchema = z
  .object({
    order_code: z.string().trim().min(2).max(150),
    verifier: z.string().trim().min(3).max(150), // NIM or Email matching the order
  })
  .strict();

type RawEvent = {
  title?: string | null;
  poster_key?: string | null;
  [k: string]: unknown;
};

type RawReservation = Record<string, unknown> & {
  participant_nim?: string | null;
  participant_email?: string | null;
  payment_status?: string | null;
  registration_status?: string | null;
  created_at?: string | null;
  events?: RawEvent | RawEvent[] | null;
};

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function unwrapEvent(events: RawReservation["events"]): RawEvent | null {
  return Array.isArray(events) ? (events[0] ?? null) : (events ?? null);
}

function formatReservationRow(rec: RawReservation) {
  const ev = unwrapEvent(rec.events);
  const posterUrl = ev?.poster_key ? resolvePublicAssetUrl(ev.poster_key) : null;
  const rawTickets = rec.issued_tickets;
  const issuedTickets = Array.isArray(rawTickets)
    ? rawTickets
    : rawTickets && typeof rawTickets === "object"
      ? [rawTickets]
      : [];
  return {
    ...rec,
    issued_tickets: issuedTickets,
    events: ev ? { ...ev, poster_url: posterUrl } : null,
  };
}

function isApprovedReservation(rec: RawReservation): boolean {
  return (
    rec.payment_status === "paid" ||
    rec.payment_status === "not_required" ||
    rec.registration_status === "issued" ||
    rec.registration_status === "approved"
  );
}

function matchesParticipantVerifier(rec: RawReservation, verifierLower: string): boolean {
  return (
    (rec.participant_nim || "").trim().toLowerCase() === verifierLower ||
    (rec.participant_email || "").trim().toLowerCase() === verifierLower
  );
}

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "ticket-lookup-order", 30, 600);
    const parsed = lookupOrderSchema.parse(await parseJsonBody(request));
    const queryTrimmed = parsed.order_code.trim();
    const codeUpper = queryTrimmed.toUpperCase();
    const queryLower = queryTrimmed.toLowerCase();
    const verifierLower = parsed.verifier.trim().toLowerCase();

    const admin = createSupabaseAdminClient();
    await safePurgeExpiredTicketReservations(admin);

    // 1. Direct lookup by unique order_code or EVT-... ticket_token
    let { data: resRow } = await admin
      .from("ticket_reservations")
      .select(RESERVATION_SELECT)
      .eq("order_code", codeUpper)
      .maybeSingle();

    if (!resRow && codeUpper.startsWith("EVT-")) {
      const { data: ticketMatch } = await admin
        .from("issued_tickets")
        .select("reservation_id")
        .eq("ticket_token", codeUpper)
        .maybeSingle();
      if (ticketMatch && (ticketMatch as { reservation_id?: string }).reservation_id) {
        const res = await admin
          .from("ticket_reservations")
          .select(RESERVATION_SELECT)
          .eq("id", (ticketMatch as { reservation_id: string }).reservation_id)
          .maybeSingle();
        resRow = res.data;
      }
    }

    if (resRow) {
      const rec = resRow as RawReservation;
      if (!matchesParticipantVerifier(rec, verifierLower)) {
        throw new ApiError(
          403,
          "NIM atau Email tidak cocok dengan ID Order tersebut.",
          "VERIFIER_MISMATCH",
        );
      }

      const formatted = formatReservationRow(rec);
      const response = apiOk({
        reservation: formatted,
        reservations: [formatted],
      });
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }

    // 2. Event name lookup scoped to verified participant NIM/Email (case-insensitive)
    const escapedVerifier = escapeLikePattern(parsed.verifier.trim()).replace(/"/g, "");
    const { data: participantRows, error: listErr } = await admin
      .from("ticket_reservations")
      .select(RESERVATION_SELECT)
      .or(
        `participant_nim.ilike."${escapedVerifier}",participant_email.ilike."${escapedVerifier}"`,
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (listErr) {
      throw new ApiError(500, "Gagal mencari data pesanan.", "LOOKUP_FAILED");
    }

    const verifiedRows = ((participantRows ?? []) as RawReservation[]).filter((row) =>
      matchesParticipantVerifier(row, verifierLower),
    );

    const exactTitleMatches = verifiedRows.filter((row) => {
      const title = unwrapEvent(row.events)?.title?.trim().toLowerCase() ?? "";
      return title === queryLower;
    });

    const partialTitleMatches =
      exactTitleMatches.length > 0
        ? exactTitleMatches
        : verifiedRows.filter((row) => {
            const title = unwrapEvent(row.events)?.title?.trim().toLowerCase() ?? "";
            return title.includes(queryLower);
          });

    if (partialTitleMatches.length === 0) {
      throw new ApiError(
        404,
        "ID Order, kode tiket, atau nama event tidak ditemukan untuk NIM/Email tersebut.",
        "ORDER_NOT_FOUND",
      );
    }

    const sorted = [...partialTitleMatches].sort((a, b) => {
      const approvedDiff =
        Number(isApprovedReservation(b)) - Number(isApprovedReservation(a));
      if (approvedDiff !== 0) return approvedDiff;
      return String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
    });

    const formattedList = sorted.map(formatReservationRow);
    const response = apiOk({
      reservation: formattedList[0],
      reservations: formattedList,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
