import { randomBytes } from "node:crypto";
import bwipjs from "bwip-js/node";
import { PDFDocument, type PDFFont, PageSizes, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

const BRAND_BURGUNDY = rgb(90 / 255, 23 / 255, 34 / 255); // #5A1722
const BRAND_DARK_WINE = rgb(61 / 255, 15 / 255, 22 / 255); // #3D0F16
const BRAND_GOLD = rgb(232 / 255, 181 / 255, 119 / 255); // #E8B577
const SURFACE_WARM = rgb(252 / 255, 248 / 255, 246 / 255); // #FCF8F6
const SURFACE_ROSE = rgb(248 / 255, 239 / 255, 241 / 255); // #F8EFF1
const SURFACE_WHITE = rgb(1, 1, 1);
const TEXT_PRIMARY = rgb(23 / 255, 19 / 255, 19 / 255); // #171313
const TEXT_MUTED = rgb(107 / 255, 98 / 255, 96 / 255); // #6B6260
const BORDER_DEFAULT = rgb(233 / 255, 225 / 255, 220 / 255); // #E9E1DC

const WIB_TIMEZONE = "Asia/Jakarta";

export interface EventScheduleWib {
  dayLabel: string;
  dateLabel: string;
  timeLabel: string;
  combinedLabel: string;
}

export interface TicketPdfInput {
  ticketToken: string;
  cabinetName?: string | null;
  eventTitle: string;
  ticketTypeName?: string | null;
  dayLabel?: string;
  dateLabel?: string;
  timeLabel?: string;
  scheduleStart?: string;
  scheduleEnd?: string | null;
  location: string;
  participantName: string;
  participantNim: string;
  participantEmail: string;
}

/**
 * Generate a collision-resistant, event-bound ticket token matching
 * SQL migration 0004 (`EVT-<EVENT6>-<RAND12>`).
 */
export function generateEventBoundTicketToken(eventId: string): string {
  const eventPrefix = eventId
    .replace(/[^a-fA-F0-9]/g, "")
    .slice(0, 6)
    .toUpperCase()
    .padEnd(6, "0");
  const randomSuffix = randomBytes(6).toString("hex").toUpperCase();
  return `EVT-${eventPrefix}-${randomSuffix}`;
}

/**
 * Normalize a cabinet name into `"Kabinet <name>"` without double-prefixing.
 */
export function formatCabinetHeaderLabel(cabinetName?: string | null): string {
  const trimmed = cabinetName?.trim();
  if (!trimmed) {
    return "Kabinet ARTHAKARSA";
  }
  const withoutPrefix = trimmed.replace(/^kabinet\s+/i, "").trim();
  return withoutPrefix ? `Kabinet ${withoutPrefix}` : "Kabinet ARTHAKARSA";
}

function formatWibClock(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function capitalizeFirst(value: string): string {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Format ISO event start/end timestamps in Indonesian locale (`Asia/Jakarta` / WIB).
 */
export function formatEventScheduleWib(
  startIso: string,
  endIso?: string | null,
): EventScheduleWib {
  const startDate = new Date(startIso);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error("Invalid event start timestamp");
  }

  let endDate: Date | null = null;
  if (endIso !== undefined && endIso !== null && endIso.trim() !== "") {
    const parsedEnd = new Date(endIso);
    if (Number.isNaN(parsedEnd.getTime())) {
      throw new Error("Invalid event end timestamp");
    }
    endDate = parsedEnd;
  }

  const dayRaw = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    weekday: "long",
  }).format(startDate);
  const dayLabel = capitalizeFirst(dayRaw.trim());

  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(startDate);

  const startClock = formatWibClock(startDate);
  const timeLabel =
    endDate && endDate.getTime() > startDate.getTime()
      ? `${startClock} \u2013 ${formatWibClock(endDate)} WIB`
      : `${startClock} WIB`;

  return {
    dayLabel,
    dateLabel,
    timeLabel,
    combinedLabel: `${dayLabel}, ${dateLabel} \u2022 ${timeLabel}`,
  };
}

/**
 * Render a QR code PNG buffer encoding the event ticket token.
 */
export async function renderTicketQrPng(ticketToken: string): Promise<Buffer> {
  const cleanToken = ticketToken.trim();
  if (!cleanToken) {
    throw new Error("Ticket token is required for QR rendering");
  }

  return QRCode.toBuffer(cleanToken, {
    type: "png",
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
  });
}

/**
 * Render a 1D Code128 barcode PNG buffer encoding the event ticket token.
 */
export async function renderTicketBarcodePng(
  ticketToken: string,
): Promise<Buffer> {
  const cleanToken = ticketToken.trim();
  if (!cleanToken) {
    throw new Error("Ticket token is required for barcode rendering");
  }

  return bwipjs.toBuffer({
    bcid: "code128",
    text: cleanToken,
    scale: 3,
    height: 12,
    includetext: true,
    textxalign: "center",
    backgroundcolor: "ffffff",
  });
}

function isWinAnsiFallbackSafe(codePoint: number): boolean {
  if (codePoint >= 0x20 && codePoint <= 0x7e) {
    return true;
  }
  if (codePoint >= 0xa0 && codePoint <= 0xff) {
    return true;
  }
  return false;
}

/**
 * Normalize typographic punctuation and strip characters outside pdf-lib StandardFont
 * WinAnsi encoding so `page.drawText` never throws on Unicode input.
 */
export function sanitizePdfText(value: string, font?: PDFFont): string {
  const normalized = value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/[\u2018\u2019\u201a]/g, "'")
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/[\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/\u2026/g, "...");

  let result = "";
  for (const ch of Array.from(normalized)) {
    const code = ch.codePointAt(0);
    if (code === undefined || code < 0x20 || code === 0x7f) {
      continue;
    }

    if (font) {
      try {
        font.encodeText(ch);
        result += ch;
      } catch {
        // Drop unencodable characters such as emojis or non-Latin glyphs
      }
    } else if (isWinAnsiFallbackSafe(code)) {
      result += ch;
    }
  }

  const collapsed = result.replace(/\s{2,}/g, " ").trim();
  return collapsed || "-";
}

function wrapPdfText(
  rawText: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const safeText = sanitizePdfText(rawText, font);
  const words = safeText.split(" ");
  const lines: string[] = [];
  let currentLine = "";

  const pushWrappedToken = (token: string) => {
    let chunk = "";
    for (const ch of Array.from(token)) {
      const candidate = chunk + ch;
      if (chunk && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = candidate;
      }
    }
    if (chunk) {
      currentLine = chunk;
    }
  };

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      currentLine = candidate;
      continue;
    }

    if (currentLine) {
      lines.push(currentLine);
      currentLine = "";
    }

    if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
      currentLine = word;
    } else {
      pushWrappedToken(word);
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  if (lines.length <= maxLines) {
    return lines;
  }

  const truncated = lines.slice(0, maxLines);
  let lastLine = truncated[maxLines - 1] ?? "";
  while (
    lastLine.length > 1 &&
    font.widthOfTextAtSize(`${lastLine}...`, fontSize) > maxWidth
  ) {
    lastLine = lastLine.slice(0, -1).trimEnd();
  }
  truncated[maxLines - 1] = `${lastLine}...`;
  return truncated;
}

function resolveScheduleFields(input: TicketPdfInput): {
  dateText: string;
  timeText: string;
} {
  if (input.dayLabel || input.dateLabel || input.timeLabel) {
    const dateParts = [input.dayLabel?.trim(), input.dateLabel?.trim()].filter(
      Boolean,
    );
    return {
      dateText: dateParts.join(", ") || "-",
      timeText: input.timeLabel?.trim() || "-",
    };
  }

  if (input.scheduleStart) {
    const formatted = formatEventScheduleWib(
      input.scheduleStart,
      input.scheduleEnd,
    );
    return {
      dateText: `${formatted.dayLabel}, ${formatted.dateLabel}`,
      timeText: formatted.timeLabel,
    };
  }

  return { dateText: "-", timeText: "-" };
}

/**
 * Generate a branded HIPMI PT Telkom E-Ticket PDF containing event details,
 * participant identity, and scannable QR + 1D Code128 barcode assets.
 */
export async function generateTicketPdfBytes(
  input: TicketPdfInput,
): Promise<Uint8Array> {
  const cleanToken = input.ticketToken.trim();
  if (!cleanToken) {
    throw new Error("Ticket token is required for PDF generation");
  }

  const [qrPng, barcodePng] = await Promise.all([
    renderTicketQrPng(cleanToken),
    renderTicketBarcodePng(cleanToken),
  ]);

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage(PageSizes.A4);
  const { width: pageWidth, height: pageHeight } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const [qrImage, barcodeImage] = await Promise.all([
    pdfDoc.embedPng(qrPng),
    pdfDoc.embedPng(barcodePng),
  ]);

  const margin = 36;
  const cardWidth = pageWidth - margin * 2;
  const cardBottom = 42;
  const cardHeight = pageHeight - margin - cardBottom;

  // Main ticket card frame
  page.drawRectangle({
    x: margin,
    y: cardBottom,
    width: cardWidth,
    height: cardHeight,
    color: SURFACE_WHITE,
    borderColor: BRAND_BURGUNDY,
    borderWidth: 1.5,
  });

  // Top burgundy header band
  const headerHeight = 98;
  const headerY = cardBottom + cardHeight - headerHeight;
  page.drawRectangle({
    x: margin,
    y: headerY,
    width: cardWidth,
    height: headerHeight,
    color: BRAND_BURGUNDY,
  });

  // Antique gold accent strip below header
  page.drawRectangle({
    x: margin,
    y: headerY - 5,
    width: cardWidth,
    height: 5,
    color: BRAND_GOLD,
  });

  const innerX = margin + 24;
  const innerWidth = cardWidth - 48;

  page.drawText(sanitizePdfText("EVENT HIPMI PT TELKOM", fontBold), {
    x: innerX,
    y: headerY + 58,
    size: 19,
    font: fontBold,
    color: SURFACE_WHITE,
  });

  const cabinetHeader = sanitizePdfText(
    formatCabinetHeaderLabel(input.cabinetName),
    fontBold,
  );
  page.drawText(cabinetHeader, {
    x: innerX,
    y: headerY + 34,
    size: 12,
    font: fontBold,
    color: BRAND_GOLD,
  });

  // Right-aligned official e-ticket tag
  const badgeText = sanitizePdfText("E-TICKET RESMI", fontBold);
  const badgeWidth = fontBold.widthOfTextAtSize(badgeText, 9.5) + 18;
  const badgeX = margin + cardWidth - 24 - badgeWidth;
  page.drawRectangle({
    x: badgeX,
    y: headerY + 52,
    width: badgeWidth,
    height: 22,
    color: BRAND_DARK_WINE,
    borderColor: BRAND_GOLD,
    borderWidth: 1,
  });
  page.drawText(badgeText, {
    x: badgeX + 9,
    y: headerY + 59,
    size: 9.5,
    font: fontBold,
    color: BRAND_GOLD,
  });

  // Event Title & Ticket Type
  let cursorY = headerY - 30;
  page.drawText(sanitizePdfText("NAMA EVENT", fontBold), {
    x: innerX,
    y: cursorY,
    size: 8.5,
    font: fontBold,
    color: TEXT_MUTED,
  });
  cursorY -= 20;

  const titleLines = wrapPdfText(input.eventTitle, fontBold, 16, innerWidth, 2);
  for (const line of titleLines) {
    page.drawText(line, {
      x: innerX,
      y: cursorY,
      size: 16,
      font: fontBold,
      color: TEXT_PRIMARY,
    });
    cursorY -= 20;
  }

  cursorY -= 2;
  const ticketTypeText = wrapPdfText(
    `JENIS TIKET: ${input.ticketTypeName?.trim() || "Reguler"}`,
    fontBold,
    9.5,
    innerWidth - 20,
    1,
  )[0];
  const pillWidth = Math.min(
    innerWidth,
    fontBold.widthOfTextAtSize(ticketTypeText, 9.5) + 20,
  );
  page.drawRectangle({
    x: innerX,
    y: cursorY - 6,
    width: pillWidth,
    height: 22,
    color: SURFACE_ROSE,
    borderColor: BRAND_BURGUNDY,
    borderWidth: 0.75,
  });
  page.drawText(ticketTypeText, {
    x: innerX + 10,
    y: cursorY + 1,
    size: 9.5,
    font: fontBold,
    color: BRAND_BURGUNDY,
  });

  // Schedule & Location box
  const { dateText, timeText } = resolveScheduleFields(input);
  const locationLines = wrapPdfText(
    input.location,
    fontRegular,
    10.5,
    innerWidth - 135,
    2,
  );
  const scheduleBoxHeight = 96 + (locationLines.length - 1) * 14;
  cursorY -= 22 + scheduleBoxHeight;

  page.drawRectangle({
    x: innerX,
    y: cursorY,
    width: innerWidth,
    height: scheduleBoxHeight,
    color: SURFACE_WARM,
    borderColor: BORDER_DEFAULT,
    borderWidth: 1,
  });

  const labelColX = innerX + 14;
  const valueColX = innerX + 124;
  let rowY = cursorY + scheduleBoxHeight - 22;

  const drawKeyValueRow = (
    label: string,
    lines: string[],
    valueFont: PDFFont = fontBold,
    valueColor = TEXT_PRIMARY,
  ) => {
    page.drawText(sanitizePdfText(label, fontBold), {
      x: labelColX,
      y: rowY,
      size: 9.5,
      font: fontBold,
      color: TEXT_MUTED,
    });
    for (let i = 0; i < lines.length; i++) {
      page.drawText(lines[i], {
        x: valueColX,
        y: rowY - i * 14,
        size: 10.5,
        font: valueFont,
        color: valueColor,
      });
    }
    rowY -= 24 + (lines.length - 1) * 14;
  };

  drawKeyValueRow("HARI / TANGGAL", [sanitizePdfText(dateText, fontBold)]);
  drawKeyValueRow("JAM / WAKTU", [sanitizePdfText(timeText, fontBold)]);
  drawKeyValueRow("LOKASI", locationLines, fontRegular, TEXT_PRIMARY);

  // Perforated divider
  cursorY -= 20;
  page.drawLine({
    start: { x: margin + 12, y: cursorY },
    end: { x: margin + cardWidth - 12, y: cursorY },
    thickness: 1,
    color: BORDER_DEFAULT,
    dashArray: [5, 4],
  });

  // Participant Identity box
  cursorY -= 22;
  page.drawText(sanitizePdfText("IDENTITAS PESERTA", fontBold), {
    x: innerX,
    y: cursorY,
    size: 10,
    font: fontBold,
    color: BRAND_BURGUNDY,
  });

  const participantBoxHeight = 114;
  cursorY -= 10 + participantBoxHeight;
  page.drawRectangle({
    x: innerX,
    y: cursorY,
    width: innerWidth,
    height: participantBoxHeight,
    color: SURFACE_WARM,
    borderColor: BORDER_DEFAULT,
    borderWidth: 1,
  });

  rowY = cursorY + participantBoxHeight - 22;
  drawKeyValueRow(
    "NAMA",
    wrapPdfText(input.participantName, fontBold, 10.5, innerWidth - 135, 1),
    fontBold,
  );
  drawKeyValueRow(
    "NIM",
    [sanitizePdfText(input.participantNim, fontBold)],
    fontBold,
  );
  drawKeyValueRow(
    "EMAIL",
    wrapPdfText(input.participantEmail, fontRegular, 10.5, innerWidth - 135, 1),
    fontRegular,
  );
  drawKeyValueRow(
    "KODE UNIK TIKET",
    [sanitizePdfText(cleanToken, fontBold)],
    fontBold,
    BRAND_BURGUNDY,
  );

  // QR Code & 1D Code128 Barcode Verification Zone
  const verificationBoxHeight = 190;
  cursorY -= 22 + verificationBoxHeight;
  page.drawRectangle({
    x: innerX,
    y: cursorY,
    width: innerWidth,
    height: verificationBoxHeight,
    color: SURFACE_WHITE,
    borderColor: BORDER_DEFAULT,
    borderWidth: 1,
  });

  const qrDims = qrImage.scaleToFit(126, 126);
  const qrX = innerX + 24;
  const qrY = cursorY + 44;
  page.drawImage(qrImage, {
    x: qrX,
    y: qrY,
    width: qrDims.width,
    height: qrDims.height,
  });

  const barcodeMaxWidth = innerWidth - 196;
  const barcodeDims = barcodeImage.scaleToFit(barcodeMaxWidth, 92);
  const barcodeX = innerX + 174 + (barcodeMaxWidth - barcodeDims.width) / 2;
  const barcodeY = cursorY + 62;
  page.drawImage(barcodeImage, {
    x: barcodeX,
    y: barcodeY,
    width: barcodeDims.width,
    height: barcodeDims.height,
  });

  const caption = sanitizePdfText(
    "Scan QR atau Barcode Kehadiran di Meja Registrasi",
    fontBold,
  );
  const captionWidth = fontBold.widthOfTextAtSize(caption, 9.5);
  page.drawText(caption, {
    x: innerX + (innerWidth - captionWidth) / 2,
    y: cursorY + 16,
    size: 9.5,
    font: fontBold,
    color: BRAND_BURGUNDY,
  });

  // Footer note
  const footerText = sanitizePdfText(
    "Harap tunjukkan E-Ticket ini (digital atau cetak) saat registrasi ulang di lokasi acara.",
    fontRegular,
  );
  const footerWidth = fontRegular.widthOfTextAtSize(footerText, 8.5);
  page.drawText(footerText, {
    x: margin + (cardWidth - footerWidth) / 2,
    y: cardBottom + 16,
    size: 8.5,
    font: fontRegular,
    color: TEXT_MUTED,
  });

  return pdfDoc.save();
}
