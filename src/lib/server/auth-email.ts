import { getAppUrl } from "./env";
import { resolvePublicAssetUrl } from "./r2";
import { createSupabaseAdminClient } from "./supabase";

export interface ActiveCabinetEmailBranding {
  cabinetName: string;
  hipmiLogoUrl: string;
  cabinetLogoUrl: string;
}

export async function loadActiveCabinetEmailBranding(
  request?: Request,
): Promise<ActiveCabinetEmailBranding> {
  const appUrl = getAppUrl(request).replace(/\/+$/, "");
  const defaultHipmiLogo = `${appUrl}/assets/assets_logo/logo_hipmi.png`;
  const defaultCabinetLogo = `${appUrl}/assets/assets_logo/logo_ARTHAKARSA.PNG`;

  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("cabinets")
      .select("name, logo_key")
      .eq("status", "active")
      .order("period_start", { ascending: false })
      .limit(1)
      .maybeSingle();

    const row = data as { name?: string | null; logo_key?: string | null } | null;
    const cabinetName = row?.name?.trim() || "Kabinet ARTHAKARSA";
    const rawCabinetLogo = row?.logo_key
      ? resolvePublicAssetUrl(row.logo_key)
      : null;
    let resolvedCabinetLogo: string | null = null;
    if (rawCabinetLogo) {
      if (rawCabinetLogo.startsWith("/")) {
        resolvedCabinetLogo = `${appUrl}${rawCabinetLogo}`;
      } else {
        try {
          const parsed = new URL(rawCabinetLogo);
          const host = parsed.hostname.toLowerCase();
          resolvedCabinetLogo =
            host === "localhost" || host === "127.0.0.1" || host === "::1"
              ? `${appUrl}${parsed.pathname}${parsed.search}${parsed.hash}`
              : rawCabinetLogo;
        } catch {
          resolvedCabinetLogo = rawCabinetLogo;
        }
      }
    }

    return {
      cabinetName,
      hipmiLogoUrl: defaultHipmiLogo,
      cabinetLogoUrl: resolvedCabinetLogo || defaultCabinetLogo,
    };
  } catch {
    return {
      cabinetName: "Kabinet ARTHAKARSA",
      hipmiLogoUrl: defaultHipmiLogo,
      cabinetLogoUrl: defaultCabinetLogo,
    };
  }
}

export function buildEmailVerificationConfirmUrl(params: {
  tokenHash: string;
  type: "signup" | "magiclink" | "email";
  email: string;
  request?: Request;
}): string {
  const appUrl = getAppUrl(params.request).replace(/\/+$/, "");
  const query = new URLSearchParams({
    token_hash: params.tokenHash,
    type: params.type,
    email: params.email,
  });
  return `${appUrl}/verifikasi-email/konfirmasi?${query.toString()}`;
}

export function buildPasswordResetConfirmUrl(params: {
  tokenHash: string;
  email: string;
  request?: Request;
}): string {
  const appUrl = getAppUrl(params.request).replace(/\/+$/, "");
  const query = new URLSearchParams({
    token_hash: params.tokenHash,
    type: "recovery",
    email: params.email,
  });
  return `${appUrl}/reset-password?${query.toString()}`;
}
