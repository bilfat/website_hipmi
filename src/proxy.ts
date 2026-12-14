import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ConfigError, getSupabasePublicEnv } from "@/lib/server/env";

const PROTECTED_PREFIXES = [
  "/personal",
  "/organization",
  "/organisasi/dashboard",
  "/organisasi/keuangan",
  "/organisasi/action-center",
  "/organisasi/cms",
  "/organisasi/direktori",
  "/organisasi/dokumen",
  "/organisasi/event",
  "/organisasi/kalender",
  "/organisasi/kehadiran",
  "/organisasi/laporan",
  "/organisasi/lpj",
  "/organisasi/surat",
  "/workspace",
  "/admin",
  "/approvals",
  "/activity",
  "/notifications",
  "/search",
  "/system",
  "/calendar",
] as const;

/**
 * Check whether a pathname falls under an authenticated route segment boundary.
 */
export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Sanitize redirect `next` target to a safe internal relative path without control chars.
 */
export function sanitizeNextPath(path: string): string {
  if (
    typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.startsWith("/\\") &&
    !/[\u0000-\u001f\u007f]/.test(path)
  ) {
    return path;
  }
  return "/";
}

function buildLoginRedirectUrl(request: NextRequest): URL {
  const { pathname, search } = request.nextUrl;
  const safeNext = sanitizeNextPath(`${pathname}${search}`);
  const loginUrl = new URL("/masuk", request.url);
  loginUrl.searchParams.set("next", safeNext);
  return loginUrl;
}

/**
 * Next.js 16 session proxy: refreshes Supabase Auth cookies on page requests
 * and redirects unauthenticated requests on protected routes to `/masuk`.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/api/v1" || pathname.startsWith("/api/v1/")) {
    const requestId = crypto.randomUUID();
    const headers = new Headers(request.headers);
    headers.set("x-request-id", requestId);
    const response = NextResponse.next({ request: { headers } });
    response.headers.set("x-request-id", requestId);
    return response;
  }

  let url: string;
  let anonKey: string;
  try {
    ({ url, anonKey } = getSupabasePublicEnv());
  } catch (error) {
    if (error instanceof ConfigError) {
      if (isProtectedPath(pathname)) {
        return NextResponse.redirect(buildLoginRedirectUrl(request));
      }
      return NextResponse.next();
    }
    throw error;
  }

  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        const previousResponse = response;
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request,
        });
        previousResponse.headers.forEach((value, key) => {
          const lower = key.toLowerCase();
          if (lower !== "set-cookie" && !lower.startsWith("x-middleware-")) {
            response.headers.set(key, value);
          }
        });
        previousResponse.cookies.getAll().forEach((cookie) => {
          response.cookies.set(cookie);
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            response.headers.set(key, value);
          });
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtectedPath(pathname) && !user) {
    const redirectResponse = NextResponse.redirect(buildLoginRedirectUrl(request));
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|otf)$).*)",
  ],
};
