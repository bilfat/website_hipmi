import { buildAuthenticatedBootstrapPayload } from "@/lib/server/bootstrap";
import { apiError, apiOk, requireAuth } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const payload = await buildAuthenticatedBootstrapPayload(auth.perms);
    const response = apiOk(payload);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
