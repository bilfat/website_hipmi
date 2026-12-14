import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, rpc, getUser, claim, finish, rate } = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  const from = vi.fn(() => query);
  return {
    from,
    rpc: vi.fn(),
    getUser: vi.fn(),
    claim: vi.fn(),
    finish: vi.fn(async () => undefined),
    rate: vi.fn(async () => undefined),
  };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: () => ({ from, rpc }),
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));
vi.mock("@/lib/server/rate-limit", () => ({ enforcePublicRateLimit: rate }));
vi.mock("@/lib/server/ticket-queue", () => ({
  claimTicketQueueAdmission: claim,
  finishTicketQueueAdmission: finish,
}));
vi.mock("@/lib/server/guest-reservation-access", () => ({
  issueReservationAccess: () => "test-access",
  reservationAccessCookieName: (id: string) => `hipmi_reservation_${id}`,
  RESERVATION_ACCESS_COOKIE_MAX_AGE: 3600,
}));
vi.mock("@/lib/server/ticket-email-schedule", () => ({
  scheduleIssuedTicketEmail: vi.fn(async () => ({ status: "pending", error: null })),
}));

import { POST } from "@/app/api/v1/ticketing/reservations/route";
import { ApiError } from "@/lib/server/http";
import { scheduleIssuedTicketEmail } from "@/lib/server/ticket-email-schedule";

const eventId = "a1b2c3d4-0000-4000-8000-000000000001";
const ticketTypeId = "a1b2c3d4-0000-4000-8000-000000000002";
const reservationId = "a1b2c3d4-0000-4000-8000-000000000003";

function request() {
  return new Request("https://example.test/api/v1/ticketing/reservations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      event_id: eventId,
      ticket_type_id: ticketTypeId,
      participant_name: "Raka Pratama",
      participant_nim: "1301220001",
      participant_email: "raka@example.test",
      participant_phone: "081234567890",
      participant_faculty: "Fakultas Ekonomi",
      participant_study_program: "Manajemen",
    }),
  });
}

describe("ticket reservation queue gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: null } });
    const query = from();
    query.maybeSingle.mockResolvedValue({
      data: { id: eventId, visibility: "public", cabinet_id: eventId },
      error: null,
    });
    from.mockClear();
  });

  it("rejects direct reservation requests before the quota RPC", async () => {
    claim.mockRejectedValue(new ApiError(409, "Masuk antrean", "QUEUE_REQUIRED"));
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "QUEUE_REQUIRED" } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reserves only after admission and records the used queue slot", async () => {
    claim.mockResolvedValue("queue-entry-1");
    rpc.mockResolvedValue({
      data: { reservation_id: reservationId, status: "reserved", ticket_token: null, ticket_id: null },
      error: null,
    });
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(claim).toHaveBeenCalledWith(expect.any(Request), eventId);
    expect(rpc).toHaveBeenCalledWith("reserve_event_ticket", expect.objectContaining({ p_event_id: eventId }));
    expect(finish).toHaveBeenCalledWith("queue-entry-1", reservationId);
  });

  it("releases admission after a known quota conflict", async () => {
    claim.mockResolvedValue("queue-entry-1");
    rpc.mockResolvedValue({ data: null, error: { message: "quota sold out" } });
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(finish).toHaveBeenCalledWith("queue-entry-1", null);
  });

  it("returns a committed free reservation even when email scheduling fails", async () => {
    claim.mockResolvedValue("queue-entry-1");
    rpc.mockResolvedValue({
      data: {
        reservation_id: reservationId,
        status: "confirmed",
        ticket_token: "token-1",
        ticket_id: ticketTypeId,
      },
      error: null,
    });
    vi.mocked(scheduleIssuedTicketEmail).mockRejectedValueOnce(new Error("mail queue down"));
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(finish).toHaveBeenCalledWith("queue-entry-1", reservationId);
  });
});
