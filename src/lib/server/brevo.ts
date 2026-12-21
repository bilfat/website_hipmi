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
  cabinetName?: string | null;
  hipmiLogoUrl?: string | null;
  cabinetLogoUrl?: string | null;
}

function renderDualLogosRow(
  hipmiLogoUrl?: string | null,
  cabinetLogoUrl?: string | null,
  projectLogoUrl?: string | null,
): string {
  const hipmiLogo = hipmiLogoUrl?.trim() ? validateHttpUrl(hipmiLogoUrl) : null;
  const cabLogo = cabinetLogoUrl?.trim() ? validateHttpUrl(cabinetLogoUrl) : null;
  const projLogo = projectLogoUrl?.trim() ? validateHttpUrl(projectLogoUrl) : null;

  if (!hipmiLogo && !cabLogo && !projLogo) {
    return "";
  }

  return [
    '    <table role="presentation" style="margin:0 auto 14px;border-collapse:collapse;"><tr>',
    hipmiLogo
      ? `<td style="padding:0 6px;"><img src="${escapeHtml(hipmiLogo)}" alt="Logo HIPMI PT Telkom" width="46" height="46" style="display:block;width:46px;height:46px;object-fit:contain;background:#ffffff;border-radius:10px;padding:4px;border:1px solid #E8B577;" /></td>`
      : "",
    cabLogo
      ? `<td style="padding:0 6px;"><img src="${escapeHtml(cabLogo)}" alt="Logo Kabinet" width="46" height="46" style="display:block;width:46px;height:46px;object-fit:contain;background:#ffffff;border-radius:10px;padding:4px;border:1px solid #E8B577;" /></td>`
      : "",
    projLogo
      ? `<td style="padding:0 6px;"><img src="${escapeHtml(projLogo)}" alt="Logo Program Kerja" width="46" height="46" style="display:block;width:46px;height:46px;object-fit:contain;background:#ffffff;border-radius:10px;padding:4px;border:1px solid #E8B577;" /></td>`
      : "",
    "    </tr></table>",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Send a branded 6-digit ticket verification OTP email to a participant.
 */
export async function sendTicketOtpEmail(
  input: SendTicketOtpEmailInput,
): Promise<{ messageId: string }> {
  const safeNim = escapeHtml(input.nim);
  const safeOtpCode = escapeHtml(input.otpCode);
  const safeExpires = escapeHtml(String(input.expiresMinutes));
  const safeCabinet = escapeHtml(formatCabinetHeaderLabel(input.cabinetName));
  const logosRow = renderDualLogosRow(input.hipmiLogoUrl, input.cabinetLogoUrl);

  const htmlContent = [
    '<div style="background:#F8EFF1;padding:28px 16px;font-family:Arial,Helvetica,sans-serif;color:#171313;">',
    '  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #E9E1DC;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(90,23,34,0.08);">',
    '    <div style="background:linear-gradient(135deg,#3D0F16 0%,#5A1722 60%,#7A2030 100%);background-color:#5A1722;padding:24px 24px 20px;text-align:center;border-bottom:4px solid #E8B577;">',
    logosRow,
    '      <div style="font-size:17px;font-weight:800;letter-spacing:0.8px;color:#FDF6EC;text-transform:uppercase;">HIPMI PT UNIVERSITAS TELKOM</div>',
    `      <div style="margin-top:4px;font-size:12px;font-weight:700;letter-spacing:1.2px;color:#E8B577;text-transform:uppercase;">${safeCabinet}</div>`,
    "    </div>",
    '    <div style="padding:26px 26px 22px;">',
    '      <div style="margin:0 0 12px;"><span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#FDF6EC;border:1px solid #E8B577;color:#5A1722;font-size:11px;font-weight:800;letter-spacing:0.7px;text-transform:uppercase;">Verifikasi Klaim E-Ticket</span></div>',
    '      <h2 style="margin:0 0 12px;font-size:20px;color:#26090E;">Kode Verifikasi Tiket Event HIPMI PT</h2>',
    `      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3B3331;">Gunakan kode OTP berikut untuk memverifikasi klaim e-ticket untuk NIM <strong style="color:#5A1722;font-family:monospace;">${safeNim}</strong>:</p>`,
    `      <div style="margin:20px 0;padding:18px;background:#FCF8F6;border:2px dashed #E8B577;border-radius:12px;text-align:center;font-size:30px;font-weight:800;letter-spacing:8px;font-family:monospace;color:#5A1722;">${safeOtpCode}</div>`,
    `      <p style="margin:0;font-size:13px;line-height:1.5;color:#5C524F;">Kode ini berlaku selama <strong>${safeExpires} menit</strong>. Demi keamanan, jangan bagikan kode ini kepada siapa pun.</p>`,
    "    </div>",
    '    <div style="background:#FCF8F6;border-top:1px solid #E9E1DC;padding:14px 24px;text-align:center;font-size:11px;color:#7D726F;">',
    '      <div><strong>HIPMI CENTRAL</strong> • Portal Resmi HIPMI PT Universitas Telkom</div>',
    "    </div>",
    "  </div>",
    "</div>",
  ]
    .filter(Boolean)
    .join("\n");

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
  orderCode?: string;
  scheduleLabel: string;
  location: string;
  ticketUrl: string;
  cabinetName?: string;
  hipmiLogoUrl?: string | null;
  cabinetLogoUrl?: string | null;
  projectLogoUrl?: string | null;
  projectName?: string;
  posterUrl?: string | null;
  ticketTypeName?: string;
  participantNim?: string;
  faculty?: string;
  studyProgram?: string;
  whatsappGroupUrl?: string;
  dayLabel?: string;
  dateLabel?: string;
  timeLabel?: string;
  qrImageUrl?: string;
  barcodeImageUrl?: string;
  pdfDownloadUrl?: string;
  pdfBase64?: string;
}

/**
 * Send a branded official HIPMI PT Telkom E-Ticket email with triple logos
 * (HIPMI, Kabinet, Proker), event poster, structured schedule & academic identity,
 * hosted QR/Code128 barcode images, WhatsApp group CTA, and PDF attachment.
 */
export async function sendIssuedTicketEmail(
  input: SendIssuedTicketEmailInput,
): Promise<{ messageId: string }> {
  const validatedTicketUrl = validateHttpUrl(input.ticketUrl);
  const logosRow = renderDualLogosRow(
    input.hipmiLogoUrl,
    input.cabinetLogoUrl,
    input.projectLogoUrl,
  );
  const validatedPosterUrl = input.posterUrl?.trim()
    ? validateHttpUrl(input.posterUrl)
    : null;
  const validatedWaUrl = input.whatsappGroupUrl?.trim()
    ? validateHttpUrl(input.whatsappGroupUrl)
    : null;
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
  const safeOrderCode = input.orderCode?.trim()
    ? escapeHtml(input.orderCode.trim())
    : null;
  const safeAcademic = [input.faculty?.trim(), input.studyProgram?.trim()]
    .filter(Boolean)
    .join(" — ");
  const safeAcademicEscaped = safeAcademic ? escapeHtml(safeAcademic) : null;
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
      ? `<a href="${escapeHtml(validatedPdfDownloadUrl)}" style="display:inline-block;padding:11px 18px;margin:0 8px 8px 0;background:#5A1722;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;font-size:13px;">Unduh E-Ticket (PDF)</a>`
      : "",
    `<a href="${safeTicketUrl}" style="display:inline-block;padding:11px 18px;margin:0 8px 8px 0;background:#26090E;color:#E8B577;border:1px solid #E8B577;text-decoration:none;border-radius:8px;font-weight:700;font-size:13px;">Lihat E-Ticket di Website</a>`,
    validatedWaUrl
      ? `<a href="${escapeHtml(validatedWaUrl)}" style="display:inline-block;padding:11px 18px;margin:0 0 8px 0;background:#15803D;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;font-size:13px;">Gabung Grup WhatsApp</a>`
      : "",
  ].filter(Boolean);

  const posterBannerHtml = validatedPosterUrl
    ? `<div style="margin:0 0 18px;border-radius:12px;overflow:hidden;border:1px solid #E9E1DC;"><img src="${escapeHtml(validatedPosterUrl)}" alt="Poster ${safeTitle}" style="display:block;width:100%;max-height:260px;object-fit:cover;" /></div>`
    : "";

  const htmlContent = [
    '<div style="background:#F8EFF1;padding:24px 14px;font-family:Arial,Helvetica,sans-serif;color:#171313;">',
    '  <div style="max-width:600px;margin:0 auto;border:1px solid #E9E1DC;border-radius:16px;overflow:hidden;background:#ffffff;box-shadow:0 8px 24px rgba(90,23,34,0.08);">',
    '    <div style="background:linear-gradient(135deg,#3D0F16 0%,#5A1722 60%,#7A2030 100%);background-color:#5A1722;padding:24px 24px 20px;text-align:center;border-bottom:4px solid #E8B577;">',
    logosRow,
    '      <div style="font-size:18px;font-weight:800;letter-spacing:0.8px;color:#FDF6EC;">EVENT HIPMI PT TELKOM</div>',
    `      <div style="margin-top:4px;font-size:13px;font-weight:700;letter-spacing:0.8px;color:#E8B577;">${safeCabinetHeader}</div>`,
    "    </div>",
    '    <div style="padding:24px;">',
    posterBannerHtml,
    `      <h2 style="margin:0 0 8px;font-size:20px;color:#171313;">${safeTitle}</h2>`,
    safeTicketType
      ? `      <div style="margin:0 0 16px;"><span style="display:inline-block;padding:4px 10px;background:#F8EFF1;border:1px solid #5A1722;border-radius:999px;font-size:12px;font-weight:700;color:#5A1722;">${safeTicketType}</span></div>`
      : "",
    `      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">Halo <strong>${safeName}</strong>, E-Ticket resmi Anda telah diterbitkan dan dilampirkan dalam format PDF.</p>`,
    '      <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:14px;border-top:1px solid #E9E1DC;border-bottom:1px solid #E9E1DC;">',
    ...scheduleRows,
    `        <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Lokasi</td><td style="padding:7px 0;color:#171313;">${safeLocation}</td></tr>`,
    `        <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Nama</td><td style="padding:7px 0;font-weight:600;color:#171313;">${safeName}</td></tr>`,
    safeNim
      ? `        <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">NIM</td><td style="padding:7px 0;font-weight:600;color:#171313;">${safeNim}</td></tr>`
      : "",
    safeAcademicEscaped
      ? `        <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Fakultas / Prodi</td><td style="padding:7px 0;color:#171313;">${safeAcademicEscaped}</td></tr>`
      : "",
    safeOrderCode
      ? `        <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">ID Order</td><td style="padding:7px 0;font-weight:700;font-family:monospace;color:#26090E;">${safeOrderCode}</td></tr>`
      : "",
    `        <tr><td style="padding:7px 0;color:#6B6260;width:130px;vertical-align:top;">Kode Tiket</td><td style="padding:7px 0;font-weight:700;font-family:monospace;color:#5A1722;">${safeToken}</td></tr>`,
    "      </table>",
    ...barcodeSection,
    `      <div style="margin:20px 0;">${ctaButtons.join(" ")}</div>`,
    `      <p style="margin:0;font-size:12px;color:#64748b;">Jika tombol tidak berfungsi, buka E-Ticket Anda melalui tautan: ${safeTicketUrl}</p>`,
    "    </div>",
    '    <div style="background:#FCF8F6;border-top:1px solid #E9E1DC;padding:14px 24px;text-align:center;font-size:11px;color:#7D726F;">',
    `      <div><strong>HIPMI CENTRAL</strong> • ${safeCabinetHeader} • HIPMI PT Universitas Telkom</div>`,
    "    </div>",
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

export interface BrandedAuthEmailBase {
  toEmail: string;
  recipientName: string;
  cabinetName?: string | null;
  hipmiLogoUrl?: string | null;
  cabinetLogoUrl?: string | null;
}

export interface SendAccountVerificationEmailInput extends BrandedAuthEmailBase {
  nim?: string | null;
  verificationUrl: string;
}

export interface SendPasswordResetEmailInput extends BrandedAuthEmailBase {
  resetUrl: string;
}

function buildBrandedAuthEmailLayout(params: {
  badgeText: string;
  headingText: string;
  cabinetName?: string | null;
  hipmiLogoUrl?: string | null;
  cabinetLogoUrl?: string | null;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footnoteText: string;
}): string {
  const safeCabinet = escapeHtml(formatCabinetHeaderLabel(params.cabinetName));
  const safeBadge = escapeHtml(params.badgeText);
  const safeHeading = escapeHtml(params.headingText);
  const safeCtaLabel = escapeHtml(params.ctaLabel);
  const safeCtaUrl = escapeHtml(validateHttpUrl(params.ctaUrl));
  const safeFootnote = escapeHtml(params.footnoteText);

  const logosRow = renderDualLogosRow(params.hipmiLogoUrl, params.cabinetLogoUrl);

  return [
    '<div style="background:#F8EFF1;padding:28px 16px;font-family:Arial,Helvetica,sans-serif;color:#171313;">',
    '  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #E9E1DC;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(90,23,34,0.08);">',
    '    <div style="background:linear-gradient(135deg,#3D0F16 0%,#5A1722 60%,#7A2030 100%);background-color:#5A1722;padding:28px 24px 22px;text-align:center;border-bottom:4px solid #E8B577;">',
    logosRow,
    '      <div style="font-size:17px;font-weight:800;letter-spacing:0.8px;color:#FDF6EC;text-transform:uppercase;">HIPMI PT UNIVERSITAS TELKOM</div>',
    `      <div style="margin-top:4px;font-size:12px;font-weight:700;letter-spacing:1.2px;color:#E8B577;text-transform:uppercase;">${safeCabinet}</div>`,
    "    </div>",
    '    <div style="padding:28px 28px 24px;">',
    `      <div style="margin:0 0 14px;"><span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#FDF6EC;border:1px solid #E8B577;color:#5A1722;font-size:11px;font-weight:800;letter-spacing:0.7px;text-transform:uppercase;">${safeBadge}</span></div>`,
    `      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#26090E;">${safeHeading}</h1>`,
    params.bodyHtml,
    '      <div style="margin:24px 0 22px;text-align:center;">',
    `        <a href="${safeCtaUrl}" style="display:inline-block;padding:14px 28px;background-color:#5A1722;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:700;font-size:14px;letter-spacing:0.3px;border:1px solid #E8B577;">${safeCtaLabel}</a>`,
    "      </div>",
    '      <div style="padding:14px 16px;border-radius:10px;background:#FCF8F6;border:1px solid #E9E1DC;font-size:12px;line-height:1.6;color:#5C524F;">',
    '        <div style="font-weight:700;color:#26090E;margin-bottom:4px;">Tombol tidak dapat diklik?</div>',
    '        <div>Salin dan buka tautan verifikasi resmi berikut di browser Anda:</div>',
    `        <div style="margin-top:6px;word-break:break-all;font-family:monospace;font-size:11px;color:#5A1722;">${safeCtaUrl}</div>`,
    "      </div>",
    `      <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#6B6260;">${safeFootnote}</p>`,
    "    </div>",
    '    <div style="background:#FCF8F6;border-top:1px solid #E9E1DC;padding:16px 24px;text-align:center;font-size:11px;color:#7D726F;">',
    '      <div><strong>HIPMI CENTRAL</strong> • Portal Resmi HIPMI Perguruan Tinggi Universitas Telkom</div>',
    '      <div style="margin-top:3px;">Email ini dikirim otomatis oleh sistem. Mohon tidak membalas email ini.</div>',
    "    </div>",
    "  </div>",
    "</div>",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Send branded account verification email via Brevo (2-step safe web confirmation).
 */
export async function sendAccountVerificationEmail(
  input: SendAccountVerificationEmailInput,
): Promise<{ messageId: string }> {
  const safeName = escapeHtml(input.recipientName.trim() || "Mahasiswa");
  const safeNim = input.nim?.trim() ? escapeHtml(input.nim.trim()) : null;

  const infoBox = safeNim
    ? [
        '      <table role="presentation" style="width:100%;border-collapse:collapse;margin:14px 0;background:#FCF8F6;border:1px solid #E9E1DC;border-radius:10px;font-size:13px;">',
        `        <tr><td style="padding:10px 14px;color:#6B6260;width:130px;">Nama Pendaftar</td><td style="padding:10px 14px;font-weight:700;color:#26090E;">${safeName}</td></tr>`,
        `        <tr><td style="padding:8px 14px 10px;color:#6B6260;border-top:1px solid #EFE7E2;">NIM Terdaftar</td><td style="padding:8px 14px 10px;font-weight:700;font-family:monospace;color:#5A1722;border-top:1px solid #EFE7E2;">${safeNim}</td></tr>`,
        "      </table>",
      ].join("\n")
    : "";

  const bodyHtml = [
    `      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#3B3331;">Halo <strong>${safeName}</strong>,</p>`,
    '      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#3B3331;">Ini adalah <strong>tautan verifikasi email resmi</strong> untuk pendaftaran akun Anda di <strong>HIPMI CENTRAL Universitas Telkom</strong>. Setelah membuka tautan di bawah, Anda cukup menekan tombol konfirmasi di halaman web — tanpa perlu memasukkan kode OTP secara manual.</p>',
    infoBox,
    '      <div style="margin:14px 0 4px;padding:12px 14px;border-radius:10px;background:#FDF6EC;border:1px solid #E8B577;font-size:12px;line-height:1.6;color:#5A1722;">',
    '        <strong>Batas Waktu 30 Menit:</strong> Harap selesaikan verifikasi email dalam waktu <strong>30 menit</strong> setelah pendaftaran. Jika melewati 30 menit tanpa verifikasi, data pendaftaran akan otomatis dihapus permanen dari database dan Anda perlu mendaftar ulang.',
    "      </div>",
  ]
    .filter(Boolean)
    .join("\n");

  const htmlContent = buildBrandedAuthEmailLayout({
    badgeText: "Verifikasi Alamat Email • Berlaku 30 Menit",
    headingText: "Konfirmasi & Aktifkan Akun HIPMI CENTRAL Anda",
    cabinetName: input.cabinetName,
    hipmiLogoUrl: input.hipmiLogoUrl,
    cabinetLogoUrl: input.cabinetLogoUrl,
    bodyHtml,
    ctaLabel: "Verifikasi Email Sekarang",
    ctaUrl: input.verificationUrl,
    footnoteText:
      "Demi keamanan dan kebersihan database, akun yang belum diverifikasi dalam 30 menit akan dihapus permanen otomatis. Jika Anda tidak merasa mendaftar akun di HIPMI CENTRAL, silakan abaikan email ini.",
  });

  return sendBrevoEmail({
    toEmail: input.toEmail,
    toName: input.recipientName,
    subject: "Verifikasi Email Akun Anda — HIPMI PT Universitas Telkom",
    htmlContent,
  });
}

/**
 * Send branded password reset email via Brevo (2-step safe web confirmation).
 */
export async function sendPasswordResetEmail(
  input: SendPasswordResetEmailInput,
): Promise<{ messageId: string }> {
  const safeName = escapeHtml(input.recipientName.trim() || "Pengguna");

  const bodyHtml = [
    `      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#3B3331;">Halo <strong>${safeName}</strong>,</p>`,
    '      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#3B3331;">Kami menerima permintaan <strong>pengaturan ulang kata sandi (Reset Password)</strong> untuk akun <strong>HIPMI CENTRAL Universitas Telkom</strong> Anda. Klik tombol di bawah untuk membuka halaman konfirmasi dan membuat kata sandi baru.</p>',
  ].join("\n");

  const htmlContent = buildBrandedAuthEmailLayout({
    badgeText: "Reset Kata Sandi",
    headingText: "Atur Ulang Kata Sandi Akun Anda",
    cabinetName: input.cabinetName,
    hipmiLogoUrl: input.hipmiLogoUrl,
    cabinetLogoUrl: input.cabinetLogoUrl,
    bodyHtml,
    ctaLabel: "Atur Ulang Kata Sandi",
    ctaUrl: input.resetUrl,
    footnoteText:
      "Jika Anda tidak pernah meminta pengaturan ulang kata sandi, abaikan email ini. Kata sandi akun Anda tetap aman dan tidak berubah.",
  });

  return sendBrevoEmail({
    toEmail: input.toEmail,
    toName: input.recipientName,
    subject: "Reset Kata Sandi — HIPMI PT Universitas Telkom",
    htmlContent,
  });
}

export interface SendTicketRejectionEmailInput {
  toEmail: string;
  participantName: string;
  eventTitle: string;
  orderCode?: string | null;
  rejectionReason: string;
  rebuyUrl: string;
  cabinetName?: string;
  hipmiLogoUrl?: string | null;
  cabinetLogoUrl?: string | null;
}

/**
 * Notifies a buyer via Brevo when a ticket payment proof is rejected and the reservation is cancelled.
 */
export async function sendTicketRejectionEmail(
  input: SendTicketRejectionEmailInput,
): Promise<{ messageId: string }> {
  const safeName = escapeHtml(input.participantName.trim() || "Peserta");
  const safeEvent = escapeHtml(input.eventTitle.trim() || "Event HIPMI PT");
  const safeReason = escapeHtml(input.rejectionReason.trim());
  const orderLine = input.orderCode
    ? ` (ID Order: <strong style="font-family:monospace;color:#5A1722;">${escapeHtml(input.orderCode)}</strong>)`
    : "";

  const bodyHtml = [
    `      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#3B3331;">Halo <strong>${safeName}</strong>,</p>`,
    `      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#3B3331;">Bukti pembayaran Anda untuk pendaftaran <strong>${safeEvent}</strong>${orderLine} belum dapat disetujui oleh panitia dan data reservasi tersebut telah dibatalkan otomatis.</p>`,
    `      <div style="margin:16px 0;padding:14px 16px;background:#FFF5F6;border:1px solid #F2C9CF;border-radius:12px;font-size:13px;line-height:1.6;color:#7A1D29;"><strong>Alasan Penolakan:</strong><br/>${safeReason}</div>`,
    `      <p style="margin:0;font-size:13px;line-height:1.6;color:#5C524F;">Silakan lakukan pemesanan tiket kembali dari awal dan unggah bukti transfer yang sesuai melalui tombol di bawah ini.</p>`,
  ].join("\n");

  const htmlContent = buildBrandedAuthEmailLayout({
    badgeText: "Pembayaran Ditolak",
    headingText: `Pemesanan ${safeEvent} Dibatalkan`,
    cabinetName: input.cabinetName,
    hipmiLogoUrl: input.hipmiLogoUrl,
    cabinetLogoUrl: input.cabinetLogoUrl,
    bodyHtml,
    ctaLabel: "Beli Tiket Ulang",
    ctaUrl: input.rebuyUrl,
    footnoteText:
      "Kuota tiket dari reservasi yang ditolak telah dikembalikan ke sistem. Abaikan jika Anda sudah melakukan pemesanan baru.",
  });

  return sendBrevoEmail({
    toEmail: input.toEmail,
    toName: input.participantName,
    subject: `Pembayaran Ditolak — ${input.eventTitle} (Beli Ulang Tiket)`,
    htmlContent,
  });
}
