import { z } from "zod";
import {
  buildPasswordResetConfirmUrl,
  loadActiveCabinetEmailBranding,
} from "@/lib/server/auth-email";
import { sendPasswordResetEmail } from "@/lib/server/brevo";
import { apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Format email tidak valid")),
});

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "auth-forgot-password", 5, 600);
    const rawBody = await parseJsonBody(request);
    const parsed = forgotPasswordSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("name, email")
      .ilike("email", parsed.email.replace(/[\\%_]/g, "\\$&"))
      .limit(1)
      .maybeSingle();

    const prof = profile as { name?: string | null; email?: string | null } | null;

    const { data, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: parsed.email,
    });

    if (error) {
      // Anti-enumeration: log internally, still return 200 to caller.
      console.warn("[auth/forgot-password] reset request warning:", error.message);
    } else if (data?.properties?.hashed_token) {
      const branding = await loadActiveCabinetEmailBranding(request);
      const resetUrl = buildPasswordResetConfirmUrl({
        tokenHash: data.properties.hashed_token,
        email: parsed.email,
        request,
      });

      try {
        await sendPasswordResetEmail({
          toEmail: parsed.email,
          recipientName: prof?.name?.trim() || "Pengguna HIPMI CENTRAL",
          cabinetName: branding.cabinetName,
          hipmiLogoUrl: branding.hipmiLogoUrl,
          cabinetLogoUrl: branding.cabinetLogoUrl,
          resetUrl,
        });
      } catch (mailError) {
        console.error(
          "[auth/forgot-password] Failed to send Brevo reset email:",
          mailError,
        );
      }
    }

    return apiOk({ sent: true }, 200);
  } catch (error) {
    return apiError(error);
  }
}
