import {
  computeCabinetArchiveReadiness,
  fetchCabinetOrThrow,
  requireSystemAdmin,
} from "@/lib/server/admin-domain";
import { apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const cabinet = await fetchCabinetOrThrow(admin, id);

    const readiness = await computeCabinetArchiveReadiness(admin, cabinet);
    return apiOk(readiness);
  } catch (error) {
    return apiError(error);
  }
}
