import { fetchMappedUserProfile } from "@/lib/server/bootstrap";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const profile = await fetchMappedUserProfile(auth.userId);

    if (!profile) {
      throw new ApiError(404, "Profil pengguna tidak ditemukan", "NOT_FOUND");
    }

    return apiOk({
      profile,
      permissions: auth.perms,
    });
  } catch (error) {
    return apiError(error);
  }
}
