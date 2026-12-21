import { loadActiveCabinetEmailBranding } from "@/lib/server/auth-email";
import { sendIssuedTicketEmail } from "@/lib/server/brevo";
import { getAppUrl } from "@/lib/server/env";
import { loadIssuedTicketPdfRecord } from "@/lib/server/ticket-assets";
import {
  formatEventScheduleWib,
  generateTicketPdfBytes,
} from "@/lib/server/ticket-pdf";

function isLoopbackOrigin(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "[::1]"
  );
}

function toAbsolutePublicUrl(
  rawUrl: string | null | undefined,
  appUrl: string,
): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      if (isLoopbackOrigin(parsed.hostname)) {
        return `${appUrl}${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      return trimmed;
    } catch {
      return null;
    }
  }
  if (trimmed.startsWith("/")) {
    return `${appUrl}${trimmed}`;
  }
  return null;
}

function sanitizeExternalActionUrl(rawUrl: string | null | undefined): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return undefined;
  try {
    const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      isLoopbackOrigin(parsed.hostname)
    ) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Generates the official E-Ticket PDF (`EVENT HIPMI PT TELKOM` / `Kabinet <name>`)
 * and sends the branded Brevo email with triple logos, poster banner, WA group CTA,
 * QR/Barcode image URLs, and PDF attachment.
 */
export async function dispatchIssuedTicketEmail(
  ticketToken: string,
  request?: Request,
): Promise<{ status: "sent" | "failed"; error: string | null }> {
  try {
    const record = await loadIssuedTicketPdfRecord(ticketToken);
    if (!record) {
      return { status: "failed", error: "Record tiket tidak ditemukan" };
    }

    const schedule = formatEventScheduleWib(
      record.scheduleStart,
      record.scheduleEnd,
    );
    const pdfBytes = await generateTicketPdfBytes({
      ...record,
      dayLabel: schedule.dayLabel,
      dateLabel: schedule.dateLabel,
      timeLabel: schedule.timeLabel,
    });
    const appUrl = getAppUrl(request).replace(/\/+$/, "");
    const branding = await loadActiveCabinetEmailBranding(request);
    const encodedToken = encodeURIComponent(record.ticketToken);
    const resolvedCabinetLogo =
      toAbsolutePublicUrl(record.cabinetLogoUrl, appUrl) ||
      branding.cabinetLogoUrl;
    const resolvedProjectLogo = toAbsolutePublicUrl(record.projectLogoUrl, appUrl);
    const resolvedPosterUrl = toAbsolutePublicUrl(record.posterUrl, appUrl);

    await sendIssuedTicketEmail({
      toEmail: record.participantEmail,
      participantName: record.participantName,
      eventTitle: record.eventTitle,
      cabinetName: record.cabinetName ?? branding.cabinetName,
      hipmiLogoUrl: branding.hipmiLogoUrl,
      cabinetLogoUrl: resolvedCabinetLogo,
      projectLogoUrl: resolvedProjectLogo,
      projectName: record.projectName ?? undefined,
      posterUrl: resolvedPosterUrl,
      ticketToken: record.ticketToken,
      orderCode: record.orderCode ?? undefined,
      ticketTypeName: record.ticketTypeName ?? undefined,
      participantNim: record.participantNim,
      faculty: record.faculty ?? undefined,
      studyProgram: record.studyProgram ?? undefined,
      whatsappGroupUrl: sanitizeExternalActionUrl(record.whatsappGroupUrl),
      scheduleLabel: schedule.combinedLabel,
      dayLabel: schedule.dayLabel,
      dateLabel: schedule.dateLabel,
      timeLabel: schedule.timeLabel,
      location: record.location,
      ticketUrl: `${appUrl}/tiket/${encodedToken}`,
      qrImageUrl: `${appUrl}/api/v1/ticketing/tickets/${encodedToken}/qr`,
      barcodeImageUrl: `${appUrl}/api/v1/ticketing/tickets/${encodedToken}/barcode`,
      pdfDownloadUrl: `${appUrl}/api/v1/ticketing/tickets/${encodedToken}/pdf`,
      pdfBase64: Buffer.from(pdfBytes).toString("base64"),
    });

    return { status: "sent", error: null };
  } catch (err) {
    return {
      status: "failed",
      error: err instanceof Error ? err.message : "Gagal mengirim e-tiket via email",
    };
  }
}
