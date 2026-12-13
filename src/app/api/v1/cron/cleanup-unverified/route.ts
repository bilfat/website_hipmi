import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  UNVERIFIED_ACCOUNT_TTL_MINUTES,
  purgeExpiredUnverifiedAccounts,
} from "@/lib/server/unverified-cleanup";

export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: Request): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization")?.trim();

  if (configuredSecret) {
    return authHeader === `Bearer ${configuredSecret}`;
  }

  // Without CRON_SECRET, allow Vercel's signed internal cron header in deployed environments
  return request.headers.get("x-vercel-cron") === "1";
}

export async function GET(request: Request) {
  try {
    if (!isAuthorizedCronRequest(request)) {
      throw new ApiError(401, "Unauthorized cron trigger", "UNAUTHORIZED");
    }

    const admin = createSupabaseAdminClient();
    const purgedCount = await purgeExpiredUnverifiedAccounts(admin);

    return apiOk({
      purgedCount,
      ttlMinutes: UNVERIFIED_ACCOUNT_TTL_MINUTES,
      executedAt: new Date().toISOString(),
    });
  } catch (error) {
    return apiError(error);
  }
}
