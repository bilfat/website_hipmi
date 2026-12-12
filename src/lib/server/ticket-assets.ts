import { NextResponse } from "next/server";
import { ApiError } from "./http";
import { createSupabaseAdminClient } from "./supabase";

const TICKET_TOKEN_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

export interface IssuedTicketPdfRecord {
  ticketToken: string;
  participantName: string;
  participantNim: string;
  participantEmail: string;
  eventTitle: string;
  scheduleStart: string;
  scheduleEnd: string | null;
  location: string;
  cabinetName: string | null;
  ticketTypeName: string | null;
}

interface RawCabinetRow {
  id?: string;
  name?: string | null;
}

interface RawEventRow {
  id?: string;
  title?: string;
  organizer_unit?: string;
  schedule_start?: string;
  schedule_end?: string | null;
  location?: string | null;
  cabinets?: RawCabinetRow | RawCabinetRow[] | null;
}

interface RawTicketTypeRow {
  id?: string;
  name?: string | null;
}

interface RawIssuedTicketRow {
  id?: string;
  ticket_token: string;
  participant_name?: string;
  participant_nim?: string;
  participant_email?: string;
  events?: RawEventRow | RawEventRow[] | null;
  event_ticket_types?: RawTicketTypeRow | RawTicketTypeRow[] | null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

/**
 * Validate and normalize a dynamic `[token]` route parameter.
 */
export function parseTicketTokenParam(rawToken: string): string {
  const clean = rawToken.trim();
  if (!clean || clean.length > 64 || !TICKET_TOKEN_REGEX.test(clean)) {
    throw new ApiError(
      400,
      "Invalid ticket token format",
      "INVALID_TICKET_TOKEN",
    );
  }
  return clean;
}

/**
 * Verify that an issued ticket exists for `rawToken` and return its canonical token.
 */
export async function resolveIssuedTicketToken(
  rawToken: string,
): Promise<string> {
  const cleanToken = parseTicketTokenParam(rawToken);
  const supabase = createSupabaseAdminClient();

  const { data, error } = await supabase
    .from("issued_tickets")
    .select("id, ticket_token")
    .eq("ticket_token", cleanToken)
    .maybeSingle();

  if (error) {
    throw new ApiError(
      500,
      "Failed to look up ticket record",
      "TICKET_LOOKUP_FAILED",
    );
  }

  if (!data) {
    throw new ApiError(404, "Ticket not found", "TICKET_NOT_FOUND");
  }

  return (data as { ticket_token: string }).ticket_token;
}

/**
 * Load an issued ticket joined with event, ticket tier, and cabinet metadata
 * for rendering a downloadable E-Ticket PDF.
 */
export async function loadIssuedTicketPdfRecord(
  rawToken: string,
): Promise<IssuedTicketPdfRecord> {
  const cleanToken = parseTicketTokenParam(rawToken);
  const supabase = createSupabaseAdminClient();

  const { data, error } = await supabase
    .from("issued_tickets")
    .select(
      "id, ticket_token, participant_name, participant_nim, participant_email, events!inner(id, title, organizer_unit, schedule_start, schedule_end, location, cabinets(id, name)), event_ticket_types(id, name)",
    )
    .eq("ticket_token", cleanToken)
    .maybeSingle();

  if (error) {
    throw new ApiError(
      500,
      "Failed to look up ticket record",
      "TICKET_LOOKUP_FAILED",
    );
  }

  if (!data) {
    throw new ApiError(404, "Ticket not found", "TICKET_NOT_FOUND");
  }

  const row = data as RawIssuedTicketRow;
  const eventRow = unwrapSingle(row.events);
  if (!eventRow || !eventRow.title || !eventRow.schedule_start) {
    throw new ApiError(
      404,
      "Ticket event metadata not found",
      "TICKET_NOT_FOUND",
    );
  }

  const cabinetRow = unwrapSingle(eventRow.cabinets);
  const ticketTypeRow = unwrapSingle(row.event_ticket_types);

  return {
    ticketToken: row.ticket_token,
    participantName: row.participant_name ?? "-",
    participantNim: row.participant_nim ?? "-",
    participantEmail: row.participant_email ?? "-",
    eventTitle: eventRow.title,
    scheduleStart: eventRow.schedule_start,
    scheduleEnd: eventRow.schedule_end ?? null,
    location: eventRow.location?.trim() || "-",
    cabinetName: cabinetRow?.name ?? null,
    ticketTypeName: ticketTypeRow?.name ?? null,
  };
}

/**
 * Build a cacheable PNG response for QR and Code128 ticket verification images.
 */
export function buildTicketPngResponse(pngBuffer: Buffer): NextResponse {
  return new NextResponse(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
