import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  formatCabinetHeaderLabel,
  formatEventScheduleWib,
  generateEventBoundTicketToken,
  generateTicketPdfBytes,
  renderTicketBarcodePng,
  renderTicketQrPng,
  sanitizePdfText,
} from "@/lib/server/ticket-pdf";

const PNG_MAGIC_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe("generateEventBoundTicketToken", () => {
  it("generates EVT-<EVENT6>-<RAND12> uppercase hex tokens bound to eventId", () => {
    const token = generateEventBoundTicketToken(
      "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    );

    expect(token).toMatch(/^EVT-A1B2C3-[0-9A-F]{12}$/);
    expect(token).toHaveLength(23);
  });

  it("pads short or non-hex eventIds with zeros to 6 characters", () => {
    const token = generateEventBoundTicketToken("f9-1");

    expect(token).toMatch(/^EVT-F91000-[0-9A-F]{12}$/);
  });

  it("produces unique tokens across repeated invocations for the same event", () => {
    const tokens = new Set(
      Array.from({ length: 50 }, () =>
        generateEventBoundTicketToken("20000000-0000-4000-8000-000000000001"),
      ),
    );

    expect(tokens.size).toBe(50);
  });
});

describe("formatEventScheduleWib", () => {
  it("formats start and end timestamps in Asia/Jakarta (id-ID)", () => {
    const formatted = formatEventScheduleWib(
      "2026-12-19T02:00:00.000Z",
      "2026-12-19T08:00:00.000Z",
    );

    expect(formatted).toEqual({
      dayLabel: "Sabtu",
      dateLabel: "19 Desember 2026",
      timeLabel: "09:00 – 15:00 WIB",
      combinedLabel: "Sabtu, 19 Desember 2026 • 09:00 – 15:00 WIB",
    });
  });

  it("shifts UTC late-evening timestamps to the next WIB calendar day", () => {
    const formatted = formatEventScheduleWib("2026-12-18T17:30:00.000Z");

    expect(formatted).toEqual({
      dayLabel: "Sabtu",
      dateLabel: "19 Desember 2026",
      timeLabel: "00:30 WIB",
      combinedLabel: "Sabtu, 19 Desember 2026 • 00:30 WIB",
    });
  });

  it("omits end time when endIso is null or equal to startIso", () => {
    const withoutEnd = formatEventScheduleWib("2026-12-19T02:00:00.000Z", null);
    const sameEnd = formatEventScheduleWib(
      "2026-12-19T02:00:00.000Z",
      "2026-12-19T02:00:00.000Z",
    );

    expect(withoutEnd.timeLabel).toBe("09:00 WIB");
    expect(sameEnd.timeLabel).toBe("09:00 WIB");
  });

  it("throws on invalid start or end timestamps", () => {
    expect(() => formatEventScheduleWib("not-a-date")).toThrow();
    expect(() =>
      formatEventScheduleWib("2026-12-19T02:00:00.000Z", "invalid-end"),
    ).toThrow();
  });
});

describe("renderTicketQrPng and renderTicketBarcodePng", () => {
  it("renders a real PNG buffer for QR code encoding the ticket token", async () => {
    const png = await renderTicketQrPng("EVT-A1B2C3-001122334455");

    expect(Buffer.isBuffer(png)).toBe(true);
    expect(png.byteLength).toBeGreaterThan(200);
    expect(Array.from(png.subarray(0, 8))).toEqual(PNG_MAGIC_BYTES);
  });

  it("renders a real PNG buffer for Code128 barcode encoding the ticket token", async () => {
    const png = await renderTicketBarcodePng("EVT-A1B2C3-001122334455");

    expect(Buffer.isBuffer(png)).toBe(true);
    expect(png.byteLength).toBeGreaterThan(200);
    expect(Array.from(png.subarray(0, 8))).toEqual(PNG_MAGIC_BYTES);
  });

  it("rejects empty ticket tokens", async () => {
    await expect(renderTicketQrPng("   ")).rejects.toThrow();
    await expect(renderTicketBarcodePng("")).rejects.toThrow();
  });
});

describe("generateTicketPdfBytes", () => {
  it("generates a valid 1-page PDF document with %PDF- signature and embedded images", async () => {
    const pdfBytes = await generateTicketPdfBytes({
      ticketToken: "EVT-A1B2C3-001122334455",
      cabinetName: "ARTHAKARSA 2026/2027",
      eventTitle: "HIPMI PT Telkom Founders Summit 2026",
      ticketTypeName: "Reguler Mahasiswa",
      dayLabel: "Sabtu",
      dateLabel: "19 Desember 2026",
      timeLabel: "09:00 – 15:00 WIB",
      location: "Telkom University Convention Hall, Bandung",
      participantName: "Raka Pratama",
      participantNim: "1301220001",
      participantEmail: "raka.pratama@student.telkomuniversity.ac.id",
    });

    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    expect(pdfBytes.byteLength).toBeGreaterThan(2000);
    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString("ascii")).toBe("%PDF-");

    const parsedDoc = await PDFDocument.load(pdfBytes);
    expect(parsedDoc.getPageCount()).toBe(1);
    const page = parsedDoc.getPage(0);
    expect(page.getWidth()).toBeGreaterThan(400);
    expect(page.getHeight()).toBeGreaterThan(600);
  });

  it("sanitizes non-WinAnsi Unicode characters, emojis, and dashes without crashing", async () => {
    const pdfBytes = await generateTicketPdfBytes({
      ticketToken: "EVT-998877-AABBCCDDEEFF",
      cabinetName: "Kabinet ARTHAKARSA 2026/2027",
      eventTitle: "Founder Meetup 🚀 — “NextGen” 東京 • Telkom",
      ticketTypeName:
        "VIP Sangat Spesial Sekali Untuk Mahasiswa Berprestasi Universitas Telkom Bandung",
      scheduleStart: "2026-12-19T02:00:00.000Z",
      scheduleEnd: "2026-12-19T08:00:00.000Z",
      location: "Gd. Damar\nLt. 2 — Bandung 🏛️",
      participantName: "Siti Aisyah 😊\u200B",
      participantNim: "1101230099",
      participantEmail: "siti@example.com",
    });

    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString("ascii")).toBe("%PDF-");
    const parsedDoc = await PDFDocument.load(pdfBytes);
    expect(parsedDoc.getPageCount()).toBe(1);
  });
});

describe("formatCabinetHeaderLabel and sanitizePdfText", () => {
  it("normalizes cabinet names without double-prefixing Kabinet", () => {
    expect(formatCabinetHeaderLabel(undefined)).toBe("Kabinet ARTHAKARSA");
    expect(formatCabinetHeaderLabel("  ")).toBe("Kabinet ARTHAKARSA");
    expect(formatCabinetHeaderLabel("ARTHAKARSA 2026/2027")).toBe(
      "Kabinet ARTHAKARSA 2026/2027",
    );
    expect(formatCabinetHeaderLabel("Kabinet ARTHAKARSA 2026/2027")).toBe(
      "Kabinet ARTHAKARSA 2026/2027",
    );
    expect(formatCabinetHeaderLabel("kabinet   Nusantara")).toBe(
      "Kabinet Nusantara",
    );
  });

  it("replaces dashes/quotes/newlines and strips non-WinAnsi glyphs", () => {
    expect(sanitizePdfText("09:00 – 15:00 — “WIB”\n🚀 東京")).toBe(
      '09:00 - 15:00 - "WIB"',
    );
    expect(sanitizePdfText("🚀✨")).toBe("-");
  });
});
