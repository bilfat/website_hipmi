import { type NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/server/http";
import { loadIssuedTicketPdfRecord } from "@/lib/server/ticket-assets";
import {
  formatEventScheduleWib,
  generateTicketPdfBytes,
} from "@/lib/server/ticket-pdf";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const record = await loadIssuedTicketPdfRecord(token);
    const schedule = formatEventScheduleWib(
      record.scheduleStart,
      record.scheduleEnd,
    );

    const pdfBytes = await generateTicketPdfBytes({
      ticketToken: record.ticketToken,
      cabinetName: record.cabinetName,
      eventTitle: record.eventTitle,
      ticketTypeName: record.ticketTypeName,
      dayLabel: schedule.dayLabel,
      dateLabel: schedule.dateLabel,
      timeLabel: schedule.timeLabel,
      location: record.location,
      participantName: record.participantName,
      participantNim: record.participantNim,
      participantEmail: record.participantEmail,
    });

    const safeFileToken =
      record.ticketToken.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) ||
      "ticket";

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="E-Ticket-${safeFileToken}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
