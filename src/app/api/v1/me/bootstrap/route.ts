import { buildAuthenticatedBootstrapPayload } from "@/lib/server/bootstrap";
import { apiError, apiOk, requireAuth } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const auth = await requireAuth(request);
    const authDoneAt = performance.now();
    const payload = await buildAuthenticatedBootstrapPayload(auth.perms);
    const response = apiOk(payload);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Server-Timing", `auth;dur=${(authDoneAt - startedAt).toFixed(1)}, bootstrap;dur=${(performance.now() - authDoneAt).toFixed(1)}`);
    return response;
  } catch (error) {
    return apiError(error);
  }
}
