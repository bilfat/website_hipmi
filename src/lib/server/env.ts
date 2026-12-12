/**
 * Lazy Zod-validated environment accessors for the backend foundation.
 *
 * KEY POINT: All getters validate lazily inside the function body (not at
 * module top-level) so that `next build` can succeed even when some
 * runtime secrets are not yet present in `.env.local`.
 *
 * Variables that require a service-role key (`SUPABASE_SERVICE_ROLE_KEY`)
 * are deliberately separated from the *public* getter so that browser
 * bundles never see the secret.
 */
import { z } from "zod";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const requiredString = z.string().trim().min(1);
const requiredUrl = z.string().trim().min(1).pipe(z.url());
const requiredEmail = z.string().trim().min(1).pipe(z.email());

const supabasePublicSchema = z.object({
  url: requiredUrl,
  anonKey: requiredString,
});

const supabaseServiceSchema = z.object({
  url: requiredUrl,
  serviceRoleKey: requiredString,
});

const r2Schema = z.object({
  accountId: requiredString,
  accessKeyId: requiredString,
  secretAccessKey: requiredString,
  publicBucket: requiredString,
  privateBucket: requiredString,
  publicBaseUrl: requiredUrl.transform((value) => value.replace(/\/+$/, "")),
});

const brevoSchema = z.object({
  apiKey: requiredString,
  senderEmail: requiredEmail,
  senderName: requiredString,
});

function parseEnv<T extends z.ZodRawShape>(
  scope: string,
  schema: z.ZodObject<T>,
  raw: Record<keyof T, string | undefined>,
  envVarNames: Record<keyof T, string>,
): z.infer<z.ZodObject<T>> {
  const parsed = schema.safeParse(raw);

  if (!parsed.success) {
    const invalidVars = Array.from(
      new Set(
        parsed.error.issues.map((issue) => {
          const field = issue.path[0] as keyof T | undefined;
          return field && field in envVarNames ? envVarNames[field] : String(field ?? "UNKNOWN");
        }),
      ),
    );
    throw new ConfigError(
      `Missing or invalid ${scope} env vars: ${invalidVars.join(", ")}`,
    );
  }

  return parsed.data;
}

// ---------------------------------------------------------------------------
// Lazy getters — each one validates only when called, never on import
// ---------------------------------------------------------------------------

export function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
}

export function getSupabasePublicEnv(): {
  url: string;
  anonKey: string;
} {
  return parseEnv(
    "Supabase public",
    supabasePublicSchema,
    {
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    },
    {
      url: "NEXT_PUBLIC_SUPABASE_URL",
      anonKey: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    },
  );
}

export function getSupabaseServiceEnv(): {
  url: string;
  serviceRoleKey: string;
} {
  return parseEnv(
    "Supabase service",
    supabaseServiceSchema,
    {
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    {
      url: "NEXT_PUBLIC_SUPABASE_URL",
      serviceRoleKey: "SUPABASE_SERVICE_ROLE_KEY",
    },
  );
}

export function getR2Env(): {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
  privateBucket: string;
  publicBaseUrl: string;
} {
  return parseEnv(
    "Cloudflare R2",
    r2Schema,
    {
      accountId: process.env.R2_ACCOUNT_ID,
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      publicBucket: process.env.R2_PUBLIC_BUCKET,
      privateBucket: process.env.R2_PRIVATE_BUCKET,
      publicBaseUrl: process.env.NEXT_PUBLIC_R2_PUBLIC_URL,
    },
    {
      accountId: "R2_ACCOUNT_ID",
      accessKeyId: "R2_ACCESS_KEY_ID",
      secretAccessKey: "R2_SECRET_ACCESS_KEY",
      publicBucket: "R2_PUBLIC_BUCKET",
      privateBucket: "R2_PRIVATE_BUCKET",
      publicBaseUrl: "NEXT_PUBLIC_R2_PUBLIC_URL",
    },
  );
}

export function getBrevoEnv(): {
  apiKey: string;
  senderEmail: string;
  senderName: string;
} {
  return parseEnv(
    "Brevo",
    brevoSchema,
    {
      apiKey: process.env.BREVO_API_KEY,
      senderEmail: process.env.BREVO_SENDER_EMAIL,
      senderName: process.env.BREVO_SENDER_NAME,
    },
    {
      apiKey: "BREVO_API_KEY",
      senderEmail: "BREVO_SENDER_EMAIL",
      senderName: "BREVO_SENDER_NAME",
    },
  );
}
