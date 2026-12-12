import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import {
  canAccessPrivateObjectKey,
  createPresignedDownloadUrl,
  sanitizePrivateObjectKey,
} from "@/lib/server/r2";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const rawKey = searchParams.get("key") ?? "";
    const sanitizedKey = sanitizePrivateObjectKey(rawKey);

    if (!canAccessPrivateObjectKey(auth.perms, sanitizedKey)) {
      throw new ApiError(
        403,
        "FORBIDDEN: You do not have permission to access this private object",
        "FORBIDDEN",
      );
    }

    const result = await createPresignedDownloadUrl(sanitizedKey);
    return apiOk(result);
  } catch (error) {
    return apiError(error);
  }
}
