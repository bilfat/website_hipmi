import { z } from "zod";
import { apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const markReadSchema = z
  .object({
    id: z.string().uuid().optional(),
    all: z.boolean().optional(),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    const parsed = markReadSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();

    if (parsed.all) {
      await admin
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", auth.userId)
        .eq("is_read", false);
      return apiOk({ updated: "all" });
    }

    if (parsed.id) {
      await admin
        .from("notifications")
        .update({ is_read: true })
        .eq("id", parsed.id)
        .eq("user_id", auth.userId);
      return apiOk({ updated: parsed.id });
    }

    return apiOk({ updated: null });
  } catch (error) {
    return apiError(error);
  }
}
