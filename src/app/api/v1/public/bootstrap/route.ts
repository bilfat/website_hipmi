import { buildPublicBootstrapPayload } from "@/lib/server/bootstrap";
import { apiError, apiOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = performance.now();
  try {
    const payload = await buildPublicBootstrapPayload();
    const response = apiOk(payload);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Server-Timing", `bootstrap;dur=${(performance.now() - startedAt).toFixed(1)}`);
    return response;
  } catch (error) {
    return apiError(error);
  }
}
