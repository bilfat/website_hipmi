import { type NextRequest } from "next/server";
import { apiError } from "@/lib/server/http";
import {
  buildTicketPngResponse,
  resolveIssuedTicketToken,
} from "@/lib/server/ticket-assets";
import { renderTicketBarcodePng } from "@/lib/server/ticket-pdf";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    await enforcePublicRateLimit(req, "ticket-asset-barcode", 30, 60);
    const { token } = await context.params;
    const ticketToken = await resolveIssuedTicketToken(token);
    const pngBuffer = await renderTicketBarcodePng(ticketToken);
    return buildTicketPngResponse(pngBuffer);
  } catch (error) {
    return apiError(error);
  }
}
