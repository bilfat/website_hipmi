import { beforeEach, describe, expect, it, vi } from "vitest";

const { query, from, rpc, rate, newSession } = vi.hoisted(() => {
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
  return {
    query,
    from: vi.fn(() => query),
    rpc: vi.fn(),
    rate: vi.fn(async () => undefined),
    newSession: vi.fn(() => "new-session"),
  };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: () => ({ from, rpc }),
}));
vi.mock("@/lib/server/rate-limit", () => ({ enforcePublicRateLimit: rate }));
vi.mock("@/lib/server/ticket-queue", () => ({
  createTicketQueueSession: newSession,
  readTicketQueueSession: () => "old-session",
  ticketQueueSessionHash: (value: string) => `hash:${value}`,
  ticketQueueCookieName: () => "queue_cookie",
  ticketQueueCookieOptions: () => ({ httpOnly: true, sameSite: "lax", path: "/" }),
}));

import { GET, POST } from "@/app/api/v1/ticketing/queue/route";

const eventId = "a1b2c3d4-0000-4000-8000-000000000001";
const postRequest = () => new Request("https://example.test/api/v1/ticketing/queue", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ event_id: eventId }),
});

describe("ticket queue route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.maybeSingle.mockResolvedValue({
      data: { id: eventId, cabinet_id: eventId, visibility: "public", status: "published" },
      error: null,
    });
  });

  it("joins through one atomic RPC after reading event visibility", async () => {
    rpc.mockResolvedValue({
      data: { status: "waiting", queue_number: 42, reservation_id: null, lease_until: null },
      error: null,
    });
    const response = await POST(postRequest());
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("join_ticket_queue", {
      p_event_id: eventId,
      p_session_hash: "hash:old-session",
    });
    expect(from).toHaveBeenCalledTimes(1);
    expect(response.headers.get("set-cookie")).toContain("queue_cookie=old-session");
  });

  it("issues a fresh queue session when an old admission has expired", async () => {
    rpc
      .mockResolvedValueOnce({
        data: {
          status: "admitted",
          queue_number: 4,
          reservation_id: null,
          lease_until: new Date(Date.now() - 1_000).toISOString(),
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { status: "waiting", queue_number: 55, reservation_id: null, lease_until: null },
        error: null,
      });
    const response = await POST(postRequest());
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenLastCalledWith("join_ticket_queue", {
      p_event_id: eventId,
      p_session_hash: "hash:new-session",
    });
    expect(response.headers.get("set-cookie")).toContain("queue_cookie=new-session");
  });

  it("fails closed when admission control is disabled", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "55000", message: "disabled" } });
    const response = await POST(postRequest());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "QUEUE_CLOSED" } });
  });

  it("reads the control relation returned as an embedded array", async () => {
    query.maybeSingle.mockResolvedValue({
      data: {
        status: "waiting",
        queue_number: 42,
        lease_until: null,
        reservation_id: null,
        ticket_queue_controls: [{
          enabled: true,
          availability: "open",
          last_advanced_at: new Date().toISOString(),
        }],
      },
      error: null,
    });
    const response = await GET(new Request(
      `https://example.test/api/v1/ticketing/queue?event_id=${eventId}`,
    ));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { status: "waiting", queue_number: 42 } });
  });
});
