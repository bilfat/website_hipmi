import { createHmac } from "node:crypto";
import { ApiError } from "./permissions";
import { getSupabaseServiceEnv } from "./env";
import { createSupabaseAdminClient } from "./supabase";

function requestSource(request: Request): string {
  const headers = request.headers;
  const forwarded = headers.get("cf-connecting-ip") ||
    headers.get("x-vercel-forwarded-for");
  const ip = forwarded?.split(",", 1)[0]?.trim();
  return ip && ip.length <= 64 ? ip : "unknown-client-ip";
}

/** Count anonymous requests atomically in Postgres, without storing raw IPs. */
export async function enforcePublicRateLimit(
  request: Request,
  action: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const keyHash = createHmac("sha256", getSupabaseServiceEnv().serviceRoleKey)
    .update(`hipmi:rate:v1:${action}:${requestSource(request)}`)
    .digest("hex");
  const { data, error } = await createSupabaseAdminClient().rpc("consume_api_rate_limit", {
    p_key_hash: keyHash,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    throw new ApiError(503, "Pembatasan permintaan belum tersedia", "RATE_LIMIT_UNAVAILABLE");
  }
  if (data !== true) {
    throw new ApiError(429, "Terlalu banyak permintaan. Coba lagi nanti.", "RATE_LIMITED");
  }
}
