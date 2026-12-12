import { z } from "zod";
import { getAppUrl } from "@/lib/server/env";
import { apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { createSupabaseServerClient } from "@/lib/server/supabase";

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Format email tidak valid")),
});

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request);
    const parsed = forgotPasswordSchema.parse(rawBody);

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.email, {
      redirectTo: `${getAppUrl()}/api/v1/auth/callback?next=/reset-password`,
    });

    if (error) {
      // Anti-enumeration: log internally, still return 200 to caller.
      console.warn("[auth/forgot-password] reset request warning:", error.message);
    }

    return apiOk({ sent: true }, 200);
  } catch (error) {
    return apiError(error);
  }
}
