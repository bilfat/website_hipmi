import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getSupabaseServiceEnv } from "@/lib/server/env";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  issueTicketClaimToken,
  TICKET_CLAIM_COOKIE_MAX_AGE,
  TICKET_CLAIM_COOKIE_NAME,
} from "@/lib/server/ticket-claim-access";

export const dynamic = "force-dynamic";

const verifyOtpSchema = z
  .object({
    nim: z.string().trim().min(3).max(40),
    otp: z.string().trim().regex(/^\d{6}$/, "Kode OTP harus 6 digit angka"),
  })
  .strict();

function escapeLikeExact(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "ticket-otp-verify", 10, 600);
    const parsed = verifyOtpSchema.parse(await parseJsonBody(request));
    const nimClean = parsed.nim.trim();

    const admin = createSupabaseAdminClient();
    const { data: otpRow, error } = await admin
      .from("public_ticket_otps")
      .select("id, nim, otp_hash, expires_at, verified_at, attempt_count")
      .ilike("nim", escapeLikeExact(nimClean))
      .is("verified_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !otpRow) {
      throw new ApiError(
        400,
        "Kode OTP tidak ditemukan atau sudah kedaluwarsa. Silakan minta kode baru.",
        "INVALID_OTP",
      );
    }

    const row = otpRow as {
      id: string;
      nim: string;
      otp_hash: string;
      expires_at: string;
      attempt_count: number;
    };

    if (new Date(row.expires_at).getTime() <= Date.now()) {
      throw new ApiError(
        400,
        "Kode OTP sudah kedaluwarsa. Silakan kirim ulang kode OTP.",
        "OTP_EXPIRED",
      );
    }

    if (row.attempt_count >= 5) {
      throw new ApiError(
        429,
        "Terlalu banyak percobaan OTP salah. Silakan minta kode OTP baru.",
        "OTP_MAX_ATTEMPTS",
      );
    }

    const expectedHash = createHmac("sha256", getSupabaseServiceEnv().serviceRoleKey)
      .update(`hipmi:ticket-otp:v1:${nimClean.toLowerCase()}:${parsed.otp}`)
      .digest("hex");

    const a = Buffer.from(row.otp_hash, "hex");
    const b = Buffer.from(expectedHash, "hex");
    const matches = a.length === b.length && timingSafeEqual(a, b);

    if (!matches) {
      await admin
        .from("public_ticket_otps")
        .update({ attempt_count: row.attempt_count + 1 })
        .eq("id", row.id);
      throw new ApiError(400, "Kode OTP tidak sesuai.", "INVALID_OTP");
    }

    await admin
      .from("public_ticket_otps")
      .update({ verified_at: new Date().toISOString() })
      .eq("id", row.id);

    const response = apiOk({ verified: true });
    response.headers.set("Cache-Control", "private, no-store");
    response.cookies.set({
      name: TICKET_CLAIM_COOKIE_NAME,
      value: issueTicketClaimToken(nimClean),
      httpOnly: true,
      secure: new URL(request.url).protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: TICKET_CLAIM_COOKIE_MAX_AGE,
    });
    return response;
  } catch (error) {
    return apiError(error);
  }
}
