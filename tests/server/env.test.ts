import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getSupabasePublicEnv, getSupabaseServiceEnv, getR2Env, getBrevoEnv, ConfigError } from "@/lib/server/env";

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
  });

  it("throws ConfigError when R2_PRIVATE_BUCKET is missing", () => {
    delete process.env.R2_PRIVATE_BUCKET;
    expect(() => getR2Env()).toThrow(ConfigError);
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
});