import { createHmac, timingSafeEqual } from "node:crypto";
import { getSupabaseServiceEnv } from "./env";
import { ApiError, requireAuth } from "./http";
import { createSupabaseAdminClient } from "./supabase";
import { readTicketQueueSession, ticketQueueSessionHash } from "./ticket-queue";

const ACCESS_LIFETIME_SECONDS = 7 * 24 * 60 * 60;
const ACCESS_CONTEXT = "hipmi:ticket-reservation:guest-access:v1";

export function reservationAccessCookieName(reservationId: string): string {
  return `hipmi_reservation_${reservationId}`;
}

function signature(reservationId: string, expiresAt: number): Buffer {
  return createHmac("sha256", getSupabaseServiceEnv().serviceRoleKey)
    .update(`${ACCESS_CONTEXT}:${reservationId}:${expiresAt}`)
    .digest();
}

export function issueReservationAccess(
  reservationId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const expiresAt = nowSeconds + ACCESS_LIFETIME_SECONDS;
  return `${expiresAt}.${signature(reservationId, expiresAt).toString("base64url")}`;
}

export function verifyReservationAccess(
  reservationId: string,
  accessToken: string | null | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!accessToken || !/^\d{10}\.([A-Za-z0-9_-]{43})$/.test(accessToken)) {
    return false;
  }
  const [expiresText, suppliedSignature] = accessToken.split(".");
  const expiresAt = Number(expiresText);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= nowSeconds ||
    expiresAt > nowSeconds + ACCESS_LIFETIME_SECONDS
  ) {
    return false;
  }
  const expected = signature(reservationId, expiresAt);
  const supplied = Buffer.from(suppliedSignature, "base64url");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim();
  }
  return null;
}

/**
 * A reservation UUID identifies a row but does not grant access. The browser
 * receives an HttpOnly possession cookie when the reservation is created.
 * A signed-in owner can also use the endpoint after that cookie expires.
 */
export async function assertReservationAccess(
  request: Request,
  reservation: { id: string; event_id: string; user_id: string | null },
): Promise<void> {
  const accessToken = readCookie(request, reservationAccessCookieName(reservation.id));
  if (verifyReservationAccess(reservation.id, accessToken)) return;

  // A lost reservation response may also lose its access cookie. The used queue
  // session still proves possession of this exact reservation for one hour.
  const queueSession = readTicketQueueSession(request, reservation.event_id);
  if (queueSession) {
    const { data: queueEntry } = await createSupabaseAdminClient()
      .from("ticket_queue_entries")
      .select("id")
      .eq("event_id", reservation.event_id)
      .eq("session_hash", ticketQueueSessionHash(queueSession))
      .eq("reservation_id", reservation.id)
      .eq("status", "used")
      .maybeSingle();
    if (queueEntry) return;
  }

  if (reservation.user_id) {
    try {
      const auth = await requireAuth(request);
      if (auth.userId === reservation.user_id) return;
    } catch {
      // Keep the same response for unknown and unauthorized reservations.
    }
  }

  throw new ApiError(404, "Reservasi tidak ditemukan", "NOT_FOUND");
}

export const RESERVATION_ACCESS_COOKIE_MAX_AGE = ACCESS_LIFETIME_SECONDS;
