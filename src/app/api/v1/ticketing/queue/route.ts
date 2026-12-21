import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const eventIdSchema = z.string().uuid();
const joinSchema = z.object({ event_id: eventIdSchema }).strict();

/**
 * Ticket waiting room has been disabled so buyers proceed straight to
 * registration. Returning "admitted" keeps any cached older client bundle
 * working seamlessly without hitting rate-limit or queue stalls.
 */
export async function POST(request: Request) {
  try {
    joinSchema.parse(await parseJsonBody(request));
    const response = apiOk({
      status: "admitted",
      reservation_id: null,
      queue_number: 0,
      poll_after_ms: 10_000,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}

export async function GET(request: Request) {
  try {
    eventIdSchema.parse(new URL(request.url).searchParams.get("event_id"));
    const response = apiOk({
      status: "admitted",
      queue_number: 0,
      reservation_id: null,
      lease_until: null,
      poll_after_ms: 10_000,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
