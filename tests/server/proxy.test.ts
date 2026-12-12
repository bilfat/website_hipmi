import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { mockGetUser, mockCreateServerClient, mockCreateBrowserClient, mockCreateClient, mockCookies } =
  vi.hoisted(() => {
    type CookieToSet = {
      name: string;
      value: string;
      options: Record<string, unknown>;
    };
    type ServerClientOptions = {
      cookies: {
        getAll: () => Array<{ name: string; value: string }>;
        setAll: (
          cookiesToSet: CookieToSet[],
          headers?: Record<string, string>,
        ) => Promise<void> | void;
      };
    };

    const mockGetUser = vi.fn<
      () => Promise<{ data: { user: { id: string } | null }; error: null }>
    >();
    const mockCreateServerClient = vi.fn(
      (_url: string, _key: string, _options: ServerClientOptions) => ({
        auth: {
          getUser: mockGetUser,
        },
      }),
    );
    const mockCreateBrowserClient = vi.fn((_url: string, _key: string) => ({
      auth: {
        getUser: mockGetUser,
      },
    }));
    const mockCreateClient = vi.fn(
      (_url: string, _key: string, _options?: Record<string, unknown>) => ({
        auth: {
          getUser: mockGetUser,
        },
      }),
    );
    const mockCookies = vi.fn();

    return {
      mockGetUser,
      mockCreateServerClient,
      mockCreateBrowserClient,
      mockCreateClient,
      mockCookies,
    };
  });

vi.mock("@supabase/ssr", () => ({
  createServerClient: mockCreateServerClient,
  createBrowserClient: mockCreateBrowserClient,
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: mockCreateClient,
}));

vi.mock("next/headers", () => ({
  cookies: mockCookies,
}));

import { config, isProtectedPath, proxy, sanitizeNextPath } from "@/proxy";
import {
  createSupabaseAdminClient,
  createSupabaseBrowserClient,
  createSupabaseServerClient,
} from "@/lib/server/supabase";
import { createSupabaseBrowserClient as createDirectBrowserClient } from "@/lib/supabase/browser";

describe("isProtectedPath", () => {
  it.each([
    "/personal",
    "/personal/dashboard",
    "/organization",
    "/organization/correspondence",
    "/workspace",
    "/workspace/comp-1",
    "/admin",
    "/admin/cabinets",
    "/approvals",
    "/approvals/pending",
    "/activity",
    "/activity/recent",
    "/notifications",
    "/notifications/unread",
    "/search",
    "/search/global",
    "/system",
    "/system/status",
    "/calendar",
    "/calendar/events/new",
  ])("returns true for protected path %s", (pathname) => {
    expect(isProtectedPath(pathname)).toBe(true);
  });

  it.each([
    "/",
    "/tentang-kami",
    "/aktivitas",
    "/aktivitas/agenda",
    "/karya-kader",
    "/kotak-suara",
    "/organisasi",
    "/pendaftaran",
    "/tiket",
    "/masuk",
    "/daftar",
    "/lupa-password",
    "/reset-password",
    "/verifikasi-email",
    "/status-akun",
    "/api/v1/public/homepage",
    "/api/v1/public/bootstrap",
    "/api/v1/me/bootstrap",
    "/api/v1/auth/login",
    "/personal-blog",
    "/personal-info",
    "/administrator",
    "/organizations",
    "/workspaces",
    "/approvals-public",
    "/activities",
    "/notification",
    "/searching",
    "/systems",
    "/calendars",
  ])("returns false for non-protected path %s", (pathname) => {
    expect(isProtectedPath(pathname)).toBe(false);
  });
});

describe("sanitizeNextPath", () => {
  it("allows safe internal relative paths", () => {
    expect(sanitizeNextPath("/")).toBe("/");
    expect(sanitizeNextPath("/personal/dashboard?tab=1")).toBe("/personal/dashboard?tab=1");
    expect(sanitizeNextPath("/admin/cabinets#section")).toBe("/admin/cabinets#section");
  });

  it.each([
    "https://evil.com",
    "http://evil.com/personal",
    "//evil.com",
    "//evil.com/personal",
    "/\\evil.com",
    "javascript:alert(1)",
    "personal/dashboard",
    "",
    "/personal\r\nLocation: https://evil.com",
    "/personal\t/dashboard",
  ])("blocks open-redirect or unsafe path %j by returning '/'", (unsafePath) => {
    expect(sanitizeNextPath(unsafePath)).toBe("/");
  });
});

describe("proxy", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    };
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("redirects unauthenticated request on /personal/dashboard?tab=1 to /masuk?next=%2Fpersonal%2Fdashboard%3Ftab%3D1", async () => {
    const request = new NextRequest("http://localhost:3000/personal/dashboard?tab=1");
    const response = await proxy(request);

    expect(response.status).toBe(307);
    const location = response.headers.get("location");
    expect(location).toBe(
      "http://localhost:3000/masuk?next=%2Fpersonal%2Fdashboard%3Ftab%3D1",
    );
    expect(mockGetUser).toHaveBeenCalledTimes(1);
  });

  it("lets authenticated request on protected path pass through and applies refreshed cookies", async () => {
    mockCreateServerClient.mockImplementationOnce((_url, _key, options) => {
      mockGetUser.mockImplementationOnce(async () => {
        await options.cookies.setAll(
          [{ name: "sb-access-token", value: "refreshed", options: { path: "/" } }],
          { "Cache-Control": "private, no-store" },
        );
        return { data: { user: { id: "user-123" } }, error: null };
      });
      return {
        auth: {
          getUser: mockGetUser,
        },
      };
    });

    const request = new NextRequest("http://localhost:3000/personal/dashboard?tab=1");
    const response = await proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.cookies.get("sb-access-token")?.value).toBe("refreshed");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("preserves previously-set cookies and custom headers across multiple setAll calls", async () => {
    mockCreateServerClient.mockImplementationOnce((_url, _key, options) => {
      mockGetUser.mockImplementationOnce(async () => {
        await options.cookies.setAll(
          [
            { name: "sb-access-token", value: "token-v1", options: { path: "/" } },
            { name: "sb-keep", value: "keep-me", options: { path: "/" } },
          ],
          {
            "Cache-Control": "private, no-store",
            "X-First-Header": "first-val",
          },
        );
        await options.cookies.setAll(
          [{ name: "sb-access-token", value: "token-v2", options: { path: "/" } }],
          { "X-Second-Header": "second-val" },
        );
        return { data: { user: { id: "user-123" } }, error: null };
      });
      return {
        auth: {
          getUser: mockGetUser,
        },
      };
    });

    const request = new NextRequest("http://localhost:3000/personal/dashboard");
    const response = await proxy(request);

    expect(response.status).toBe(200);
    expect(response.cookies.get("sb-keep")?.value).toBe("keep-me");
    expect(response.cookies.get("sb-access-token")?.value).toBe("token-v2");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-First-Header")).toBe("first-val");
    expect(response.headers.get("X-Second-Header")).toBe("second-val");
    expect(response.headers.get("x-middleware-request-cookie")).toContain("sb-keep=keep-me");
    expect(response.headers.get("x-middleware-request-cookie")).toContain("sb-access-token=token-v2");
  });

  it("lets public path / pass through without redirect", async () => {
    const request = new NextRequest("http://localhost:3000/");
    const response = await proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(mockGetUser).toHaveBeenCalledTimes(1);
  });

  it("lets /api/v1/health pass through without redirect or Supabase auth call", async () => {
    const request = new NextRequest("http://localhost:3000/api/v1/health");
    const response = await proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(mockCreateServerClient).not.toHaveBeenCalled();
  });

  it.each([
    "/approvals",
    "/activity",
    "/notifications",
    "/search",
    "/system",
    "/calendar/events",
  ])("redirects unauthenticated request on %s to /masuk", async (path) => {
    const request = new NextRequest(`http://localhost:3000${path}`);
    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      `http://localhost:3000/masuk?next=${encodeURIComponent(path)}`,
    );
  });

  it.each([
    "/karya-kader",
    "/kotak-suara",
    "/organisasi",
    "/pendaftaran",
    "/tiket/evt-1",
    "/lupa-password",
    "/reset-password",
    "/verifikasi-email",
    "/status-akun",
  ])("lets public route %s pass through without redirect", async (path) => {
    const request = new NextRequest(`http://localhost:3000${path}`);
    const response = await proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each([
    "/api/v1/public/bootstrap",
    "/api/v1/me/bootstrap",
    "/api/v1/auth/login",
  ])("lets API route %s pass through without Supabase proxy lookup", async (path) => {
    const request = new NextRequest(`http://localhost:3000${path}`);
    const response = await proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(mockCreateServerClient).not.toHaveBeenCalled();
  });

  it("fails closed on protected paths and passes public paths when Supabase env is missing", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const protectedReq = new NextRequest("http://localhost:3000/admin/cabinets?view=all");
    const protectedRes = await proxy(protectedReq);
    expect(protectedRes.status).toBe(307);
    expect(protectedRes.headers.get("location")).toBe(
      "http://localhost:3000/masuk?next=%2Fadmin%2Fcabinets%3Fview%3Dall",
    );

    const publicReq = new NextRequest("http://localhost:3000/tentang-kami");
    const publicRes = await proxy(publicReq);
    expect(publicRes.status).toBe(200);
    expect(publicRes.headers.get("location")).toBeNull();
  });

  it("exports matcher excluding static assets and image/font extensions", () => {
    expect(Array.isArray(config.matcher)).toBe(true);
    const pattern = new RegExp(`^${config.matcher[0]}$`);
    expect(pattern.test("/personal/dashboard")).toBe(true);
    expect(pattern.test("/api/v1/health")).toBe(true);
    expect(pattern.test("/_next/static/chunk.js")).toBe(false);
    expect(pattern.test("/_next/image?url=foo")).toBe(false);
    expect(pattern.test("/favicon.ico")).toBe(false);
    expect(pattern.test("/images/logo.png")).toBe(false);
    expect(pattern.test("/fonts/inter.woff2")).toBe(false);
  });
});

describe("supabase client factories", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    };
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("createSupabaseServerClient uses await cookies() and ignores set errors in Server Components", async () => {
    const getAll = vi.fn(() => [{ name: "sb-token", value: "abc" }]);
    const set = vi.fn(() => {
      throw new Error("Cookies can only be modified in a Server Action or Route Handler");
    });
    mockCookies.mockResolvedValue({ getAll, set });

    await createSupabaseServerClient();

    expect(mockCookies).toHaveBeenCalledTimes(1);
    expect(mockCreateServerClient).toHaveBeenCalledWith(
      "https://demo.supabase.co",
      "anon-key",
      expect.objectContaining({
        cookies: expect.objectContaining({
          getAll: expect.any(Function),
          setAll: expect.any(Function),
        }),
      }),
    );

    const passedCookies = mockCreateServerClient.mock.calls[0]?.[2]?.cookies;
    expect(passedCookies).toBeDefined();
    expect(passedCookies!.getAll()).toEqual([{ name: "sb-token", value: "abc" }]);
    expect(() =>
      passedCookies!.setAll([{ name: "sb-token", value: "xyz", options: { path: "/" } }], {}),
    ).not.toThrow();
    expect(set).toHaveBeenCalledWith("sb-token", "xyz", { path: "/" });
  });

  it("createSupabaseAdminClient uses service role key with autoRefreshToken=false and persistSession=false", () => {
    createSupabaseAdminClient();

    expect(mockCreateClient).toHaveBeenCalledWith(
      "https://demo.supabase.co",
      "service-role-key",
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );
  });

  it("createSupabaseBrowserClient uses public env vars and is client-safe re-exported", () => {
    expect(createSupabaseBrowserClient).toBe(createDirectBrowserClient);
    createDirectBrowserClient();

    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      "https://demo.supabase.co",
      "anon-key",
    );
  });

  it("createSupabaseBrowserClient throws when public env vars are missing", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    expect(() => createDirectBrowserClient()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect(() => createDirectBrowserClient()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  });
});
