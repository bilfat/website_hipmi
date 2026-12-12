import {
  apiError,
  apiOk,
  requireAuth,
} from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertCanReadProject,
  computeProjectClosureReadiness,
  fetchProjectOrThrow,
  mapProjectRow,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const project = await fetchProjectOrThrow(admin, id);
    assertCanReadProject(auth.perms, project);

    const readiness = await computeProjectClosureReadiness(admin, project.id);
    return apiOk({
      project: mapProjectRow(project),
      ...readiness,
    });
  } catch (error) {
    return apiError(error);
  }
}
