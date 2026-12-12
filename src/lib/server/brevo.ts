import { getBrevoEnv } from "./env";
import { ApiError } from "./http";
import { formatCabinetHeaderLabel } from "./ticket-pdf";

const BREVO_SMTP_EMAIL_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char] ?? char);
}

function validateHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new ApiError(400, "Invalid ticket URL protocol", "INVALID_TICKET_URL");
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new ApiError(400, "Invalid ticket URL protocol", "INVALID_TICKET_URL");
    }
    return trimmed;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(400, "Invalid ticket URL", "INVALID_TICKET_URL");
  }
}

/**
 * Mask an email address for safe display/logging without exposing the full local-part.
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return "***";
  }

  const atIndex = trimmed.indexOf("@");
  const lastAtIndex = trimmed.lastIndexOf("@");
  if (atIndex <= 0 || atIndex !== lastAtIndex || atIndex >= trimmed.length - 1) {
    return "***";
  }

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);

  if (local.length >= 3) {
    return `${local.slice(0, 2)}***@${domain}`;
  }
  if (local.length === 2) {
    return `${local.slice(0, 1)}***@${domain}`;
  }
  return `***@${domain}`;
}

export interface BrevoEmailAttachment {
  name: string;
  content: string;
}

export interface SendBrevoEmailInput {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  attachments?: BrevoEmailAttachment[];
}

/**
 * Send a transactional HTML email via Brevo's SMTP API.
 */
export async function sendBrevoEmail(
  input: SendBrevoEmailInput,
): Promise<{ messageId: string }> {
  const { apiKey, senderEmail, senderName } = getBrevoEnv();

  const recipientName = input.toName?.replace(/[\r\n]+/g, " ").trim();
  const recipient = recipientName
    ? { email: input.toEmail.trim(), name: recipientName }
    : { email: input.toEmail.trim() };

  const sanitizedSubject = input.subject.replace(/[\r\n]+/g, " ").trim();

  const sanitizedAttachments = (input.attachments ?? [])
    .map((item) => ({
      name: item.name.replace(/[\r\n]+/g, " ").trim(),
      content: item.content.trim(),
    }))
    .filter((item) => item.name.length > 0 && item.content.length > 0);

  const payload: Record<string, unknown> = {
    sender: { email: senderEmail, name: senderName },
    to: [recipient],
    subject: sanitizedSubject,
    htmlContent: input.htmlContent,
  };

  if (sanitizedAttachments.length > 0) {
    payload.attachment = sanitizedAttachments;
  }

  let response: Response;
  try {
    response = await fetch(BREVO_SMTP_EMAIL_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(
      502,
      "Failed to send transactional email",
      "EMAIL_DELIVERY_FAILED",
    );
  }

  if (!response.ok) {
    throw new ApiError(
      502,
      "Failed to send transactional email",
      "EMAIL_DELIVERY_FAILED",
    );
  }

  let data: { messageId?: unknown } | null = null;
  try {
    data = (await response.json()) as { messageId?: unknown };
  } catch {
    data = null;
  }

  return {
    messageId: typeof data?.messageId === "string" ? data.messageId : "",
  };
}

export interface SendTicketOtpEmailInput {
  toEmail: string;
  nim: string;
  otpCode: string;
  expiresMinutes: number;
}

/**
 * Send a 6-digit ticket verification OTP email to a participant.
 */
export async function sendTicketOtpEmail(
  input: SendTicketOtpEmailInput,
): Promise<{ messageId: string }> {
  const safeNim = escapeHtml(input.nim);
  const safeOtpCode = escapeHtml(input.otpCode);
  const safeExpires = escapeHtml(String(input.expiresMinutes));

  const htmlContent = [
    '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;background:#ffffff;">',
    '  <h2 style="margin:0 0 12px;font-size:20px;">Kode Verifikasi Tiket Event HIPMI PT</h2>',
    `  <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">Gunakan kode OTP berikut untuk memverifikasi klaim tiket untuk NIM <strong>${safeNim}</strong>:</p>`,
    `  <div style="margin:20px 0;padding:16px;background:#f1f5f9;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;">${safeOtpCode}</div>`,
    `  <p style="margin:0;font-size:13px;color:#475569;">Kode ini berlaku selama <strong>${safeExpires} menit</strong>. Jangan bagikan kode ini kepada siapa pun.</p>`,
    "</div>",
  ].join("\n");

  return sendBrevoEmail({
    toEmail: input.toEmail,
    subject: "Kode Verifikasi OTP Tiket Event HIPMI PT",
    htmlContent,
  });
}

export interface SendIssuedTicketEmailInput {
  toEmail: string;
  participantName: string;
  eventTitle: string;
  ticketToken: string;
  scheduleLabel: string;
  location: string;
  ticketUrl: string;
  cabinetName?: string;
  ticketTypeName?: string;
  participantNim?: string;
  dayLabel?: string;
  dateLabel?: string;
  timeLabel?: string;
  qrImageUrl?: string;
  barcodeImageUrl?: string;
  pdfDownloadUrl?: string;
  pdfBase64?: string;
}

/**
 * Send a branded official HIPMI PT Telkom E-Ticket email with structured
 * schedule details, hosted QR/Code128 barcode images, download CTA, and
 * optional base64 PDF attachment.
 */
export async function sendIssuedTicketEmail(
  input: SendIssuedTicketEmailInput,
): Promise<{ messageId: string }> {
  const validatedTicketUrl = validateHttpUrl(input.ticketUrl);
  const validatedQrUrl = input.qrImageUrl?.trim()
    ? validateHttpUrl(input.qrImageUrl)
    : null;
  const validatedBarcodeUrl = input.barcodeImageUrl?.trim()
    ? validateHttpUrl(input.barcodeImageUrl)
    : null;
  const validatedPdfDownloadUrl = input.pdfDownloadUrl?.trim()
    ? validateHttpUrl(input.pdfDownloadUrl)
    : null;

  const safeCabinetHeader = escapeHtml(
    formatCabinetHeaderLabel(input.cabinetName),
  );
  const safeName = escapeHtml(input.participantName);
  const safeTitle = escapeHtml(input.eventTitle);
  const safeTicketType = input.ticketTypeName?.trim()
    ? escapeHtml(input.ticketTypeName.trim())
    : null;
  const safeNim = input.participantNim?.trim()
    ? escapeHtml(input.participantNim.trim())
    : null;
  const safeToken = escapeHtml(input.ticketToken);
  const safeSchedule = escapeHtml(input.scheduleLabel);
  const safeLocation = escapeHtml(input.location);
  const safeTicketUrl = escapeHtml(validatedTicketUrl);

  const dateParts = [input.dayLabel?.trim(), input.dateLabel?.trim()].filter(
    Boolean,
  );
  const hasStructuredSchedule =
    dateParts.length > 0 || Boolean(input.timeLabel?.trim());
  const safeDateLabel =
    dateParts.length > 0 ? escapeHtml(dateParts.join(", ")) : null;
  const safeTimeLabel = input.timeLabel?.trim()
    ? escapeHtml(input.timeLabel.trim())
    : null;

  const scheduleRows = hasStructuredSchedule
    ? [
        safeDateLabel
          ? `      <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Hari &amp; Tanggal</td><td style="padding:7px 0;font-weight:600;color:#171313;">${safeDateLabel}</td></tr>`
          : "",
        safeTimeLabel
          ? `      <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Jam / Waktu</td><td style="padding:7px 0;font-weight:600;color:#171313;">${safeTimeLabel}</td></tr>`
          : "",
      ].filter(Boolean)
    : [
        `      <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Jadwal</td><td style="padding:7px 0;font-weight:600;color:#171313;">${safeSchedule}</td></tr>`,
      ];

  const barcodeBlocks: string[] = [];
  if (validatedQrUrl) {
    barcodeBlocks.push(
      `      <div style="margin:0 0 14px;"><img src="${escapeHtml(validatedQrUrl)}" alt="QR Code Kehadiran" width="180" height="180" style="display:inline-block;border:1px solid #E9E1DC;border-radius:8px;background:#ffffff;padding:8px;" /></div>`,
    );
  }
  if (validatedBarcodeUrl) {
    barcodeBlocks.push(
      `      <div style="margin:0;"><img src="${escapeHtml(validatedBarcodeUrl)}" alt="Barcode Kehadiran" style="display:inline-block;max-width:100%;height:auto;border:1px solid #E9E1DC;border-radius:6px;background:#ffffff;padding:8px;" /></div>`,
    );
  }

  const barcodeSection =
    barcodeBlocks.length > 0
      ? [
          '    <div style="margin:20px 0;padding:18px;border:1px solid #E9E1DC;border-radius:10px;background:#FCF8F6;text-align:center;">',
          ...barcodeBlocks,
          '      <p style="margin:12px 0 0;font-size:12px;font-weight:600;color:#5A1722;">Scan QR atau Barcode Kehadiran di Meja Registrasi</p>',
          "    </div>",
        ]
      : [];

  const ctaButtons = [
    validatedPdfDownloadUrl
      ? `<a href="${escapeHtml(validatedPdfDownloadUrl)}" style="display:inline-block;padding:12px 20px;margin:0 8px 8px 0;background:#5A1722;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;font-size:14px;">Unduh E-Ticket (PDF)</a>`
      : "",
    `<a href="${safeTicketUrl}" style="display:inline-block;padding:12px 20px;margin:0 0 8px 0;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Lihat E-Ticket</a>`,
  ].filter(Boolean);

  const htmlContent = [
    '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #E9E1DC;border-radius:12px;overflow:hidden;color:#171313;background:#ffffff;">',
    '  <div style="background:#5A1722;padding:20px 24px;border-bottom:4px solid #E8B577;">',
    '    <div style="font-size:18px;font-weight:700;letter-spacing:0.6px;color:#ffffff;">EVENT HIPMI PT TELKOM</div>',
    `    <div style="margin-top:4px;font-size:13px;font-weight:600;color:#E8B577;">${safeCabinetHeader}</div>`,
    "  </div>",
    '  <div style="padding:24px;">',
    `    <h2 style="margin:0 0 8px;font-size:20px;color:#171313;">${safeTitle}</h2>`,
    safeTicketType
      ? `    <div style="margin:0 0 16px;"><span style="display:inline-block;padding:4px 10px;background:#F8EFF1;border:1px solid #5A1722;border-radius:999px;font-size:12px;font-weight:700;color:#5A1722;">${safeTicketType}</span></div>`
      : "",
    `    <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">Halo <strong>${safeName}</strong>, E-Ticket resmi Anda telah diterbitkan.</p>`,
    '    <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:14px;border-top:1px solid #E9E1DC;border-bottom:1px solid #E9E1DC;">',
    ...scheduleRows,
    `      <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Lokasi</td><td style="padding:7px 0;color:#171313;">${safeLocation}</td></tr>`,
    `      <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Nama</td><td style="padding:7px 0;font-weight:600;color:#171313;">${safeName}</td></tr>`,
    safeNim
      ? `      <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">NIM</td><td style="padding:7px 0;font-weight:600;color:#171313;">${safeNim}</td></tr>`
      : "",
    `      <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Kode Tiket</td><td style="padding:7px 0;font-weight:700;color:#5A1722;">${safeToken}</td></tr>`,
    "    </table>",
    ...barcodeSection,
    `    <div style="margin:20px 0;">${ctaButtons.join(" ")}</div>`,
    `    <p style="margin:0;font-size:12px;color:#64748b;">Jika tombol tidak berfungsi, salin tautan ini: ${safeTicketUrl}</p>`,
    "  </div>",
    "</div>",
  ]
    .filter(Boolean)
    .join("\n");

  const safeFileToken =
    input.ticketToken.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) || "ticket";
  const pdfBase64 = input.pdfBase64?.trim();

  return sendBrevoEmail({
    toEmail: input.toEmail,
    toName: input.participantName,
    subject: `E-Ticket: ${input.eventTitle}`,
    htmlContent,
    attachments: pdfBase64
      ? [
          {
            name: `E-Ticket-${safeFileToken}.pdf`,
            content: pdfBase64,
          },
        ]
      : undefined,
  });
}
