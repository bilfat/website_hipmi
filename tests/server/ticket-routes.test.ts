import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockSupabaseFrom, mockCreateSupabaseAdminClient, mockRateLimit } = vi.hoisted(() => {
  const mockSupabaseFrom = vi.fn();
  const mockCreateSupabaseAdminClient = vi.fn(() => ({
    from: mockSupabaseFrom,
  }));
  const mockRateLimit = vi.fn(async () => undefined);
  return { mockSupabaseFrom, mockCreateSupabaseAdminClient, mockRateLimit };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: mockCreateSupabaseAdminClient,
}));
vi.mock("@/lib/server/rate-limit", () => ({
  enforcePublicRateLimit: mockRateLimit,
}));

import { GET as getTicketBarcode } from "@/app/api/v1/ticketing/tickets/[token]/barcode/route";
import { GET as getTicketPdf } from "@/app/api/v1/ticketing/tickets/[token]/pdf/route";
import { GET as getTicketQr } from "@/app/api/v1/ticketing/tickets/[token]/qr/route";

const PNG_MAGIC_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function mockTicketLookup(result: {
  data: unknown;
  error: { message: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  mockSupabaseFrom.mockReturnValue({ select });
  return { select, eq, maybeSingle };
}

describe("Ticketing asset route handlers (/api/v1/ticketing/tickets/[token]/*)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("GET /api/v1/ticketing/tickets/[token]/pdf", () => {
    it("returns 400 when token format is invalid without querying Supabase", async () => {
      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/bad%20token!/pdf",
      );
      const res = await getTicketPdf(req, {
        params: Promise.resolve({ token: "bad token!" }),
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toMatchObject({
        ok: false,
        error: { code: "INVALID_TICKET_TOKEN" },
      });
      expect(mockCreateSupabaseAdminClient).not.toHaveBeenCalled();
    });

    it("returns 404 JSON when ticket token is not found", async () => {
      mockTicketLookup({ data: null, error: null });

      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/pdf",
      );
      const res = await getTicketPdf(req, {
        params: Promise.resolve({ token: "EVT-A1B2C3-001122334455" }),
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body).toMatchObject({
        ok: false,
        error: { code: "TICKET_NOT_FOUND" },
      });
    });

    it("returns 500 without leaking DB error details when lookup fails", async () => {
      mockTicketLookup({
        data: null,
        error: { message: "secret internal pg failure" },
      });

      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/pdf",
      );
      const res = await getTicketPdf(req, {
        params: Promise.resolve({ token: "EVT-A1B2C3-001122334455" }),
      });

      expect(res.status).toBe(500);
      const raw = await res.text();
      expect(raw).not.toContain("secret internal pg failure");
    });

    it("returns downloadable branded PDF with private no-store cache headers", async () => {
      const { eq } = mockTicketLookup({
        data: {
          id: "ticket-uuid-1",
          ticket_token: "EVT-A1B2C3-001122334455",
          participant_name: "Raka Pratama",
          participant_nim: "1301220001",
          participant_email: "raka@telkomuniversity.ac.id",
          events: {
            id: "a1b2c3d4-0000-4000-8000-000000000001",
            title: "HIPMI Founders Night",
            organizer_unit: "Kompartemen Event",
            schedule_start: "2026-12-19T02:00:00.000Z",
            schedule_end: "2026-12-19T08:00:00.000Z",
            location: "Auditorium Telkom University",
            cabinets: {
              id: "20000000-0000-4000-8000-000000000001",
              name: "ARTHAKARSA 2026/2027",
            },
          },
          event_ticket_types: {
            id: "tt-1",
            name: "Early Bird",
          },
        },
        error: null,
      });

      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/pdf",
      );
      const res = await getTicketPdf(req, {
        params: Promise.resolve({ token: "EVT-A1B2C3-001122334455" }),
      });

      expect(eq).toHaveBeenCalledWith(
        "ticket_token",
        "EVT-A1B2C3-001122334455",
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/pdf");
      expect(res.headers.get("content-disposition")).toBe(
        'attachment; filename="E-Ticket-EVT-A1B2C3-001122334455.pdf"',
      );
      expect(res.headers.get("cache-control")).toBe("private, no-store");

      const bytes = new Uint8Array(await res.arrayBuffer());
      expect(Buffer.from(bytes.subarray(0, 5)).toString("ascii")).toBe("%PDF-");
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
    });
  });

  describe("GET /api/v1/ticketing/tickets/[token]/qr", () => {
    it("returns 404 when ticket does not exist", async () => {
      mockTicketLookup({ data: null, error: null });

      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/qr",
      );
      const res = await getTicketQr(req, {
        params: Promise.resolve({ token: "EVT-A1B2C3-001122334455" }),
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error.code).toBe("TICKET_NOT_FOUND");
    });

    it("returns PNG QR image with public cache headers when ticket exists", async () => {
      mockTicketLookup({
        data: { id: "t-1", ticket_token: "EVT-A1B2C3-001122334455" },
        error: null,
      });

      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/qr",
      );
      const res = await getTicketQr(req, {
        params: Promise.resolve({ token: "EVT-A1B2C3-001122334455" }),
      });

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      expect(res.headers.get("cache-control")).toBe("private, no-store");

      const bytes = Buffer.from(await res.arrayBuffer());
      expect(Array.from(bytes.subarray(0, 8))).toEqual(PNG_MAGIC_BYTES);
    });
  });

  describe("GET /api/v1/ticketing/tickets/[token]/barcode", () => {
    it("returns 400 for overly long token (> 64 chars)", async () => {
      const longToken = "EVT-" + "A".repeat(65);
      const req = new NextRequest(
        `http://localhost:3000/api/v1/ticketing/tickets/${longToken}/barcode`,
      );
      const res = await getTicketBarcode(req, {
        params: Promise.resolve({ token: longToken }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 404 when ticket does not exist", async () => {
      mockTicketLookup({ data: null, error: null });

      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/barcode",
      );
      const res = await getTicketBarcode(req, {
        params: Promise.resolve({ token: "EVT-A1B2C3-001122334455" }),
      });

      expect(res.status).toBe(404);
    });

    it("returns PNG Code128 barcode image with public cache headers when ticket exists", async () => {
      mockTicketLookup({
        data: { id: "t-1", ticket_token: "EVT-A1B2C3-001122334455" },
        error: null,
      });

      const req = new NextRequest(
        "http://localhost:3000/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/barcode",
      );
      const res = await getTicketBarcode(req, {
        params: Promise.resolve({ token: "EVT-A1B2C3-001122334455" }),
      });

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      expect(res.headers.get("cache-control")).toBe("private, no-store");

      const bytes = Buffer.from(await res.arrayBuffer());
      expect(Array.from(bytes.subarray(0, 8))).toEqual(PNG_MAGIC_BYTES);
    });
  });
});
