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

export interface TicketBoardingPassExtras {
  orderCode?: string | null;
  organizerUnit?: string | null;
  faculty?: string | null;
  studyProgram?: string | null;
  whatsappGroupUrl?: string | null;
  isCheckedIn?: boolean;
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
 * Generate a branded HIPMI PT Telkom boarding-pass E-Ticket PDF containing
 * event details, participant identity, check-in status, WA group link,
 * and scannable QR + 1D Code128 barcode verification assets.
 */
export async function generateTicketPdfBytes(
  input: TicketPdfInput & TicketBoardingPassExtras,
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

  const margin = 28;
  const cardWidth = pageWidth - margin * 2;
  const cardBottom = 36;
  const cardHeight = pageHeight - margin - cardBottom;
  const leftWidth = Math.round(cardWidth * 0.66);
  const rightWidth = cardWidth - leftWidth;
  const splitX = margin + leftWidth;

  // Outer card background (Warm Ivory surface)
  page.drawRectangle({
    x: margin,
    y: cardBottom,
    width: cardWidth,
    height: cardHeight,
    color: SURFACE_WARM,
    borderColor: BRAND_BURGUNDY,
    borderWidth: 1.5,
  });

  // Subtle pure-white verification stub backdrop on right column
  page.drawRectangle({
    x: splitX,
    y: cardBottom,
    width: rightWidth,
    height: cardHeight,
    color: SURFACE_WHITE,
  });

  // Top Burgundy + Dark Wine Split Header Band
  const headerHeight = 148;
  const headerY = cardBottom + cardHeight - headerHeight;
  page.drawRectangle({
    x: margin,
    y: headerY,
    width: leftWidth,
    height: headerHeight,
    color: BRAND_DARK_WINE,
  });
  page.drawRectangle({
    x: splitX,
    y: headerY,
    width: rightWidth,
    height: headerHeight,
    color: BRAND_BURGUNDY,
  });

  // Antique gold accent strip directly beneath header
  page.drawRectangle({
    x: margin,
    y: headerY - 5,
    width: cardWidth,
    height: 5,
    color: BRAND_GOLD,
  });

  // Vertical dashed tear line down the split seam + top notch cutout
  page.drawLine({
    start: { x: splitX, y: cardBottom + cardHeight - 4 },
    end: { x: splitX, y: cardBottom + 4 },
    thickness: 1.1,
    color: BORDER_DEFAULT,
    dashArray: [5, 4],
  });
  page.drawCircle({
    x: splitX,
    y: headerY - 2,
    size: 9,
    color: SURFACE_WHITE,
    borderColor: BRAND_GOLD,
    borderWidth: 1,
  });

  const leftPadX = margin + 22;
  const leftContentW = leftWidth - 40;
  const ticketTypeLabel = input.ticketTypeName?.trim() || "Reguler";
  const cabinetHeader = sanitizePdfText(
    formatCabinetHeaderLabel(input.cabinetName),
    fontBold,
  );

  // Left Header Typography
  page.drawText(
    sanitizePdfText(`HIPMI PT TELKOM  •  ${cabinetHeader.toUpperCase()}`, fontBold),
    {
      x: leftPadX,
      y: headerY + headerHeight - 26,
      size: 9,
      font: fontBold,
      color: BRAND_GOLD,
    },
  );

  const titleLines = wrapPdfText(
    input.eventTitle,
    fontBold,
    18,
    leftContentW,
    2,
  );
  let headerCursorY = headerY + headerHeight - 54;
  for (const line of titleLines) {
    page.drawText(line, {
      x: leftPadX,
      y: headerCursorY,
      size: 18,
      font: fontBold,
      color: SURFACE_WHITE,
    });
    headerCursorY -= 23;
  }

  // Admission Pass Pill inside Left Header
  const passBadgeLines = wrapPdfText(
    `ADMISSION PASS  •  ${ticketTypeLabel.toUpperCase()}`,
    fontBold,
    9,
    leftContentW - 18,
    1,
  );
  const passBadgeText = passBadgeLines[0] || "ADMISSION PASS";
  const passPillWidth = Math.min(
    leftContentW,
    fontBold.widthOfTextAtSize(passBadgeText, 9) + 18,
  );
  const passPillY = headerY + 18;
  page.drawRectangle({
    x: leftPadX,
    y: passPillY,
    width: passPillWidth,
    height: 20,
    color: BRAND_BURGUNDY,
    borderColor: BRAND_GOLD,
    borderWidth: 0.9,
  });
  page.drawText(passBadgeText, {
    x: leftPadX + 9,
    y: passPillY + 6.5,
    size: 9,
    font: fontBold,
    color: BRAND_GOLD,
  });

  // Right Stub Header Typography (wrapped safely inside rightWidth)
  const stubCenterX = splitX + rightWidth / 2;
  const drawStubCentered = (
    text: string,
    y: number,
    font: PDFFont,
    size: number,
    color: typeof SURFACE_WHITE,
  ) => {
    const safe = sanitizePdfText(text, font);
    const w = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, {
      x: Math.max(splitX + 8, stubCenterX - w / 2),
      y,
      size,
      font,
      color,
    });
  };

  drawStubCentered("ENTRY TIER", headerY + headerHeight - 28, fontBold, 8.5, BRAND_GOLD);
  const tierLines = wrapPdfText(
    ticketTypeLabel.toUpperCase(),
    fontBold,
    11.5,
    rightWidth - 22,
    2,
  );
  let tierY = headerY + headerHeight - 50;
  for (const line of tierLines) {
    drawStubCentered(line, tierY, fontBold, 11.5, SURFACE_WHITE);
    tierY -= 15;
  }
  if (input.orderCode?.trim()) {
    drawStubCentered(
      `ORDER: ${input.orderCode.trim()}`,
      headerY + 34,
      fontBold,
      8.5,
      BRAND_GOLD,
    );
  }
  drawStubCentered("SCAN TO VERIFY", headerY + 18, fontRegular, 8, SURFACE_ROSE);

  // ==================== LEFT COLUMN BODY ====================
  const { dateText, timeText } = resolveScheduleFields(input);
  let bodyY = headerY - 30;

  const drawLabelValue = (
    x: number,
    y: number,
    label: string,
    valueLines: string[],
    opts?: {
      font?: PDFFont;
      size?: number;
      color?: typeof TEXT_PRIMARY;
      lineGap?: number;
    },
  ) => {
    page.drawText(sanitizePdfText(label, fontBold), {
      x,
      y,
      size: 8.5,
      font: fontBold,
      color: TEXT_MUTED,
    });
    const vFont = opts?.font ?? fontBold;
    const vSize = opts?.size ?? 10.5;
    const vColor = opts?.color ?? TEXT_PRIMARY;
    const gap = opts?.lineGap ?? 14;
    for (let i = 0; i < valueLines.length; i++) {
      page.drawText(valueLines[i], {
        x,
        y: y - 16 - i * gap,
        size: vSize,
        font: vFont,
        color: vColor,
      });
    }
  };

  // Ticket Holder
  const holderNameLines = wrapPdfText(
    input.participantName,
    fontBold,
    17,
    leftContentW,
    2,
  );
  drawLabelValue(leftPadX, bodyY, "TICKET HOLDER", holderNameLines, {
    font: fontBold,
    size: 17,
    color: BRAND_DARK_WINE,
    lineGap: 20,
  });
  bodyY -= 26 + holderNameLines.length * 20;

  // Hairline divider
  page.drawLine({
    start: { x: leftPadX, y: bodyY },
    end: { x: leftPadX + leftContentW, y: bodyY },
    thickness: 0.75,
    color: BORDER_DEFAULT,
  });
  bodyY -= 24;

  // Sub-columns inside left body
  const col2X = leftPadX + Math.round(leftContentW * 0.48);
  const col1MaxW = Math.round(leftContentW * 0.44);
  const col2MaxW = leftContentW - Math.round(leftContentW * 0.48);

  // Row: NIM + KODE TIKET
  drawLabelValue(
    leftPadX,
    bodyY,
    "NIM / IDENTITAS",
    wrapPdfText(input.participantNim, fontBold, 11, col1MaxW, 1),
    { size: 11 },
  );
  drawLabelValue(
    col2X,
    bodyY,
    input.orderCode?.trim() ? "ID ORDER" : "KODE TIKET",
    wrapPdfText(
      input.orderCode?.trim() || cleanToken,
      fontBold,
      11,
      col2MaxW,
      1,
    ),
    { size: 11, color: BRAND_BURGUNDY },
  );
  bodyY -= 44;

  // Row: Fakultas / Prodi OR Penyelenggara
  const facultyText = [input.faculty?.trim(), input.studyProgram?.trim()]
    .filter(Boolean)
    .join(" - ");
  if (facultyText) {
    const facLines = wrapPdfText(facultyText, fontRegular, 10.5, leftContentW, 2);
    drawLabelValue(leftPadX, bodyY, "FAKULTAS / PRODI", facLines, {
      font: fontRegular,
      size: 10.5,
    });
    bodyY -= 28 + facLines.length * 14;
  } else if (input.organizerUnit?.trim()) {
    const unitLines = wrapPdfText(
      input.organizerUnit.trim(),
      fontRegular,
      10.5,
      leftContentW,
      1,
    );
    drawLabelValue(leftPadX, bodyY, "PENYELENGGARA", unitLines, {
      font: fontRegular,
      size: 10.5,
    });
    bodyY -= 42;
  }

  // Row: Date + Time
  drawLabelValue(
    leftPadX,
    bodyY,
    "HARI & TANGGAL",
    wrapPdfText(dateText, fontBold, 10.5, col1MaxW, 2),
    { size: 10.5 },
  );
  drawLabelValue(
    col2X,
    bodyY,
    "JAM / WAKTU",
    wrapPdfText(timeText, fontBold, 10.5, col2MaxW, 2),
    { size: 10.5 },
  );
  bodyY -= 52;

  // Row: Venue
  const venueLines = wrapPdfText(input.location, fontRegular, 10.5, leftContentW, 2);
  drawLabelValue(leftPadX, bodyY, "LOKASI ACARA", venueLines, {
    font: fontRegular,
    size: 10.5,
  });
  bodyY -= 28 + venueLines.length * 14;

  // Row: Email
  const emailLines = wrapPdfText(
    input.participantEmail,
    fontRegular,
    10,
    leftContentW,
    1,
  );
  drawLabelValue(leftPadX, bodyY, "EMAIL TERDAFTAR", emailLines, {
    font: fontRegular,
    size: 10,
  });
  bodyY -= 46;

  // Status Check-In Box
  const statusLabelText = input.isCheckedIn
    ? "CHECKED IN - SUDAH HADIR"
    : "VALID PASS - SIAP REGISTRASI";
  const statusPillW = fontBold.widthOfTextAtSize(statusLabelText, 9) + 22;
  page.drawText(sanitizePdfText("STATUS KEHADIRAN", fontBold), {
    x: leftPadX,
    y: bodyY,
    size: 8.5,
    font: fontBold,
    color: TEXT_MUTED,
  });
  page.drawRectangle({
    x: leftPadX,
    y: bodyY - 30,
    width: statusPillW,
    height: 22,
    color: input.isCheckedIn
      ? rgb(0.91, 0.98, 0.93)
      : SURFACE_ROSE,
    borderColor: input.isCheckedIn
      ? rgb(0.16, 0.56, 0.34)
      : BRAND_BURGUNDY,
    borderWidth: 0.9,
  });
  page.drawText(sanitizePdfText(statusLabelText, fontBold), {
    x: leftPadX + 11,
    y: bodyY - 22.5,
    size: 9,
    font: fontBold,
    color: input.isCheckedIn ? rgb(0.11, 0.42, 0.25) : BRAND_BURGUNDY,
  });
  bodyY -= 56;

  // Optional WhatsApp Group link section
  if (input.whatsappGroupUrl?.trim()) {
    page.drawText(sanitizePdfText("GRUP WHATSAPP PESERTA", fontBold), {
      x: leftPadX,
      y: bodyY,
      size: 8.5,
      font: fontBold,
      color: TEXT_MUTED,
    });
    page.drawText(
      sanitizePdfText("Gabung grup koordinasi peserta melalui tautan:", fontRegular),
      {
        x: leftPadX,
        y: bodyY - 15,
        size: 9.5,
        font: fontRegular,
        color: TEXT_PRIMARY,
      },
    );
    const waLines = wrapPdfText(
      input.whatsappGroupUrl.trim(),
      fontBold,
      9,
      leftContentW,
      2,
    );
    for (let i = 0; i < waLines.length; i++) {
      page.drawText(waLines[i], {
        x: leftPadX,
        y: bodyY - 29 - i * 12,
        size: 9,
        font: fontBold,
        color: rgb(0.08, 0.45, 0.24),
      });
    }
  }

  // ==================== RIGHT STUB COLUMN (QR + BARCODE) ====================
  let stubY = headerY - 32;
  drawStubCentered("TICKET VERIFICATION", stubY, fontBold, 8.5, TEXT_MUTED);
  stubY -= 16;
  drawStubCentered("SCAN QR AT ENTRANCE", stubY, fontBold, 9.5, BRAND_BURGUNDY);

  // White framed QR card inside stub
  const qrBoxSize = Math.min(136, rightWidth - 30);
  stubY -= 14 + qrBoxSize;
  const qrBoxX = stubCenterX - qrBoxSize / 2;
  page.drawRectangle({
    x: qrBoxX,
    y: stubY,
    width: qrBoxSize,
    height: qrBoxSize,
    color: SURFACE_WHITE,
    borderColor: BRAND_GOLD,
    borderWidth: 1.2,
  });
  const qrDims = qrImage.scaleToFit(qrBoxSize - 14, qrBoxSize - 14);
  page.drawImage(qrImage, {
    x: qrBoxX + (qrBoxSize - qrDims.width) / 2,
    y: stubY + (qrBoxSize - qrDims.height) / 2,
    width: qrDims.width,
    height: qrDims.height,
  });

  stubY -= 16;
  drawStubCentered("Tunjukkan QR di meja", stubY, fontRegular, 8, TEXT_MUTED);
  stubY -= 11;
  drawStubCentered("registrasi kedatangan", stubY, fontRegular, 8, TEXT_MUTED);

  // Code128 Barcode neatly in stub
  const barcodeBoxW = rightWidth - 28;
  const barcodeBoxH = 62;
  stubY -= 20 + barcodeBoxH;
  page.drawRectangle({
    x: stubCenterX - barcodeBoxW / 2,
    y: stubY,
    width: barcodeBoxW,
    height: barcodeBoxH,
    color: SURFACE_WHITE,
    borderColor: BORDER_DEFAULT,
    borderWidth: 0.75,
  });
  const barcodeDims = barcodeImage.scaleToFit(barcodeBoxW - 12, barcodeBoxH - 12);
  page.drawImage(barcodeImage, {
    x: stubCenterX - barcodeDims.width / 2,
    y: stubY + (barcodeBoxH - barcodeDims.height) / 2,
    width: barcodeDims.width,
    height: barcodeDims.height,
  });

  // Token & Order summary near stub bottom
  drawStubCentered("TICKET CODE", cardBottom + 86, fontBold, 8, TEXT_MUTED);
  drawStubCentered(cleanToken, cardBottom + 72, fontBold, 8.5, BRAND_DARK_WINE);
  if (input.orderCode?.trim()) {
    drawStubCentered(
      `ORDER: ${input.orderCode.trim()}`,
      cardBottom + 56,
      fontBold,
      8,
      BRAND_BURGUNDY,
    );
  }
  page.drawText(sanitizePdfText("TEAR / DETACH", fontBold), {
    x: splitX - 64,
    y: cardBottom + 14,
    size: 7.5,
    font: fontBold,
    color: BRAND_GOLD,
  });

  // Footer note inside card bottom left
  const footerText = sanitizePdfText(
    "E-Ticket ini sah untuk 1 peserta terdaftar HIPMI PT Universitas Telkom.",
    fontRegular,
  );
  page.drawText(footerText, {
    x: leftPadX,
    y: cardBottom + 14,
    size: 8.5,
    font: fontRegular,
    color: TEXT_MUTED,
  });

  return pdfDoc.save();
}
