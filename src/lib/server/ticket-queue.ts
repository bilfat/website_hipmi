import { createHmac, randomBytes } from "node:crypto";
import { ApiError } from "./permissions";
import { getSupabaseServiceEnv } from "./env";
import { createSupabaseAdminClient } from "./supabase";

const QUEUE_SESSION_MAX_AGE = 60 * 60;
const QUEUE_COOKIE_PREFIX = "hipmi_ticket_queue_";

export function ticketQueueCookieName(eventId: string): string {
  return `${QUEUE_COOKIE_PREFIX}${eventId}`;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator >= 0 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

export function readTicketQueueSession(request: Request, eventId: string): string | null {
  const session = readCookie(request, ticketQueueCookieName(eventId));
  return session && /^[a-f0-9]{64}$/.test(session) ? session : null;
}

export function createTicketQueueSession(): string {
  return randomBytes(32).toString("hex");
}

export function ticketQueueSessionHash(session: string): string {
  return createHmac("sha256", getSupabaseServiceEnv().serviceRoleKey)
    .update(`hipmi:ticket-queue:v1:${session}`)
    .digest("hex");
}

export function ticketQueueCookieOptions(request: Request) {
  return {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax" as const,
    path: "/",
    maxAge: QUEUE_SESSION_MAX_AGE,
  };
}

/** Atomically claim one admission. A second tab or retry cannot reserve twice. */
export async function claimTicketQueueAdmission(request: Request, eventId: string): Promise<string> {
  const session = readTicketQueueSession(request, eventId);
  if (!session) {
    throw new ApiError(409, "Masuk antrean tiket terlebih dahulu", "QUEUE_REQUIRED");
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ticket_queue_entries")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("event_id", eventId)
    .eq("session_hash", ticketQueueSessionHash(session))
    .eq("status", "admitted")
    .gt("lease_until", new Date().toISOString())
    .select("id")
    .maybeSingle();

  if (error) {
    throw new ApiError(503, "Antrean tiket belum tersedia", "QUEUE_UNAVAILABLE");
  }
  if (!data?.id) {
    throw new ApiError(409, "Giliran antrean belum tiba atau sudah berakhir", "QUEUE_NOT_ADMITTED");
  }
  return data.id as string;
}

export async function finishTicketQueueAdmission(
  entryId: string,
  reservationId: string | null,
): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("ticket_queue_entries")
    .update({
      status: reservationId ? "used" : "admitted",
      reservation_id: reservationId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", entryId)
    .eq("status", "processing");
  if (error) {
    // A successful reservation must not be rolled back because queue bookkeeping failed.
    console.error("ticket_queue_finalize_failed", { entryId, reservationCreated: Boolean(reservationId) });
  }
}
