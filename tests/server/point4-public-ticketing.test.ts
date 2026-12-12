import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockSendTicketOtpEmail,
  mockAdminFrom,
  mockOtpRows,
  mockReservations,
  mockTickets,
  mockUpdatedOtpPayloads,
  mockInsertedOtps,
} = vi.hoisted(() => {
  const mockOtpRows = { value: [] as Array<Record<string, unknown>> };
  const mockReservations = { value: [] as Array<Record<string, unknown>> };
  const mockTickets = { value: [] as Array<Record<string, unknown>> };
  const mockUpdatedOtpPayloads: Array<Record<string, unknown>> = [];
  const mockInsertedOtps: Array<Record<string, unknown>> = [];
  const mockSendTicketOtpEmail = vi.fn(
    (_input: { toEmail: string; nim: string; otpCode: string; expiresMinutes: number }) =>
      Promise.resolve({ messageId: "msg-otp-1" }),
  );

  const mockAdminFrom = vi.fn((table: string) => {
    let op: "select" | "insert" | "update" = "select";
    let payload: Record<string, unknown> = {};
    const builder = {
      select: vi.fn(() => builder),
      insert: vi.fn((p: Record<string, unknown>) => {
        op = "insert";
        payload = p;
        if (table === "public_ticket_otps") mockInsertedOtps.push(p);
        return builder;
      }),
      update: vi.fn((p: Record<string, unknown>) => {
        op = "update";
        payload = p;
        if (table === "public_ticket_otps") mockUpdatedOtpPayloads.push(p);
        return builder;
      }),
      ilike: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      is: vi.fn(() => builder),
      order: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => {
        if (table === "public_ticket_otps") {
          return { data: mockOtpRows.value[0] ?? null, error: null };
        }
        return { data: null, error: null };
      }),
      then: (resolve: (val: { data: unknown; error: null }) => unknown) => {
        if (op === "insert" || op === "update") {
          return Promise.resolve({ data: payload, error: null }).then(resolve);
        }
        if (table === "ticket_reservations") {
          return Promise.resolve({ data: mockReservations.value, error: null }).then(resolve);
        }
        if (table === "issued_tickets") {
          return Promise.resolve({ data: mockTickets.value, error: null }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return builder;
  });

  return {
    mockSendTicketOtpEmail,
    mockAdminFrom,
    mockOtpRows,
    mockReservations,
    mockTickets,
    mockUpdatedOtpPayloads,
    mockInsertedOtps,
  };
});

vi.mock("@/lib/server/env", () => ({
  getSupabaseServiceEnv: () => ({
    url: "https://example.supabase.co",
    anonKey: "anon",
    serviceRoleKey: "test-service-role-secret-key-for-hmac-32bytes",
  }),
  getAppUrl: () => "http://localhost:3000",
}));

vi.mock("@/lib/server/rate-limit", () => ({
  enforcePublicRateLimit: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/server/brevo", () => ({
  sendTicketOtpEmail: mockSendTicketOtpEmail,
}));

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  })),
}));

import {
  issueTicketClaimToken,
  TICKET_CLAIM_COOKIE_NAME,
  verifyTicketClaimToken,
} from "@/lib/server/ticket-claim-access";
import { POST as requestOtpHandler } from "@/app/api/v1/ticketing/otp/request/route";
import { POST as verifyOtpHandler } from "@/app/api/v1/ticketing/otp/verify/route";
import { GET as myTicketsHandler } from "@/app/api/v1/ticketing/my-tickets/route";

describe("Point 4 — Public Ticketing OTP & Claim Access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOtpRows.value = [];
    mockReservations.value = [];
    mockTickets.value = [];
    mockUpdatedOtpPayloads.length = 0;
    mockInsertedOtps.length = 0;
  });

  it("issues and verifies HMAC ticket claim tokens only for the matching NIM", () => {
    const now = 1_750_000_000;
    const token = issueTicketClaimToken("1301219999", now);
    expect(verifyTicketClaimToken(token, "1301219999", now + 60)).toBe(true);
    expect(verifyTicketClaimToken(token, "1301210000", now + 60)).toBe(false);
    expect(verifyTicketClaimToken(token, "1301219999", now + 3600)).toBe(false);
    expect(verifyTicketClaimToken(token + "x", "1301219999", now + 60)).toBe(false);
  });

  it("POST /api/v1/ticketing/otp/request returns 200 anti-enumeration when NIM has no tickets", async () => {
    const req = new NextRequest("http://localhost:3000/api/v1/ticketing/otp/request", {
      method: "POST",
      body: JSON.stringify({ nim: "9999999999" }),
    });
    const res = await requestOtpHandler(req);
    expect(res.status).toBe(200);
    expect(mockSendTicketOtpEmail).not.toHaveBeenCalled();
    expect(mockInsertedOtps).toHaveLength(0);
  });

  it("POST /api/v1/ticketing/otp/request sends random 6-digit OTP via Brevo & stores HMAC hash", async () => {
    mockReservations.value = [{ participant_email: "peserta@telkom.ac.id" }];
    const req = new NextRequest("http://localhost:3000/api/v1/ticketing/otp/request", {
      method: "POST",
      body: JSON.stringify({ nim: "1301219999" }),
    });
    const res = await requestOtpHandler(req);
    expect(res.status).toBe(200);
    expect(mockInsertedOtps).toHaveLength(1);
    expect(mockInsertedOtps[0].otp_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(mockSendTicketOtpEmail).toHaveBeenCalledTimes(1);
    expect(mockSendTicketOtpEmail.mock.calls[0]?.[0]?.otpCode).toMatch(/^\d{6}$/);
  });

  it("POST /api/v1/ticketing/otp/verify rejects wrong OTP, locks after 5 attempts, and sets claim cookie on match", async () => {
    const validOtp = "654321";
    const validHash = createHmac("sha256", "test-service-role-secret-key-for-hmac-32bytes")
      .update("hipmi:ticket-otp:v1:1301219999:654321")
      .digest("hex");

    mockOtpRows.value = [
      {
        id: "otp-1",
        nim: "1301219999",
        otp_hash: validHash,
        expires_at: new Date(Date.now() + 600_000).toISOString(),
        verified_at: null,
        attempt_count: 0,
      },
    ];

    const badReq = new NextRequest("http://localhost:3000/api/v1/ticketing/otp/verify", {
      method: "POST",
      body: JSON.stringify({ nim: "1301219999", otp: "111111" }),
    });
    const badRes = await verifyOtpHandler(badReq);
    expect(badRes.status).toBe(400);
    expect(mockUpdatedOtpPayloads[0]).toEqual({ attempt_count: 1 });

    mockOtpRows.value[0].attempt_count = 5;
    const lockedReq = new NextRequest("http://localhost:3000/api/v1/ticketing/otp/verify", {
      method: "POST",
      body: JSON.stringify({ nim: "1301219999", otp: validOtp }),
    });
    const lockedRes = await verifyOtpHandler(lockedReq);
    expect(lockedRes.status).toBe(429);

    mockOtpRows.value[0].attempt_count = 1;
    const okReq = new NextRequest("http://localhost:3000/api/v1/ticketing/otp/verify", {
      method: "POST",
      body: JSON.stringify({ nim: "1301219999", otp: validOtp }),
    });
    const okRes = await verifyOtpHandler(okReq);
    expect(okRes.status).toBe(200);
    const setCookie = okRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${TICKET_CLAIM_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
  });

  it("GET /api/v1/ticketing/my-tickets enforces claim cookie matching NIM", async () => {
    const unauthReq = new NextRequest(
      "http://localhost:3000/api/v1/ticketing/my-tickets?nim=1301219999",
    );
    const unauthRes = await myTicketsHandler(unauthReq);
    expect(unauthRes.status).toBe(401);

    const token = issueTicketClaimToken("1301219999");
    mockTickets.value = [{ id: "t-1", ticket_token: "EVT-123456-ABCDEF123456" }];
    const okReq = new NextRequest(
      "http://localhost:3000/api/v1/ticketing/my-tickets?nim=1301219999",
      {
        headers: { cookie: `${TICKET_CLAIM_COOKIE_NAME}=${token}` },
      },
    );
    const okRes = await myTicketsHandler(okReq);
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.data.tickets).toHaveLength(1);
  });
});
