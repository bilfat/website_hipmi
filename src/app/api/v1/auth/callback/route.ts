import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/server/supabase";
import { sanitizeNextPath } from "@/proxy";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "";
  const safeNext =
    rawNext.trim().length > 0
      ? sanitizeNextPath(rawNext.trim())
      : "/personal/dashboard";

  if (!code) {
    return NextResponse.redirect(
      new URL("/masuk?error=auth_callback_missing_code", request.url),
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(
        new URL("/masuk?error=auth_callback_failed", request.url),
      );
    }

    return NextResponse.redirect(new URL(safeNext, request.url));
  } catch {
    return NextResponse.redirect(
      new URL("/masuk?error=auth_callback_error", request.url),
    );
  }
}
