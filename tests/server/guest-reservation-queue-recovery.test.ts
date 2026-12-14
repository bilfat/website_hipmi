import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, query } = vi.hoisted(() => {
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return { from: vi.fn(() => query), query };
});

vi.mock("@/lib/server/env", () => ({
  getSupabaseServiceEnv: () => ({ serviceRoleKey: "test-secret" }),
}));
vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: () => ({ from }),
}));

import {
  assertReservationAccess,
  issueReservationAccess,
  reservationAccessCookieName,
} from "@/lib/server/guest-reservation-access";
import { ticketQueueCookieName } from "@/lib/server/ticket-queue";

const eventId = "a1b2c3d4-0000-4000-8000-000000000001";
const reservationId = "a1b2c3d4-0000-4000-8000-000000000002";
const reservation = { id: reservationId, event_id: eventId, user_id: null };

describe("guest reservation access after a lost response", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
  });

  it("accepts the original signed reservation cookie without a queue lookup", async () => {
    const cookie = `${reservationAccessCookieName(reservationId)}=${issueReservationAccess(reservationId)}`;
    await expect(assertReservationAccess(new Request("https://example.test", {
      headers: { cookie },
    }), reservation)).resolves.toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });

  it("accepts a used queue session bound to the same reservation", async () => {
    query.maybeSingle.mockResolvedValue({ data: { id: "queue-entry-1" }, error: null });
    const cookie = `${ticketQueueCookieName(eventId)}=${"a".repeat(64)}`;
    await expect(assertReservationAccess(new Request("https://example.test", {
      headers: { cookie },
    }), reservation)).resolves.toBeUndefined();
    expect(query.eq).toHaveBeenCalledWith("reservation_id", reservationId);
    expect(query.eq).toHaveBeenCalledWith("status", "used");
  });

  it("denies a queue cookie that is not bound to this reservation", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null });
    const cookie = `${ticketQueueCookieName(eventId)}=${"a".repeat(64)}`;
    await expect(assertReservationAccess(new Request("https://example.test", {
      headers: { cookie },
    }), reservation)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
