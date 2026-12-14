import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireAuth, rpc, from, schedule, assertCanManageEvent } = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(() => ({ insert: vi.fn(async () => ({ error: null })) })),
  schedule: vi.fn(async () => ({ status: "pending", error: null })),
  assertCanManageEvent: vi.fn(),
}));

vi.mock("@/lib/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/http")>()),
  requireAuth,
}));
vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: () => ({ rpc, from }),
}));
vi.mock("@/lib/server/event-access", () => ({
  fetchEventScope: vi.fn(async () => ({ id: "event-1" })),
  assertCanManageEvent,
}));
vi.mock("@/lib/server/ticket-email-schedule", () => ({
  scheduleIssuedTicketEmail: schedule,
}));

import { POST } from "@/app/api/v1/events/[id]/payments/[resId]/verify/route";

const eventId = "a1b2c3d4-0000-4000-8000-000000000001";
const reservationId = "a1b2c3d4-0000-4000-8000-000000000002";
const ticketId = "a1b2c3d4-0000-4000-8000-000000000003";

function request(decision: "approve" | "reject") {
  return new Request("https://example.test/api/v1/events/x/payments/y/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ decision }),
  });
}

function call(decision: "approve" | "reject") {
  return POST(request(decision), { params: Promise.resolve({ id: eventId, resId: reservationId }) });
}

describe("atomic ticket payment verification route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAuth.mockResolvedValue({ userId: "actor-1", perms: { canVerifyTicketPayment: true } });
    rpc.mockResolvedValue({
      data: {
        reservation: { id: reservationId, participant_email: "raka@example.test", payment_status: "paid" },
        ticket: { id: ticketId, ticket_token: "EVT-A1B2C3-001122334455" },
        email_needed: true,
      },
      error: null,
    });
  });

  it("rejects a user without payment verification permission", async () => {
    requireAuth.mockResolvedValue({ userId: "actor-1", perms: { canVerifyTicketPayment: false } });
    const response = await call("approve");
    expect(response.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("makes one atomic RPC call and sends the newly issued ticket", async () => {
    const response = await call("approve");
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("verify_event_ticket_payment", {
      p_event_id: eventId,
      p_reservation_id: reservationId,
      p_actor_id: "actor-1",
      p_decision: "approve",
      p_rejection_reason: null,
    });
    expect(schedule).toHaveBeenCalledWith(expect.objectContaining({
      ticketId,
      ticketToken: "EVT-A1B2C3-001122334455",
      recipientEmail: "raka@example.test",
    }));
    expect(assertCanManageEvent).toHaveBeenCalled();
  });

  it("does not resend email for an idempotent approval", async () => {
    rpc.mockResolvedValueOnce({
      data: {
        reservation: { id: reservationId, participant_email: "raka@example.test" },
        ticket: { id: ticketId, ticket_token: "EVT-A1B2C3-001122334455" },
        email_needed: false,
      },
      error: null,
    });
    const response = await call("approve");
    expect(response.status).toBe(200);
    expect(schedule).not.toHaveBeenCalled();
  });

  it("does not send a ticket when a payment is rejected", async () => {
    rpc.mockResolvedValueOnce({
      data: {
        reservation: { id: reservationId, participant_email: "raka@example.test" },
        ticket: null,
        email_needed: false,
      },
      error: null,
    });
    const response = await call("reject");
    expect(response.status).toBe(200);
    expect(schedule).not.toHaveBeenCalled();
  });
});
