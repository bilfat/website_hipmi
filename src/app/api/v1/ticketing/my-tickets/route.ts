import { z } from "zod";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/server/supabase";
import {
  readTicketClaimCookie,
  verifyTicketClaimToken,
} from "@/lib/server/ticket-claim-access";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  nim: z.string().trim().min(3).max(40),
});

function escapeLikeExact(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function GET(request: Request) {
  try {
    await enforcePublicRateLimit(request, "ticket-my-tickets", 30, 600);
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.parse({ nim: searchParams.get("nim") ?? "" });
    const nimClean = parsed.nim.trim();

    let authorized = verifyTicketClaimToken(readTicketClaimCookie(request), nimClean);

    if (!authorized) {
      try {
        const supabase = await createSupabaseServerClient();
        const { data: userRes } = await supabase.auth.getUser();
        if (userRes?.user) {
          const admin = createSupabaseAdminClient();
          const { data: prof } = await admin
            .from("profiles")
            .select("nim")
            .eq("id", userRes.user.id)
            .maybeSingle();
          if (prof && (prof as { nim?: string | null }).nim?.toLowerCase() === nimClean.toLowerCase()) {
            authorized = true;
          }
        }
      } catch {
        // Not signed in
      }
    }

    if (!authorized) {
      throw new ApiError(
        401,
        "Sesi verifikasi OTP tidak valid atau sudah berakhir. Silakan verifikasi ulang.",
        "OTP_CLAIM_REQUIRED",
      );
    }

    const admin = createSupabaseAdminClient();
    const [ticketsRes, reservationsRes] = await Promise.all([
      admin
        .from("issued_tickets")
        .select(
          "id, ticket_token, event_id, ticket_type_id, reservation_id, participant_name, participant_nim, participant_email, is_checked_in, checked_in_at, status, issued_at, events(id, title, schedule_start, schedule_end, location, organizer_unit), event_ticket_types(id, name, price)",
        )
        .ilike("participant_nim", escapeLikeExact(nimClean))
        .order("issued_at", { ascending: false }),
      admin
        .from("ticket_reservations")
        .select(
          "id, event_id, ticket_type_id, participant_name, participant_nim, amount, payment_status, registration_status, reservation_expires_at, rejection_reason, created_at, events(id, title, schedule_start, location), event_ticket_types(id, name, price)",
        )
        .ilike("participant_nim", escapeLikeExact(nimClean))
        .order("created_at", { ascending: false }),
    ]);

    const response = apiOk({
      tickets: ticketsRes.data ?? [],
      reservations: reservationsRes.data ?? [],
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
