import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/v1/ticketing/queue/route";

const eventId = "a1b2c3d4-0000-4000-8000-000000000001";

describe("ticket queue route (bypassed)", () => {
  it("immediately admits POST requests for compatibility with cached clients", async () => {
    const response = await POST(
      new Request("https://example.test/api/v1/ticketing/queue", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event_id: eventId }),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { status: "admitted" },
    });
  });

  it("immediately admits GET requests", async () => {
    const response = await GET(
      new Request(`https://example.test/api/v1/ticketing/queue?event_id=${eventId}`),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { status: "admitted" },
    });
  });
});
