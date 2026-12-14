import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getAppUrl,
  getSupabasePublicEnv,
  getSupabaseServiceEnv,
  getR2Env,
  getBrevoEnv,
  ConfigError,
} from "@/lib/server/env";

describe("server env validation", () => {
  const originalEnv = { ...process.env };
  beforeEach(() => { process.env = { ...originalEnv }; });
  afterEach(() => { process.env = originalEnv; });

  it("allows getSupabasePublicEnv without SUPABASE_SERVICE_ROLE_KEY", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(getSupabasePublicEnv()).toEqual({
      url: "https://demo.supabase.co",
      anonKey: "anon-key",
    });
  });

  it("throws ConfigError when SUPABASE_SERVICE_ROLE_KEY is missing", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => getSupabaseServiceEnv()).toThrow(ConfigError);
    expect(() => getSupabaseServiceEnv()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("throws ConfigError when NEXT_PUBLIC_SUPABASE_URL is missing or invalid in getSupabaseServiceEnv", () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    expect(() => getSupabaseServiceEnv()).toThrow(ConfigError);
    expect(() => getSupabaseServiceEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-url";
    expect(() => getSupabaseServiceEnv()).toThrow(ConfigError);
    expect(() => getSupabaseServiceEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("throws ConfigError naming only missing/invalid env vars when R2_PRIVATE_BUCKET is missing", () => {
    process.env.R2_ACCOUNT_ID = "acc";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_PUBLIC_BUCKET = "pub-bucket";
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://pub-abc.r2.dev";
    delete process.env.R2_PRIVATE_BUCKET;

    let caught: unknown;
    try {
      getR2Env();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ConfigError);
    const msg = (caught as Error).message;
    expect(msg).toContain("R2_PRIVATE_BUCKET");
    expect(msg).not.toContain("R2_ACCOUNT_ID");
  });

  it("strips trailing slashes from NEXT_PUBLIC_R2_PUBLIC_URL in getR2Env", () => {
    process.env.R2_ACCOUNT_ID = "acc";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_PUBLIC_BUCKET = "pub-bucket";
    process.env.R2_PRIVATE_BUCKET = "priv-bucket";
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://pub-abc.r2.dev///";

    expect(getR2Env()).toEqual({
      accountId: "acc",
      accessKeyId: "key",
      secretAccessKey: "secret",
      publicBucket: "pub-bucket",
      privateBucket: "priv-bucket",
      publicBaseUrl: "https://pub-abc.r2.dev",
    });
  });

  it("throws ConfigError when NEXT_PUBLIC_R2_PUBLIC_URL is not a valid URL", () => {
    process.env.R2_ACCOUNT_ID = "acc";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_PUBLIC_BUCKET = "pub-bucket";
    process.env.R2_PRIVATE_BUCKET = "priv-bucket";
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "not-a-valid-url";

    expect(() => getR2Env()).toThrow(ConfigError);
    expect(() => getR2Env()).toThrow(/NEXT_PUBLIC_R2_PUBLIC_URL/);
  });

  it("throws ConfigError when required env vars are empty strings", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    expect(() => getSupabasePublicEnv()).toThrow(ConfigError);
    expect(() => getSupabasePublicEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);

    process.env.SUPABASE_SERVICE_ROLE_KEY = "";
    expect(() => getSupabaseServiceEnv()).toThrow(ConfigError);
    expect(() => getSupabaseServiceEnv()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);

    process.env.R2_ACCOUNT_ID = "";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_PUBLIC_BUCKET = "pub-bucket";
    process.env.R2_PRIVATE_BUCKET = "priv-bucket";
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://pub-abc.r2.dev";
    expect(() => getR2Env()).toThrow(ConfigError);
    expect(() => getR2Env()).toThrow(/R2_ACCOUNT_ID/);

    process.env.BREVO_API_KEY = "";
    process.env.BREVO_SENDER_EMAIL = "noreply@hipmi.test";
    process.env.BREVO_SENDER_NAME = "HIPMI PT";
    expect(() => getBrevoEnv()).toThrow(ConfigError);
    expect(() => getBrevoEnv()).toThrow(/BREVO_API_KEY/);
  });

  it("throws ConfigError when BREVO_SENDER_EMAIL is not a valid email", () => {
    process.env.BREVO_API_KEY = "xkeysib-test";
    process.env.BREVO_SENDER_EMAIL = "not-an-email";
    process.env.BREVO_SENDER_NAME = "HIPMI PT";
    expect(() => getBrevoEnv()).toThrow(ConfigError);
    expect(() => getBrevoEnv()).toThrow(/BREVO_SENDER_EMAIL/);
  });

  it("parses valid Brevo env vars", () => {
    process.env.BREVO_API_KEY = "xkeysib-test";
    process.env.BREVO_SENDER_EMAIL = "noreply@hipmi.test";
    process.env.BREVO_SENDER_NAME = "HIPMI PT";
    expect(getBrevoEnv()).toEqual({
      apiKey: "xkeysib-test",
      senderEmail: "noreply@hipmi.test",
      senderName: "HIPMI PT",
    });
  });

  it("getAppUrl defaults to http://localhost:3000 when unset or blank", () => {
    delete process.env.APP_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.NEXT_PUBLIC_VERCEL_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_BRANCH_URL;
    delete process.env.VERCEL_URL;
    expect(getAppUrl()).toBe("http://localhost:3000");

    process.env.NEXT_PUBLIC_APP_URL = "   ";
    expect(getAppUrl()).toBe("http://localhost:3000");
  });

  it("getAppUrl trims whitespace and strips trailing slashes", () => {
    process.env.NEXT_PUBLIC_APP_URL = "  https://central.hipmitelkom.org///  ";
    expect(getAppUrl()).toBe("https://central.hipmitelkom.org");
  });

  it("getAppUrl prefers active deployed Request host and Vercel env over stale localhost env", () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "hipmi-central.vercel.app";

    // Without request, ignores localhost env and uses Vercel production domain
    expect(getAppUrl()).toBe("https://hipmi-central.vercel.app");

    // With forwarded host on deployed domain, uses exact live request origin
    const deployedReq = new Request("http://internal-edge/api/v1/auth/register", {
      headers: {
        "x-forwarded-host": "preview-hipmi.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    expect(getAppUrl(deployedReq)).toBe("https://preview-hipmi.vercel.app");

    // With origin or referer header (and localhost request URL fallback), extracts non-loopback deployed origin
    const originHeaderReq = new Request("http://localhost:3000/api/v1/auth/register", {
      headers: {
        origin: "https://hipmicentral.vercel.app",
      },
    });
    expect(getAppUrl(originHeaderReq)).toBe("https://hipmicentral.vercel.app");

    const refererHeaderReq = new Request("http://localhost:3000/api/v1/events/1/payments", {
      headers: {
        referer: "https://hipmicentral.vercel.app/organization/events/1/payments",
      },
    });
    expect(getAppUrl(refererHeaderReq)).toBe("https://hipmicentral.vercel.app");
  });

  it("keeps src/lib/supabase/browser.ts strictly client-safe without next/headers or server imports", () => {
    const browserFile = fs.readFileSync(
      path.join(process.cwd(), "src/lib/supabase/browser.ts"),
      "utf8",
    );
    expect(browserFile).toContain("createSupabaseBrowserClient");
    expect(browserFile).not.toMatch(/next\/headers/);
    expect(browserFile).not.toMatch(/lib\/server/);
    expect(browserFile).not.toMatch(/\.\/env/);
    expect(browserFile).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
  });
});