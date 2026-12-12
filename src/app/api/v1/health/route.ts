import { NextResponse } from "next/server";
import {
  getBrevoEnv,
  getR2Env,
  getSupabasePublicEnv,
  getSupabaseServiceEnv,
} from "@/lib/server/env";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

function isConfigured(check: () => unknown): boolean {
  try {
    check();
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  const supabaseConfigured =
    isConfigured(getSupabasePublicEnv) && isConfigured(getSupabaseServiceEnv);
  const r2Configured = isConfigured(getR2Env);
  const brevoConfigured = isConfigured(getBrevoEnv);

  let supabaseReachable = false;
  if (supabaseConfigured) {
    try {
      const supabase = createSupabaseAdminClient();
      const { error } = await supabase
        .from("cabinets")
        .select("id", { head: true, count: "exact" })
        .limit(1);
      supabaseReachable = !error;
    } catch {
      supabaseReachable = false;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      services: {
        supabase: {
          configured: supabaseConfigured,
          reachable: supabaseReachable,
        },
        r2Configured,
        brevoConfigured,
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
