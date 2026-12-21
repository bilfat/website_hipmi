import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireAuth,
  mockFetchEventScope,
  mockAssertCanScanEvent,
  mockResolveActorName,
  mockRecordAuditLog,
  mockFrom,
} = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockFetchEventScope: vi.fn(),
  mockAssertCanScanEvent: vi.fn(),
  mockResolveActorName: vi.fn(),
  mockRecordAuditLog: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("@/lib/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/http")>();
  return {
    ...actual,
    requireAuth: mockRequireAuth,
  };
});

vi.mock("@/lib/server/event-access", () => ({
  fetchEventScope: mockFetchEventScope,
  assertCanScanEvent: mockAssertCanScanEvent,
}));

vi.mock("@/lib/server/workspace-domain", () => ({
  resolveActorName: mockResolveActorName,
}));

vi.mock("@/lib/server/logging", () => ({
  recordAuditLog: mockRecordAuditLog,
}));

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockFrom,
  })),
}));

import { POST } from "@/app/api/v1/events/[id]/check-in/route";
import {
  formatCheckInDateTimeWib,
  formatCheckInTimeWib,
} from "@/lib/ticket-checkin-time";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_EVENT_ID = "22222222-2222-4222-8222-222222222222";

describe("POST /api/v1/events/[id]/check-in", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuth.mockResolvedValue({
      userId: "user-1",
      perms: { canScanAttendance: true },
    });
    mockFetchEventScope.mockResolvedValue({ id: EVENT_ID });
    mockAssertCanScanEvent.mockReturnValue(undefined);
    mockResolveActorName.mockResolvedValue("Operator");
    mockRecordAuditLog.mockResolvedValue(undefined);
  });

  it("rejects cross-event ticket token with 409 WRONG_EVENT_TICKET", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: "t-1",
        event_id: OTHER_EVENT_ID,
        ticket_token: "EVT-OTHER1-ABC123",
        participant_name: "Budi",
        participant_nim: "1301220001",
        is_checked_in: false,
        checked_in_at: null,
      },
      error: null,
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({ maybeSingle }),
      }),
    });

    const req = new Request(`http://localhost/api/v1/events/${EVENT_ID}/check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_token: "EVT-OTHER1-ABC123", method: "qr_scan" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: EVENT_ID }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("WRONG_EVENT_TICKET");
  });

  it("normalizes manual_token to canonical manual check_in_method", async () => {
    let capturedUpdatePayload: Record<string, unknown> | null = null;
    const maybeSingleSelect = vi.fn().mockResolvedValue({
      data: {
        id: "t-2",
        event_id: EVENT_ID,
        ticket_token: "EVT-111111-XYZ789",
        participant_name: "Siti",
        participant_nim: "1301220002",
        is_checked_in: false,
        checked_in_at: null,
      },
      error: null,
    });
    const maybeSingleUpdate = vi.fn().mockResolvedValue({
      data: {
        id: "t-2",
        event_id: EVENT_ID,
        ticket_token: "EVT-111111-XYZ789",
        participant_name: "Siti",
        participant_nim: "1301220002",
        is_checked_in: true,
        check_in_method: "manual",
      },
      error: null,
    });

    mockFrom
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ maybeSingle: maybeSingleSelect }),
        }),
      })
      .mockReturnValueOnce({
        update: vi.fn((payload: Record<string, unknown>) => {
          capturedUpdatePayload = payload;
          return {
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({ maybeSingle: maybeSingleUpdate }),
              }),
            }),
          };
        }),
      });

    const req = new Request(`http://localhost/api/v1/events/${EVENT_ID}/check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_token: "EVT-111111-XYZ789", method: "manual_token" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: EVENT_ID }) });
    expect(res.status).toBe(200);
    expect(capturedUpdatePayload).toMatchObject({
      is_checked_in: true,
      check_in_method: "manual",
      checked_in_at: expect.any(String),
    });
  });

  it("formats check-in timestamps in WIB and includes readable WIB time on duplicate scan", async () => {
    expect(formatCheckInTimeWib("2026-12-21T01:45:00.000Z")).toBe("08:45 WIB");
    expect(
      formatCheckInTimeWib("2026-12-21T01:45:09.000Z", { withSeconds: true }),
    ).toBe("08:45:09 WIB");
    expect(formatCheckInDateTimeWib("2026-12-21T01:45:00.000Z")).toBe(
      "21 Des 2026, 08:45 WIB",
    );
    expect(formatCheckInDateTimeWib(null)).toBeNull();

    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: "t-3",
        event_id: EVENT_ID,
        ticket_token: "EVT-E77A94-0FA3A2693F9F",
        participant_name: "tes",
        participant_nim: "707012400044",
        is_checked_in: true,
        checked_in_at: "2026-12-21T01:45:00.000Z",
      },
      error: null,
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({ maybeSingle }),
      }),
    });

    const req = new Request(`http://localhost/api/v1/events/${EVENT_ID}/check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_token: "EVT-E77A94-0FA3A2693F9F",
        method: "qr_scan",
      }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: EVENT_ID }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("ALREADY_CHECKED_IN");
    expect(body.error.message).toContain("21 Des 2026, 08:45 WIB");
  });
});
