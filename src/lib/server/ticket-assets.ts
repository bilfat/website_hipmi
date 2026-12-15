import { NextResponse } from "next/server";
import { ApiError } from "./http";
import { resolvePublicAssetUrl } from "./r2";
import { createSupabaseAdminClient } from "./supabase";

const TICKET_TOKEN_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

export interface IssuedTicketPdfRecord {
  ticketToken: string;
  participantName: string;
  participantNim: string;
  participantEmail: string;
  eventTitle: string;
  organizerUnit?: string | null;
  scheduleStart: string;
  scheduleEnd: string | null;
  location: string;
  cabinetName: string | null;
  cabinetLogoUrl?: string | null;
  projectName?: string | null;
  projectLogoUrl?: string | null;
  posterUrl?: string | null;
  whatsappGroupUrl?: string | null;
  ticketTypeName: string | null;
  orderCode?: string | null;
  faculty?: string | null;
  studyProgram?: string | null;
  isCheckedIn?: boolean;
  checkedInAt?: string | null;
}

interface RawCabinetRow {
  id?: string;
  name?: string | null;
  logo_key?: string | null;
}

interface RawProjectRow {
  id?: string;
  name?: string | null;
  logo_key?: string | null;
}

interface RawEventRow {
  id?: string;
  title?: string;
  organizer_unit?: string;
  schedule_start?: string;
  schedule_end?: string | null;
  location?: string | null;
  poster_key?: string | null;
  whatsapp_group_url?: string | null;
  cabinets?: RawCabinetRow | RawCabinetRow[] | null;
  projects?: RawProjectRow | RawProjectRow[] | null;
}

interface RawTicketTypeRow {
  id?: string;
  name?: string | null;
}

interface RawReservationRow {
  order_code?: string | null;
  participant_faculty?: string | null;
  participant_study_program?: string | null;
}

interface RawIssuedTicketRow {
  id?: string;
  ticket_token: string;
  participant_name?: string;
  participant_nim?: string;
  participant_email?: string;
  is_checked_in?: boolean | null;
  checked_in_at?: string | null;
  events?: RawEventRow | RawEventRow[] | null;
  event_ticket_types?: RawTicketTypeRow | RawTicketTypeRow[] | null;
  ticket_reservations?: RawReservationRow | RawReservationRow[] | null;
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
      "id, ticket_token, participant_name, participant_nim, participant_email, is_checked_in, checked_in_at, events!inner(id, title, organizer_unit, schedule_start, schedule_end, location, poster_key, whatsapp_group_url, cabinets(id, name, logo_key), projects(id, name, logo_key)), event_ticket_types(id, name), ticket_reservations(order_code, participant_faculty, participant_study_program)",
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
  const projectRow = unwrapSingle(eventRow.projects);
  const ticketTypeRow = unwrapSingle(row.event_ticket_types);
  const reservationRow = unwrapSingle(row.ticket_reservations);

  return {
    ticketToken: row.ticket_token,
    participantName: row.participant_name ?? "-",
    participantNim: row.participant_nim ?? "-",
    participantEmail: row.participant_email ?? "-",
    eventTitle: eventRow.title,
    organizerUnit: eventRow.organizer_unit ?? null,
    scheduleStart: eventRow.schedule_start,
    scheduleEnd: eventRow.schedule_end ?? null,
    location: eventRow.location?.trim() || "-",
    cabinetName: cabinetRow?.name ?? null,
    cabinetLogoUrl: resolvePublicAssetUrl(cabinetRow?.logo_key ?? null),
    projectName: projectRow?.name ?? null,
    projectLogoUrl: resolvePublicAssetUrl(projectRow?.logo_key ?? null),
    posterUrl: resolvePublicAssetUrl(eventRow.poster_key ?? null),
    whatsappGroupUrl: eventRow.whatsapp_group_url ?? null,
    ticketTypeName: ticketTypeRow?.name ?? null,
    orderCode: reservationRow?.order_code ?? null,
    faculty: reservationRow?.participant_faculty ?? null,
    studyProgram: reservationRow?.participant_study_program ?? null,
    isCheckedIn: Boolean(row.is_checked_in),
    checkedInAt: row.checked_in_at ?? null,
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
      "Cache-Control": "private, no-store",
    },
  });
}
