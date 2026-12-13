import { z } from "zod";
import {
  buildEmailVerificationConfirmUrl,
  loadActiveCabinetEmailBranding,
} from "@/lib/server/auth-email";
import { sendAccountVerificationEmail } from "@/lib/server/brevo";
import { apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  isUnverifiedAccountExpired,
  purgeExpiredUnverifiedAccountById,
  safePurgeExpiredUnverifiedAccounts,
} from "@/lib/server/unverified-cleanup";

export const dynamic = "force-dynamic";

const resendSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email("Format email tidak valid")),
  })
  .strict();

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "auth-resend-verification", 5, 600);
    const rawBody = await parseJsonBody(request);
    const parsed = resendSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    await safePurgeExpiredUnverifiedAccounts(admin);
    const { data: profile } = await admin
      .from("profiles")
      .select("id, name, email, nim, account_status, created_at")
      .ilike("email", parsed.email.replace(/[\\%_]/g, "\\$&"))
      .limit(1)
      .maybeSingle();

    const prof = profile as {
      id: string;
      name: string;
      email: string;
      nim: string | null;
      account_status: string;
      created_at?: string | null;
    } | null;

    // Anti-enumeration: only send if pending verification and still inside the 30-min TTL.
    if (prof && prof.account_status === "verification_pending") {
      if (
        isUnverifiedAccountExpired({
          createdAt: prof.created_at ?? null,
          emailConfirmedAt: null,
          accountStatus: prof.account_status,
        })
      ) {
        await purgeExpiredUnverifiedAccountById(admin, prof.id);
        return apiOk({ sent: true }, 200);
      }

      const { data, error } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: prof.email,
      });

      const hashedToken = data?.properties?.hashed_token;
      if (!error && hashedToken) {
        const branding = await loadActiveCabinetEmailBranding(request);
        const verificationUrl = buildEmailVerificationConfirmUrl({
          tokenHash: hashedToken,
          type: "magiclink",
          email: prof.email,
          request,
        });

        try {
          await sendAccountVerificationEmail({
            toEmail: prof.email,
            recipientName: prof.name,
            nim: prof.nim,
            cabinetName: branding.cabinetName,
            hipmiLogoUrl: branding.hipmiLogoUrl,
            cabinetLogoUrl: branding.cabinetLogoUrl,
            verificationUrl,
          });
        } catch (mailError) {
          console.error(
            "[auth/resend-verification] Failed to dispatch Brevo email:",
            mailError,
          );
        }
      } else if (error) {
        console.warn(
          "[auth/resend-verification] generateLink warning:",
          error.message,
        );
      }
    }

    return apiOk({ sent: true }, 200);
  } catch (error) {
    return apiError(error);
  }
}
