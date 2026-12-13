import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  UNVERIFIED_ACCOUNT_TTL_MINUTES,
  isUnverifiedAccountExpired,
  purgeExpiredUnverifiedAccountById,
  purgeExpiredUnverifiedAccounts,
} from "@/lib/server/unverified-cleanup";
import { buildEmailVerificationConfirmUrl, loadActiveCabinetEmailBranding } from "@/lib/server/auth-email";
import { GET as cronCleanupHandler } from "@/app/api/v1/cron/cleanup-unverified/route";

describe("30-minute unverified account auto-purge & deployment email URLs", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("correctly evaluates 30-minute expiration window", () => {
    const now = Date.UTC(2026, 11, 13, 12, 35, 0);
    const created31MinAgo = new Date(now - 31 * 60 * 1000).toISOString();
    const created10MinAgo = new Date(now - 10 * 60 * 1000).toISOString();

    expect(UNVERIFIED_ACCOUNT_TTL_MINUTES).toBe(30);
    expect(
      isUnverifiedAccountExpired({
        createdAt: created31MinAgo,
        emailConfirmedAt: null,
        accountStatus: "verification_pending",
        nowMs: now,
      }),
    ).toBe(true);

    expect(
      isUnverifiedAccountExpired({
        createdAt: created10MinAgo,
        emailConfirmedAt: null,
        accountStatus: "verification_pending",
        nowMs: now,
      }),
    ).toBe(false);

    // Already confirmed or active must never be marked expired
    expect(
      isUnverifiedAccountExpired({
        createdAt: created31MinAgo,
        emailConfirmedAt: new Date(now - 29 * 60 * 1000).toISOString(),
        accountStatus: "active",
        nowMs: now,
      }),
    ).toBe(false);

    expect(
      isUnverifiedAccountExpired({
        createdAt: created31MinAgo,
        emailConfirmedAt: null,
        accountStatus: "active",
        nowMs: now,
      }),
    ).toBe(false);
  });

  it("purgeExpiredUnverifiedAccounts uses atomic Postgres RPC when available", async () => {
    const rpc = vi.fn(async () => ({ data: 3, error: null }));
    const adminMock = { rpc } as unknown as SupabaseClient;

    const deleted = await purgeExpiredUnverifiedAccounts(adminMock);

    expect(deleted).toBe(3);
    expect(rpc).toHaveBeenCalledWith("purge_expired_unverified_accounts", {
      p_ttl_minutes: 30,
    });
  });

  it("purgeExpiredUnverifiedAccounts falls back to Admin API purge cleanly when RPC is unavailable", async () => {
    const staleDate = new Date(Date.now() - 40 * 60 * 1000).toISOString();
    const deleteUser = vi.fn(async () => ({ error: null }));
    const getUserById = vi.fn(async () => ({
      data: {
        user: {
          id: "stale-user-1",
          created_at: staleDate,
          email_confirmed_at: null,
        },
      },
    }));
    const cadreUpdateEq = vi.fn(async () => ({ error: null }));
    const activityDeleteIn = vi.fn(async () => ({ error: null }));

    const adminMock = {
      rpc: vi.fn(async () => ({ data: null, error: { message: "rpc unavailable" } })),
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  lt: async () => ({
                    data: [
                      {
                        id: "stale-user-1",
                        created_at: staleDate,
                        account_status: "verification_pending",
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "cadre_registry") {
          return {
            update: () => ({ eq: cadreUpdateEq }),
          };
        }
        if (table === "activity_logs") {
          return {
            delete: () => ({
              eq: () => ({ in: activityDeleteIn }),
            }),
          };
        }
        return {};
      }),
      auth: {
        admin: {
          getUserById,
          deleteUser,
        },
      },
    } as unknown as SupabaseClient;

    const deleted = await purgeExpiredUnverifiedAccounts(adminMock);
    expect(deleted).toBe(1);
    expect(cadreUpdateEq).toHaveBeenCalledWith("matched_profile_id", "stale-user-1");
    expect(deleteUser).toHaveBeenCalledWith("stale-user-1", false);
  });

  it("purgeExpiredUnverifiedAccountById cleans cadre link & deletes auth user permanently", async () => {
    const deleteUser = vi.fn(async () => ({ error: null }));
    const updateEq = vi.fn(async () => ({ error: null }));

    const adminMock = {
      from: vi.fn((table: string) => {
        if (table === "cadre_registry") {
          return { update: () => ({ eq: updateEq }) };
        }
        return { delete: () => ({ eq: () => ({ in: async () => ({ error: null }) }) }) };
      }),
      auth: { admin: { deleteUser } },
    } as unknown as SupabaseClient;

    const ok = await purgeExpiredUnverifiedAccountById(adminMock, "uid-expired-9");
    expect(ok).toBe(true);
    expect(updateEq).toHaveBeenCalledWith("matched_profile_id", "uid-expired-9");
    expect(deleteUser).toHaveBeenCalledWith("uid-expired-9", false);
  });

  it("buildEmailVerificationConfirmUrl and branding use live deployed Request host instead of localhost", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const vercelReq = new Request("http://internal/api/v1/auth/register", {
      headers: {
        "x-forwarded-host": "hipmi-telkom.vercel.app",
        "x-forwarded-proto": "https",
      },
    });

    const url = buildEmailVerificationConfirmUrl({
      tokenHash: "tok123",
      type: "signup",
      email: "kader@gmail.com",
      request: vercelReq,
    });
    const branding = await loadActiveCabinetEmailBranding(vercelReq);

    expect(url).toBe(
      "https://hipmi-telkom.vercel.app/verifikasi-email/konfirmasi?token_hash=tok123&type=signup&email=kader%40gmail.com",
    );
    expect(url).not.toContain("localhost");
    expect(branding.hipmiLogoUrl).toBe(
      "https://hipmi-telkom.vercel.app/assets/assets_logo/logo_hipmi.png",
    );
    expect(branding.cabinetLogoUrl).toBe(
      "https://hipmi-telkom.vercel.app/assets/assets_logo/logo_ARTHAKARSA.PNG",
    );
  });

  it("cron cleanup endpoint rejects unauthorized calls cleanly", async () => {
    process.env.CRON_SECRET = "super-cron-secret";
    const req = new Request("https://hipmi-telkom.vercel.app/api/v1/cron/cleanup-unverified", {
      headers: { authorization: "Bearer wrong-secret" },
    });
    const res = await cronCleanupHandler(req);
    expect(res.status).toBe(401);
  });
});
