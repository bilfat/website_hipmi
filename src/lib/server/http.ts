import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ConfigError } from "./env";
import {
  ApiError,
  assertActiveAccount,
  resolveServerPermissions,
  type ServerPermissions,
} from "./permissions";
import { createSupabaseServerClient } from "./supabase";

export { ApiError };

export interface AuthContext {
  userId: string;
  email: string | null;
  perms: ServerPermissions;
}

export function apiOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function apiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    const status =
      Number.isInteger(err.status) && err.status >= 400 && err.status <= 599
        ? err.status
        : 500;
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      },
      { status },
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Validation failed",
          details: err.issues,
        },
      },
      { status: 400 },
    );
  }

  if (err instanceof ConfigError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: err.message,
        },
      },
      { status: 503 },
    );
  }

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected internal error occurred",
      },
    },
    { status: 500 },
  );
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Invalid JSON request body", "INVALID_JSON");
  }
}

/**
 * Validate the current Supabase SSR session cookie, load server permissions,
 * and assert that the user's account is active.
 */
export async function requireAuth(_request?: Request): Promise<AuthContext> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data?.user) {
    throw new ApiError(401, "Authentication required", "UNAUTHORIZED");
  }
  if (data.user.email_confirmed_at === null) {
    throw new ApiError(403, "Email belum diverifikasi", "EMAIL_NOT_VERIFIED");
  }

  const perms = await resolveServerPermissions(data.user.id);
  assertActiveAccount(perms);

  return {
    userId: data.user.id,
    email: data.user.email ?? perms.email ?? null,
    perms,
  };
}
