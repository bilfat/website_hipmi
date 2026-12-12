import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { createSupabaseServerClient } from "@/lib/server/supabase";

export async function POST() {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw new ApiError(500, "Gagal mengakhiri sesi", "LOGOUT_FAILED");
    }

    return apiOk({ loggedOut: true });
  } catch (error) {
    return apiError(error);
  }
}
