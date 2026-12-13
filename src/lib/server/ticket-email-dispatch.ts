import { loadActiveCabinetEmailBranding } from "@/lib/server/auth-email";
import { sendIssuedTicketEmail } from "@/lib/server/brevo";
import { getAppUrl } from "@/lib/server/env";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { loadIssuedTicketPdfRecord } from "@/lib/server/ticket-assets";
import { generateTicketPdfBytes } from "@/lib/server/ticket-pdf";

/**
 * Generates the official E-Ticket PDF (`EVENT HIPMI PT TELKOM` / `Kabinet <name>`)
 * and sends the branded Brevo email with QR/Barcode image URLs and PDF attachment.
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

    const pdfBytes = await generateTicketPdfBytes(record);
    const appUrl = getAppUrl(request).replace(/\/+$/, "");
    const branding = await loadActiveCabinetEmailBranding(request);
    const encodedToken = encodeURIComponent(record.ticketToken);
    const startDate = new Date(record.scheduleStart);
    const dayLabel = Number.isNaN(startDate.getTime())
      ? undefined
      : startDate.toLocaleDateString("id-ID", { weekday: "long", timeZone: "Asia/Jakarta" });
    const dateLabel = Number.isNaN(startDate.getTime())
      ? undefined
      : startDate.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "Asia/Jakarta",
        });
    const timeLabel = Number.isNaN(startDate.getTime())
      ? undefined
      : `${startDate.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta",
        })} WIB`;

    await sendIssuedTicketEmail({
      toEmail: record.participantEmail,
      participantName: record.participantName,
      eventTitle: record.eventTitle,
      cabinetName: record.cabinetName ?? branding.cabinetName,
      hipmiLogoUrl: branding.hipmiLogoUrl,
      cabinetLogoUrl: branding.cabinetLogoUrl,
      ticketToken: record.ticketToken,
      ticketTypeName: record.ticketTypeName ?? undefined,
      participantNim: record.participantNim,
      scheduleLabel: [dayLabel, dateLabel, timeLabel].filter(Boolean).join(", ") || record.scheduleStart,
      dayLabel,
      dateLabel,
      timeLabel,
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
