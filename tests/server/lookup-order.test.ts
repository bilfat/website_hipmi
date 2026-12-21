import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockAdminFrom,
  mockDirectOrderRow,
  mockParticipantRows,
  mockTicketLookupRow,
} = vi.hoisted(() => {
  const mockDirectOrderRow = { value: null as Record<string, unknown> | null };
  const mockTicketLookupRow = { value: null as Record<string, unknown> | null };
  const mockParticipantRows = { value: [] as Array<Record<string, unknown>> };

  const mockAdminFrom = vi.fn((table: string) => {
    let mode: "eq" | "or" = "eq";
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => {
        mode = "eq";
        return builder;
      }),
      or: vi.fn(() => {
        mode = "or";
        return builder;
      }),
      order: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => {
        if (table === "issued_tickets") {
          return { data: mockTicketLookupRow.value, error: null };
        }
        if (table === "ticket_reservations" && mode === "eq") {
          return { data: mockDirectOrderRow.value, error: null };
        }
        return { data: null, error: null };
      }),
      then: (resolve: (val: { data: unknown; error: null }) => unknown) => {
        if (table === "ticket_reservations" && mode === "or") {
          return Promise.resolve({
            data: mockParticipantRows.value,
            error: null,
          }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return builder;
  });

  return {
    mockAdminFrom,
    mockDirectOrderRow,
    mockParticipantRows,
    mockTicketLookupRow,
  };
});

vi.mock("@/lib/server/rate-limit", () => ({
  enforcePublicRateLimit: vi.fn(async () => undefined),
}));

vi.mock("@/lib/server/r2", () => ({
  resolvePublicAssetUrl: vi.fn((key: string | null | undefined) =>
    key ? `/api/v1/storage/public?key=${encodeURIComponent(key)}` : null,
  ),
}));

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}));

import { POST } from "@/app/api/v1/ticketing/lookup-order/route";

describe("POST /api/v1/ticketing/lookup-order (order code, ticket token, and case-insensitive event name)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDirectOrderRow.value = null;
    mockTicketLookupRow.value = null;
    mockParticipantRows.value = [];
  });

  it("finds tickets by exact event name ignoring uppercase/lowercase (test, TEST, Test)", async () => {
    mockParticipantRows.value = [
      {
        id: "res-1",
        order_code: "ORD-29059362",
        event_id: "evt-1",
        participant_name: "tes",
        participant_nim: "707012400044",
        participant_email: "nabil@example.com",
        payment_status: "paid",
        registration_status: "issued",
        created_at: "2026-12-21T01:40:00.000Z",
        events: {
          id: "evt-1",
          title: "test",
          schedule_start: "2026-12-21T02:00:00.000Z",
          location: "Telkom",
          poster_key: "events/p.jpg",
        },
        issued_tickets: {
          id: "t-1",
          ticket_token: "EVT-E77A94-0FA3A2693F9F",
          is_checked_in: true,
        },
      },
      {
        id: "res-other-event",
        order_code: "ORD-OTHER1",
        event_id: "evt-2",
        participant_name: "tes",
        participant_nim: "707012400044",
        participant_email: "nabil@example.com",
        payment_status: "paid",
        registration_status: "issued",
        created_at: "2026-12-20T01:00:00.000Z",
        events: {
          id: "evt-2",
          title: "Workshop Bisnis",
          schedule_start: "2026-12-25T02:00:00.000Z",
          location: "Aula",
        },
      },
    ];

    for (const variant of ["test", "TEST", "Test"]) {
      const req = new Request("http://localhost:3000/api/v1/ticketing/lookup-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_code: variant,
          verifier: "707012400044",
        }),
      });
      const res = await POST(req);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.data.reservations).toHaveLength(1);
      expect(body.data.reservation.order_code).toBe("ORD-29059362");
      expect(body.data.reservation.events.title).toBe("test");
      expect(body.data.reservation.events.poster_url).toBe(
        "/api/v1/storage/public?key=events%2Fp.jpg",
      );
      expect(body.data.reservation.issued_tickets).toEqual([
        {
          id: "t-1",
          ticket_token: "EVT-E77A94-0FA3A2693F9F",
          is_checked_in: true,
        },
      ]);
    }
  });

  it("blocks wildcard verifier injection such as % even when event rows exist", async () => {
    mockParticipantRows.value = [
      {
        id: "res-1",
        order_code: "ORD-29059362",
        participant_nim: "707012400044",
        participant_email: "nabil@example.com",
        events: { id: "evt-1", title: "test" },
      },
    ];

    const req = new Request("http://localhost:3000/api/v1/ticketing/lookup-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_code: "test",
        verifier: "%%%",
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(404);
  });

  it("still enforces 403 VERIFIER_MISMATCH on direct order_code lookup", async () => {
    mockDirectOrderRow.value = {
      id: "res-1",
      order_code: "ORD-29059362",
      participant_nim: "707012400044",
      participant_email: "nabil@example.com",
      events: { id: "evt-1", title: "test" },
    };

    const req = new Request("http://localhost:3000/api/v1/ticketing/lookup-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_code: "ORD-29059362",
        verifier: "999999999999",
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("VERIFIER_MISMATCH");
  });
});
