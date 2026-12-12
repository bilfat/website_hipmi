import { getBrevoEnv } from "./env";
import { ApiError } from "./http";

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

export interface SendBrevoEmailInput {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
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

  let response: Response;
  try {
    response = await fetch(BREVO_SMTP_EMAIL_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [recipient],
        subject: sanitizedSubject,
        htmlContent: input.htmlContent,
      }),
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
}

/**
 * Send an issued event e-ticket email containing ticket details and link.
 */
export async function sendIssuedTicketEmail(
  input: SendIssuedTicketEmailInput,
): Promise<{ messageId: string }> {
  const validatedUrl = validateHttpUrl(input.ticketUrl);

  const safeName = escapeHtml(input.participantName);
  const safeTitle = escapeHtml(input.eventTitle);
  const safeToken = escapeHtml(input.ticketToken);
  const safeSchedule = escapeHtml(input.scheduleLabel);
  const safeLocation = escapeHtml(input.location);
  const safeUrl = escapeHtml(validatedUrl);

  const htmlContent = [
    '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;background:#ffffff;">',
    `  <h2 style="margin:0 0 12px;font-size:20px;">E-Ticket Event: ${safeTitle}</h2>`,
    `  <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">Halo <strong>${safeName}</strong>, tiket Anda telah diterbitkan.</p>`,
    '  <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">',
    `    <tr><td style="padding:6px 0;color:#475569;">Kode Tiket</td><td style="padding:6px 0;font-weight:600;">${safeToken}</td></tr>`,
    `    <tr><td style="padding:6px 0;color:#475569;">Jadwal</td><td style="padding:6px 0;">${safeSchedule}</td></tr>`,
    `    <tr><td style="padding:6px 0;color:#475569;">Lokasi</td><td style="padding:6px 0;">${safeLocation}</td></tr>`,
    "  </table>",
    `  <p style="margin:20px 0;"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Lihat E-Ticket</a></p>`,
    `  <p style="margin:0;font-size:12px;color:#64748b;">Jika tombol tidak berfungsi, salin tautan ini: ${safeUrl}</p>`,
    "</div>",
  ].join("\n");

  return sendBrevoEmail({
    toEmail: input.toEmail,
    toName: input.participantName,
    subject: `E-Ticket: ${input.eventTitle}`,
    htmlContent,
  });
}
