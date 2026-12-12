import { type NextRequest } from "next/server";
import { apiError } from "@/lib/server/http";
import {
  buildTicketPngResponse,
  resolveIssuedTicketToken,
} from "@/lib/server/ticket-assets";
import { renderTicketBarcodePng } from "@/lib/server/ticket-pdf";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const ticketToken = await resolveIssuedTicketToken(token);
    const pngBuffer = await renderTicketBarcodePng(ticketToken);
    return buildTicketPngResponse(pngBuffer);
  } catch (error) {
    return apiError(error);
  }
}
