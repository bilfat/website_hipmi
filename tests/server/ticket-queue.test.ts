import { beforeEach, describe, expect, it, vi } from "vitest";

const { query, from, serviceEnv } = vi.hoisted(() => {
  const query = {
    update: vi.fn(),
    eq: vi.fn(),
    gt: vi.fn(),
    select: vi.fn(),
    maybeSingle: vi.fn(),
  };
  const from = vi.fn(() => query);
  return { query, from, serviceEnv: vi.fn(() => ({ serviceRoleKey: "test-secret" })) };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: () => ({ from }),
}));
vi.mock("@/lib/server/env", () => ({ getSupabaseServiceEnv: serviceEnv }));

import {
  claimTicketQueueAdmission,
  createTicketQueueSession,
  finishTicketQueueAdmission,
  readTicketQueueSession,
  ticketQueueCookieName,
  ticketQueueSessionHash,
} from "@/lib/server/ticket-queue";

const eventId = "a1b2c3d4-0000-4000-8000-000000000001";
const session = "a".repeat(64);
const request = () => new Request("https://example.test/api/v1/ticketing/reservations", {
  headers: { cookie: `${ticketQueueCookieName(eventId)}=${session}` },
});

describe("ticket queue admission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.gt.mockReturnValue(query);
    query.select.mockReturnValue(query);
  });

  it("issues opaque session values and never accepts a missing or malformed cookie", async () => {
    expect(createTicketQueueSession()).toMatch(/^[a-f0-9]{64}$/);
    expect(readTicketQueueSession(new Request("https://example.test"), eventId)).toBeNull();
    expect(readTicketQueueSession(request(), eventId)).toBe(session);
    expect(ticketQueueSessionHash(session)).toMatch(/^[a-f0-9]{64}$/);
    expect(ticketQueueSessionHash(session)).not.toBe(session);
    await expect(claimTicketQueueAdmission(new Request("https://example.test"), eventId))
      .rejects.toMatchObject({ code: "QUEUE_REQUIRED" });
    expect(from).not.toHaveBeenCalled();
  });

  it("claims an admitted unexpired session once using a conditional update", async () => {
    query.maybeSingle.mockResolvedValue({ data: { id: "entry-1" }, error: null });
    await expect(claimTicketQueueAdmission(request(), eventId)).resolves.toBe("entry-1");
    expect(from).toHaveBeenCalledWith("ticket_queue_entries");
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ status: "processing" }));
    expect(query.eq).toHaveBeenCalledWith("status", "admitted");
    expect(query.eq).toHaveBeenCalledWith("session_hash", ticketQueueSessionHash(session));
    expect(query.gt).toHaveBeenCalledWith("lease_until", expect.any(String));
  });

  it("rejects a session that is not admitted", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(claimTicketQueueAdmission(request(), eventId))
      .rejects.toMatchObject({ code: "QUEUE_NOT_ADMITTED" });
  });

  it("marks a completed reservation as used and releases a failed attempt", async () => {
    await finishTicketQueueAdmission("entry-1", "reservation-1");
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      status: "used",
      reservation_id: "reservation-1",
    }));
    await finishTicketQueueAdmission("entry-1", null);
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      status: "admitted",
      reservation_id: null,
    }));
  });
});
