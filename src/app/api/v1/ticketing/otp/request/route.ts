import { createHmac, randomInt } from "node:crypto";
import { z } from "zod";
import { loadActiveCabinetEmailBranding } from "@/lib/server/auth-email";
import { sendTicketOtpEmail } from "@/lib/server/brevo";
import { getSupabaseServiceEnv } from "@/lib/server/env";
import { apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const requestOtpSchema = z
  .object({
    nim: z.string().trim().min(3, "NIM minimal 3 karakter").max(40),
  })
  .strict();

function escapeLikeExact(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "ticket-otp-request", 5, 600);
    const parsed = requestOtpSchema.parse(await parseJsonBody(request));
    const nimClean = parsed.nim.trim();

    const admin = createSupabaseAdminClient();
    const { data: reservations } = await admin
      .from("ticket_reservations")
      .select("participant_email")
      .ilike("participant_nim", escapeLikeExact(nimClean))
      .order("created_at", { ascending: false })
      .limit(1);

    let targetEmail =
      (reservations as Array<{ participant_email?: string }> | null)?.[0]?.participant_email ?? null;

    if (!targetEmail) {
      const { data: tickets } = await admin
        .from("issued_tickets")
        .select("participant_email")
        .ilike("participant_nim", escapeLikeExact(nimClean))
        .order("issued_at", { ascending: false })
        .limit(1);
      targetEmail =
        (tickets as Array<{ participant_email?: string }> | null)?.[0]?.participant_email ?? null;
    }

    // Anti-enumeration: always return 200 even if NIM has no tickets.
    if (targetEmail) {
      const otpCode = String(randomInt(100000, 1000000));
      const otpHash = createHmac("sha256", getSupabaseServiceEnv().serviceRoleKey)
        .update(`hipmi:ticket-otp:v1:${nimClean.toLowerCase()}:${otpCode}`)
        .digest("hex");

      const expiresMinutes = 10;
      const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000).toISOString();

      await admin.from("public_ticket_otps").insert({
        nim: nimClean,
        target_email: targetEmail,
        otp_hash: otpHash,
        expires_at: expiresAt,
      });

      try {
        const branding = await loadActiveCabinetEmailBranding(request);
        await sendTicketOtpEmail({
          toEmail: targetEmail,
          nim: nimClean,
          otpCode,
          expiresMinutes,
          cabinetName: branding.cabinetName,
          hipmiLogoUrl: branding.hipmiLogoUrl,
          cabinetLogoUrl: branding.cabinetLogoUrl,
        });
      } catch (mailError) {
        console.error("[ticketing/otp/request] Failed to send OTP via Brevo:", mailError);
      }
    }

    return apiOk({ sent: true }, 200);
  } catch (error) {
    return apiError(error);
  }
}
