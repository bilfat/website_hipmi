import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const UNVERIFIED_ACCOUNT_TTL_MINUTES = 30;
export const UNVERIFIED_ACCOUNT_TTL_MS = UNVERIFIED_ACCOUNT_TTL_MINUTES * 60 * 1000;

export function isUnverifiedAccountExpired(params: {
  createdAt?: string | null;
  emailConfirmedAt?: string | null;
  accountStatus?: string | null;
  nowMs?: number;
}): boolean {
  if (params.emailConfirmedAt) {
    return false;
  }
  if (params.accountStatus && params.accountStatus !== "verification_pending") {
    return false;
  }
  if (!params.createdAt) {
    return false;
  }
  const createdMs = Date.parse(params.createdAt);
  if (!Number.isFinite(createdMs)) {
    return false;
  }
  const nowMs = params.nowMs ?? Date.now();
  return nowMs - createdMs >= UNVERIFIED_ACCOUNT_TTL_MS;
}

/**
 * Permanently deletes a single expired unverified user from auth.users + profiles
 * and resets any pre-linked cadre_registry entry.
 */
export async function purgeExpiredUnverifiedAccountById(
  admin: SupabaseClient,
  userId: string,
): Promise<boolean> {
  try {
    await admin
      .from("cadre_registry")
      .update({ matched_profile_id: null })
      .eq("matched_profile_id", userId);
  } catch {
    // ignore non-fatal pre-unlink error
  }

  try {
    const activityTable = admin.from("activity_logs") as unknown as {
      delete?: () => {
        eq: (
          col: string,
          val: unknown,
        ) => {
          in: (col: string, vals: unknown[]) => Promise<unknown>;
        };
      };
    };
    if (typeof activityTable.delete === "function") {
      await activityTable
        .delete()
        .eq("actor_user_id", userId)
        .in("action", ["mendaftarkan akun baru", "REGISTRASI_AKUN"]);
    }
  } catch {
    // ignore non-fatal activity log cleanup error
  }

  const adminAuth = admin.auth?.admin as
    | {
        deleteUser?: (
          id: string,
          shouldSoftDelete?: boolean,
        ) => Promise<{ error?: { message?: string } | null }>;
      }
    | undefined;

  if (typeof adminAuth?.deleteUser === "function") {
    const { error } = await adminAuth.deleteUser(userId, false);
    if (!error) {
      return true;
    }
  }

  // Fallback if auth user row is already missing
  const profileTable = admin.from("profiles") as unknown as {
    delete?: () => {
      eq: (
        col: string,
        val: unknown,
      ) => {
        eq: (col: string, val: unknown) => Promise<{ error?: unknown }>;
      };
    };
  };
  if (typeof profileTable.delete === "function") {
    const { error } = await profileTable
      .delete()
      .eq("id", userId)
      .eq("account_status", "verification_pending");
    if (!error) {
      return true;
    }
  }

  return false;
}

/**
 * Purges all accounts whose email was never verified within 30 minutes of registration.
 * Uses the atomic Postgres SECURITY DEFINER RPC when deployed, with a safe Admin API fallback.
 */
export async function purgeExpiredUnverifiedAccounts(
  adminClient?: SupabaseClient,
): Promise<number> {
  const admin = adminClient ?? createSupabaseAdminClient();

  try {
    const rpcFn = (
      admin as unknown as {
        rpc?: (
          fn: string,
          args?: Record<string, unknown>,
        ) => Promise<{ data: unknown; error: unknown }>;
      }
    ).rpc;

    if (typeof rpcFn === "function") {
      const { data, error } = await rpcFn.call(
        admin,
        "purge_expired_unverified_accounts",
        { p_ttl_minutes: UNVERIFIED_ACCOUNT_TTL_MINUTES },
      );
      if (!error && typeof data === "number" && Number.isFinite(data)) {
        return data;
      }
    }
  } catch (err) {
    console.warn("[unverified-cleanup] RPC failed, using Admin fallback:", err);
  }

  const cutoffIso = new Date(Date.now() - UNVERIFIED_ACCOUNT_TTL_MS).toISOString();

  try {
    const baseQuery = admin
      .from("profiles")
      .select("id, created_at, account_status")
      .eq("account_status", "verification_pending")
      .eq("is_system_admin", false) as unknown as {
      lt?: (
        col: string,
        val: string,
      ) => Promise<{
        data?: Array<{
          id?: string;
          created_at?: string | null;
          account_status?: string | null;
        }> | null;
        error?: unknown;
      }>;
    };

    if (typeof baseQuery.lt !== "function") {
      return 0;
    }

    const { data: candidates, error } = await baseQuery.lt("created_at", cutoffIso);
    if (error || !Array.isArray(candidates) || candidates.length === 0) {
      return 0;
    }

    const adminAuth = admin.auth?.admin as
      | {
          getUserById?: (id: string) => Promise<{
            data?: {
              user?: {
                id?: string;
                created_at?: string | null;
                email_confirmed_at?: string | null;
              } | null;
            } | null;
          }>;
        }
      | undefined;

    let deleted = 0;
    for (const row of candidates) {
      if (!row?.id) continue;

      let emailConfirmedAt: string | null = null;
      if (typeof adminAuth?.getUserById === "function") {
        const userRes = await adminAuth.getUserById(row.id);
        emailConfirmedAt = userRes?.data?.user?.email_confirmed_at ?? null;
      }

      if (
        !isUnverifiedAccountExpired({
          createdAt: row.created_at ?? null,
          emailConfirmedAt,
          accountStatus: row.account_status ?? null,
        })
      ) {
        continue;
      }

      if (await purgeExpiredUnverifiedAccountById(admin, row.id)) {
        deleted += 1;
      }
    }

    return deleted;
  } catch (err) {
    console.warn("[unverified-cleanup] Fallback purge warning:", err);
    return 0;
  }
}

/**
 * Best-effort wrapper so transient cleanup failures never block auth UX unexpectedly.
 */
export async function safePurgeExpiredUnverifiedAccounts(
  adminClient?: SupabaseClient,
): Promise<number> {
  try {
    return await purgeExpiredUnverifiedAccounts(adminClient);
  } catch (err) {
    console.warn("[unverified-cleanup] Safe purge error:", err);
    return 0;
  }
}
