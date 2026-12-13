import { z } from "zod";
import { apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const markReadSchema = z
  .object({
    id: z.string().uuid().optional(),
    all: z.boolean().optional(),
    is_read: z.boolean().optional(),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    const parsed = markReadSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const nextRead = parsed.is_read ?? true;

    if (parsed.all) {
      await admin
        .from("notifications")
        .update({ is_read: nextRead })
        .eq("user_id", auth.userId)
        .eq("is_read", !nextRead);
      return apiOk({ updated: "all", is_read: nextRead });
    }

    if (parsed.id) {
      await admin
        .from("notifications")
        .update({ is_read: nextRead })
        .eq("id", parsed.id)
        .eq("user_id", auth.userId);
      return apiOk({ updated: parsed.id, is_read: nextRead });
    }

    return apiOk({ updated: null });
  } catch (error) {
    return apiError(error);
  }
}
