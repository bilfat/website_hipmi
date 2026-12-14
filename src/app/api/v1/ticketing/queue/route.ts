import { z } from "zod";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  createTicketQueueSession,
  readTicketQueueSession,
  ticketQueueCookieName,
  ticketQueueCookieOptions,
  ticketQueueSessionHash,
} from "@/lib/server/ticket-queue";

export const dynamic = "force-dynamic";

const eventIdSchema = z.string().uuid();
const joinSchema = z.object({ event_id: eventIdSchema }).strict();

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "ticket-queue-join", 1200, 60);
    const { event_id: eventId } = joinSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const { data: event, error: eventError } = await admin
      .from("events")
      .select("id, cabinet_id, visibility, status")
      .eq("id", eventId)
      .maybeSingle();
    if (eventError || !event || !["published", "ongoing"].includes(event.status)) {
      throw new ApiError(404, "Event tidak tersedia", "EVENT_NOT_AVAILABLE");
    }
    if (event.visibility === "internal") {
      const auth = await requireAuth(request);
      const { data: assignment } = await admin
        .from("cabinet_assignments")
        .select("id")
        .eq("user_id", auth.userId)
        .eq("cabinet_id", event.cabinet_id)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (!assignment) {
        throw new ApiError(403, "Event internal hanya untuk pengurus kabinet aktif", "INTERNAL_EVENT_FORBIDDEN");
      }
    }

    let session = readTicketQueueSession(request, eventId) ?? createTicketQueueSession();
    type QueueJoinEntry = {
      status: string;
      queue_number: number;
      reservation_id: string | null;
      lease_until: string | null;
    };
    async function join(candidate: string): Promise<QueueJoinEntry> {
      const { data, error } = await admin.rpc("join_ticket_queue", {
        p_event_id: eventId,
        p_session_hash: ticketQueueSessionHash(candidate),
      });
      if (error?.code === "P0002") {
        throw new ApiError(404, "Event tidak tersedia", "EVENT_NOT_AVAILABLE");
      }
      if (error?.code === "55000") {
        throw new ApiError(409, "Antrean tiket sedang ditutup", "QUEUE_CLOSED");
      }
      if (error || !data) {
        throw new ApiError(503, "Gagal masuk antrean tiket", "QUEUE_UNAVAILABLE");
      }
      return data as QueueJoinEntry;
    }

    let entry = await join(session);
    if (entry.status === "expired" ||
        (["admitted", "processing"].includes(entry.status) &&
          entry.lease_until && new Date(entry.lease_until).getTime() <= Date.now())) {
      session = createTicketQueueSession();
      entry = await join(session);
    }
    if (!entry) {
      throw new ApiError(503, "Gagal masuk antrean tiket", "QUEUE_UNAVAILABLE");
    }

    const response = apiOk({
      status: entry.status,
      reservation_id: entry.reservation_id,
      queue_number: entry.queue_number,
      poll_after_ms: 10_000,
    });
    response.headers.set("Cache-Control", "private, no-store");
    response.cookies.set({
      name: ticketQueueCookieName(eventId),
      value: session,
      ...ticketQueueCookieOptions(request),
    });
    return response;
  } catch (error) {
    return apiError(error);
  }
}

export async function GET(request: Request) {
  try {
    const eventId = eventIdSchema.parse(new URL(request.url).searchParams.get("event_id"));
    const session = readTicketQueueSession(request, eventId);
    if (!session) {
      throw new ApiError(404, "Antrean tidak ditemukan", "QUEUE_NOT_FOUND");
    }
    const admin = createSupabaseAdminClient();
    const { data: entry, error } = await admin
      .from("ticket_queue_entries")
      .select("status, queue_number, lease_until, reservation_id, ticket_queue_controls(enabled, availability, last_advanced_at)")
      .eq("event_id", eventId)
      .eq("session_hash", ticketQueueSessionHash(session))
      .maybeSingle();
    if (error || !entry) {
      throw new ApiError(404, "Antrean tidak ditemukan", "QUEUE_NOT_FOUND");
    }
    const joinedControl = entry.ticket_queue_controls as unknown as Array<{
      enabled: boolean;
      availability: string;
      last_advanced_at: string;
    }> | { enabled: boolean; availability: string; last_advanced_at: string } | null;
    const control = Array.isArray(joinedControl) ? joinedControl[0] : joinedControl;
    let status = ["admitted", "processing"].includes(entry.status) && entry.lease_until &&
      new Date(entry.lease_until).getTime() <= Date.now()
      ? "expired"
      : entry.status;
    if (status === "waiting") {
      if (!control?.enabled ||
          Date.now() - new Date(control.last_advanced_at).getTime() > 45_000) {
        throw new ApiError(503, "Antrean tiket sedang dipulihkan. Coba lagi sebentar.", "QUEUE_STALLED");
      }
      if (control.availability === "closed" || control.availability === "sold_out") {
        status = control.availability;
      }
    }
    const response = apiOk({
      status,
      queue_number: entry.queue_number,
      reservation_id: entry.reservation_id,
      lease_until: entry.lease_until,
      poll_after_ms: 10_000,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
