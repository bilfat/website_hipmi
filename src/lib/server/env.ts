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

const geminiSchema = z.object({
  apiKey: requiredString,
  model: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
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

function normalizeOriginUrl(
  raw?: string | null,
  defaultProtocol: "https" | "http" = "https",
): string | null {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)
    ? trimmed
    : `${defaultProtocol}://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function isLoopbackHost(urlString: string): boolean {
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "[::1]"
    );
  } catch {
    return true;
  }
}

function extractRequestOrigin(request?: Request): string | null {
  if (!request) return null;

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.split(",")[0]?.trim();
  const activeHost = forwardedHost || hostHeader;

  if (activeHost) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    let proto: "http" | "https" =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : activeHost.startsWith("localhost") || activeHost.startsWith("127.0.0.1")
          ? "http"
          : "https";
    if (!forwardedProto && request.url) {
      try {
        const urlProto = new URL(request.url).protocol;
        if (urlProto === "http:") proto = "http";
        else if (urlProto === "https:") proto = "https";
      } catch {
        // ignore malformed URL
      }
    }
    const normalized = normalizeOriginUrl(`${proto}://${activeHost}`, proto);
    if (normalized) return normalized;
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    const normalizedOrigin = normalizeOriginUrl(originHeader, "https");
    if (normalizedOrigin && !isLoopbackHost(normalizedOrigin)) {
      return normalizedOrigin;
    }
  }

  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    const normalizedReferer = normalizeOriginUrl(refererHeader, "https");
    if (normalizedReferer && !isLoopbackHost(normalizedReferer)) {
      return normalizedReferer;
    }
  }

  return normalizeOriginUrl(request.url, "https");
}

/**
 * Resolves the canonical application origin for transactional email links & assets.
 * Prioritizes non-loopback runtime Request host, then non-loopback configured URLs,
 * then Vercel deployment domains (`VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`),
 * so deployed emails never leak `http://localhost:3000`.
 */
export function getAppUrl(request?: Request): string {
  const requestOrigin = extractRequestOrigin(request);
  if (requestOrigin && !isLoopbackHost(requestOrigin)) {
    return requestOrigin;
  }

  const configuredCandidates = [
    normalizeOriginUrl(process.env.APP_URL, "https"),
    normalizeOriginUrl(process.env.NEXT_PUBLIC_APP_URL, "https"),
    normalizeOriginUrl(process.env.NEXT_PUBLIC_VERCEL_URL, "https"),
  ];

  for (const candidate of configuredCandidates) {
    if (candidate && !isLoopbackHost(candidate)) {
      return candidate;
    }
  }

  const vercelCandidates = [
    normalizeOriginUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL, "https"),
    normalizeOriginUrl(process.env.VERCEL_BRANCH_URL, "https"),
    normalizeOriginUrl(process.env.VERCEL_URL, "https"),
  ];

  for (const candidate of vercelCandidates) {
    if (candidate && !isLoopbackHost(candidate)) {
      return candidate;
    }
  }

  if (requestOrigin) {
    return requestOrigin;
  }

  for (const candidate of configuredCandidates) {
    if (candidate) {
      return candidate;
    }
  }

  return "http://localhost:3000";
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

export function getGeminiEnv(): {
  apiKey: string;
  model: string;
} {
  return parseEnv(
    "Gemini AI",
    geminiSchema,
    {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    },
    {
      apiKey: "GEMINI_API_KEY",
      model: "GEMINI_MODEL",
    },
  );
}
