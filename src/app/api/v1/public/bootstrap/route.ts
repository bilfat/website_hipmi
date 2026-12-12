import { buildPublicBootstrapPayload } from "@/lib/server/bootstrap";
import { apiError, apiOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await buildPublicBootstrapPayload();
    const response = apiOk(payload);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
