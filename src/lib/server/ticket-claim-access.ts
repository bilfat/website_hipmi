import { createHmac, timingSafeEqual } from "node:crypto";
import { getSupabaseServiceEnv } from "./env";

const CLAIM_LIFETIME_SECONDS = 30 * 60;
const CLAIM_CONTEXT = "hipmi:ticket-claim:v1";

export const TICKET_CLAIM_COOKIE_NAME = "hipmi_ticket_claim";
export const TICKET_CLAIM_COOKIE_MAX_AGE = CLAIM_LIFETIME_SECONDS;

function signClaim(nimLower: string, expiresAt: number): Buffer {
  return createHmac("sha256", getSupabaseServiceEnv().serviceRoleKey)
    .update(`${CLAIM_CONTEXT}:${nimLower}:${expiresAt}`)
    .digest();
}

export function issueTicketClaimToken(
  nim: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const nimLower = nim.trim().toLowerCase();
  const expiresAt = nowSeconds + CLAIM_LIFETIME_SECONDS;
  const sig = signClaim(nimLower, expiresAt).toString("base64url");
  const encodedNim = Buffer.from(nimLower, "utf8").toString("base64url");
  return `${expiresAt}.${encodedNim}.${sig}`;
}

export function verifyTicketClaimToken(
  token: string | null | undefined,
  expectedNim: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresText, encodedNim, suppliedSig] = parts;
  const expiresAt = Number(expiresText);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= nowSeconds ||
    expiresAt > nowSeconds + CLAIM_LIFETIME_SECONDS
  ) {
    return false;
  }

  let decodedNim: string;
  try {
    decodedNim = Buffer.from(encodedNim, "base64url").toString("utf8");
  } catch {
    return false;
  }

  const targetNim = expectedNim.trim().toLowerCase();
  if (!targetNim || decodedNim !== targetNim) {
    return false;
  }

  const expectedSig = signClaim(decodedNim, expiresAt);
  const supplied = Buffer.from(suppliedSig, "base64url");
  return supplied.length === expectedSig.length && timingSafeEqual(supplied, expectedSig);
}

export function readTicketClaimCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0 || part.slice(0, eq).trim() !== TICKET_CLAIM_COOKIE_NAME) continue;
    return part.slice(eq + 1).trim();
  }
  return null;
}
