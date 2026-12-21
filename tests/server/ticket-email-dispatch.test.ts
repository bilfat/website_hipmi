import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockLoadIssuedTicketPdfRecord,
  mockLoadActiveCabinetEmailBranding,
  mockSendIssuedTicketEmail,
  mockGenerateTicketPdfBytes,
} = vi.hoisted(() => ({
  mockLoadIssuedTicketPdfRecord: vi.fn(),
  mockLoadActiveCabinetEmailBranding: vi.fn(),
  mockSendIssuedTicketEmail: vi.fn(),
  mockGenerateTicketPdfBytes: vi.fn(),
}));

vi.mock("@/lib/server/ticket-assets", () => ({
  loadIssuedTicketPdfRecord: mockLoadIssuedTicketPdfRecord,
}));

vi.mock("@/lib/server/auth-email", () => ({
  loadActiveCabinetEmailBranding: mockLoadActiveCabinetEmailBranding,
}));

vi.mock("@/lib/server/brevo", () => ({
  sendIssuedTicketEmail: mockSendIssuedTicketEmail,
}));

vi.mock("@/lib/server/ticket-pdf", () => ({
  formatEventScheduleWib: () => ({
    dayLabel: "Minggu",
    dateLabel: "21 Desember 2026",
    timeLabel: "09:00 – 12:00 WIB",
    combinedLabel: "Minggu, 21 Desember 2026 • 09:00 – 12:00 WIB",
  }),
  generateTicketPdfBytes: mockGenerateTicketPdfBytes,
}));

import { dispatchIssuedTicketEmail } from "@/lib/server/ticket-email-dispatch";

describe("dispatchIssuedTicketEmail URL & asset resolution", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.env.APP_URL = "https://hipmicentral.vercel.app";
    mockGenerateTicketPdfBytes.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
    mockSendIssuedTicketEmail.mockResolvedValue({ messageId: "<ok@brevo>" });
    mockLoadActiveCabinetEmailBranding.mockResolvedValue({
      cabinetName: "ARTHAKARSA 2026/2027",
      hipmiLogoUrl: "https://hipmicentral.vercel.app/assets/assets_logo/logo_hipmi.png",
      cabinetLogoUrl: "https://hipmicentral.vercel.app/assets/assets_logo/logo_ARTHAKARSA.PNG",
    });
    mockLoadIssuedTicketPdfRecord.mockResolvedValue({
      ticketToken: "EVT-E77A94-0FA3A2693F9F",
      participantName: "tes",
      participantNim: "707012400044",
      participantEmail: "peserta@example.com",
      eventTitle: "test",
      scheduleStart: "2026-12-21T02:00:00.000Z",
      scheduleEnd: "2026-12-21T05:00:00.000Z",
      location: "Telkom, Bandung",
      cabinetName: "ARTHAKARSA 2026/2027",
      cabinetLogoUrl: "/assets/assets_logo/logo_ARTHAKARSA.PNG",
      projectName: null,
      projectLogoUrl: "http://localhost:3000/api/v1/storage/public?key=projects/p1.png",
      posterUrl: "/api/v1/storage/public?key=events%2Fposter.jpeg",
      whatsappGroupUrl: "https://chat.whatsapp.com/CbJyFtDGXEfId0Clzq5Fda?mode=gi_t",
      ticketTypeName: "Reguler",
      orderCode: "ORD-29059362",
      faculty: "Fakultas Rekayasa Industri",
      studyProgram: "d4 SIKC",
    });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("resolves logos, poster, QR, barcode, PDF, and ticket URLs to APP_URL even from a localhost request", async () => {
    const req = new Request("http://localhost:3000/api/v1/ticketing/reservations", {
      headers: { host: "localhost:3000" },
    });

    const result = await dispatchIssuedTicketEmail("EVT-E77A94-0FA3A2693F9F", req);

    expect(result).toEqual({ status: "sent", error: null });
    expect(mockSendIssuedTicketEmail).toHaveBeenCalledTimes(1);

    const payload = mockSendIssuedTicketEmail.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.hipmiLogoUrl).toBe("https://hipmicentral.vercel.app/assets/assets_logo/logo_hipmi.png");
    expect(payload.cabinetLogoUrl).toBe("https://hipmicentral.vercel.app/assets/assets_logo/logo_ARTHAKARSA.PNG");
    expect(payload.projectLogoUrl).toBe("https://hipmicentral.vercel.app/api/v1/storage/public?key=projects/p1.png");
    expect(payload.posterUrl).toBe("https://hipmicentral.vercel.app/api/v1/storage/public?key=events%2Fposter.jpeg");
    expect(payload.qrImageUrl).toBe("https://hipmicentral.vercel.app/api/v1/ticketing/tickets/EVT-E77A94-0FA3A2693F9F/qr");
    expect(payload.barcodeImageUrl).toBe("https://hipmicentral.vercel.app/api/v1/ticketing/tickets/EVT-E77A94-0FA3A2693F9F/barcode");
    expect(payload.pdfDownloadUrl).toBe("https://hipmicentral.vercel.app/api/v1/ticketing/tickets/EVT-E77A94-0FA3A2693F9F/pdf");
    expect(payload.ticketUrl).toBe("https://hipmicentral.vercel.app/tiket/EVT-E77A94-0FA3A2693F9F");
    expect(payload.whatsappGroupUrl).toBe("https://chat.whatsapp.com/CbJyFtDGXEfId0Clzq5Fda?mode=gi_t");
    expect(JSON.stringify(payload)).not.toContain("localhost:3000");
  });
});
