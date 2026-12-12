import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import {
  canAccessPrivateObjectKey,
  createPresignedDownloadUrl,
  needsPrivateObjectOwnership,
  resolvePrivateObjectOwnership,
  sanitizePrivateObjectKey,
} from "@/lib/server/r2";
import { hasScopedPrivateObjectReference } from "@/lib/server/private-object-reference";
import { createSupabaseServerClient } from "@/lib/server/supabase";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const rawKey = searchParams.get("key") ?? "";
    const sanitizedKey = sanitizePrivateObjectKey(rawKey);

    const ownership = needsPrivateObjectOwnership(auth.perms, sanitizedKey)
      ? await resolvePrivateObjectOwnership(sanitizedKey)
      : undefined;

    if (!canAccessPrivateObjectKey(auth.perms, sanitizedKey, ownership)) {
      throw new ApiError(
        403,
        "FORBIDDEN: You do not have permission to access this private object",
        "FORBIDDEN",
      );
    }

    const db = await createSupabaseServerClient();
    if (!(await hasScopedPrivateObjectReference(db, sanitizedKey))) {
      throw new ApiError(404, "Berkas tidak ditemukan atau tidak dapat diakses", "NOT_FOUND");
    }

    const result = await createPresignedDownloadUrl(sanitizedKey);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
