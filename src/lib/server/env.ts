/**
 * Lazy Zod-validated environment accessors for the backend foundation.
 * 
 * KEY POINT: All getters validate lazily inside the function body (not at
 * module top-level) so that `next build` can succeed even when some
 * runtime secrets are not yet present in `.env.local`.
 * 
 * Variables that require a service‑role key (`SUPABASE_SERVICE_ROLE_KEY`)
 * are deliberately separated from the *public* getter so that browser
 * bundles never see the secret.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Schema definitions (lazy — never imported at module level)
// ---------------------------------------------------------------------------

const r2Schema = z.object({
  accountId: z.string(),
  accessKeyId: z.string(),
  secretAccessKey: z.string(),
  publicBucket: z.string(),
  privateBucket: z.string(),
  publicBaseUrl: z.string(),
});

const brevoSchema = z.object({
  apiKey: z.string(),
  senderEmail: z.string(),
  senderName: z.string(),
});

const supabasePublicSchema = z.object({
  url: z.string().url(),
  anonKey: z.string(),
});

// ---------------------------------------------------------------------------
// Lazy getters — each one validates only when called, never on import
// ---------------------------------------------------------------------------

export function getSupabasePublicEnv(): {
  url: string;
  anonKey: string;
} {
  const parsed = supabasePublicSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    throw new ConfigError(
      "Missing or invalid Supabase public env vars: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  }

  return parsed.data;
}

export function getSupabaseServiceEnv(): {
  url: string;
  serviceRoleKey: string;
} {
  // Service‑role key MUST be present for admin operations.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ConfigError(
      "Missing SUPABASE_SERVICE_ROLE_KEY — required for admin/client-side admin access",
    );
  }

  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export function getR2Env(): z.infer<typeof r2Schema> {
  const parsed = r2Schema.safeParse({
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    publicBucket: process.env.R2_PUBLIC_BUCKET,
    privateBucket: process.env.R2_PRIVATE_BUCKET,
    publicBaseUrl: process.env.NEXT_PUBLIC_R2_PUBLIC_URL,
  });

  if (!parsed.success) {
    throw new ConfigError(
      "Missing or invalid Cloudflare R2 env vars: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_BUCKET, R2_PRIVATE_BUCKET, NEXT_PUBLIC_R2_PUBLIC_URL",
    );
  }

  return parsed.data;
}

export function getBrevoEnv(): z.infer<typeof brevoSchema> {
  const parsed = brevoSchema.safeParse({
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.BREVO_SENDER_EMAIL,
    senderName: process.env.BREVO_SENDER_NAME,
  });

  if (!parsed.success) {
    throw new ConfigError(
      "Missing or invalid Brevo env vars: BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME",
    );
  }

  return parsed.data;
}

// ---------------------------------------------------------------------------
// ConfigError — simple wrapper so callers can `instanceof` check if desired
// ---------------------------------------------------------------------------

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}