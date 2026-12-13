import { z } from "zod";
import { idParamSchema } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import {
  issueReservationAccess,
  reservationAccessCookieName,
  RESERVATION_ACCESS_COOKIE_MAX_AGE,
} from "@/lib/server/guest-reservation-access";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/server/supabase";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { dispatchIssuedTicketEmail } from "@/lib/server/ticket-email-dispatch";

export const dynamic = "force-dynamic";

const reserveSchema = z
  .object({
    event_id: idParamSchema,
    ticket_type_id: idParamSchema,
    participant_name: z.string().trim().min(2).max(150),
    participant_nim: z.string().trim().min(3).max(40),
    participant_email: z.string().trim().toLowerCase().pipe(z.email()),
    participant_phone: z.string().trim().min(6).max(30),
    participant_faculty: z.string().trim().max(150).optional().default(""),
    participant_study_program: z.string().trim().max(150).optional().default(""),
  })
  .strict();

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "ticket-reserve", 10, 600);
    const parsed = reserveSchema.parse(await parseJsonBody(request));
    let userId: string | null = null;
    try {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }

    const admin = createSupabaseAdminClient();
    const { data: evCheck } = await admin
      .from("events")
      .select("id, visibility, cabinet_id")
      .eq("id", parsed.event_id)
      .maybeSingle();

    if (!evCheck) {
      throw new ApiError(404, "Event tidak ditemukan", "EVENT_NOT_FOUND");
    }

    if ((evCheck as { visibility?: string }).visibility === "internal") {
      if (!userId) {
        throw new ApiError(403, "Event internal hanya untuk anggota organisasi aktif", "INTERNAL_EVENT_FORBIDDEN");
      }
      const { data: assign } = await admin
        .from("cabinet_assignments")
        .select("id")
        .eq("user_id", userId)
        .eq("cabinet_id", (evCheck as { cabinet_id: string }).cabinet_id)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (!assign) {
        throw new ApiError(403, "Event internal hanya untuk pengurus kabinet aktif", "INTERNAL_EVENT_FORBIDDEN");
      }
    }

    const { data: rpcResult, error: rpcErr } = await admin.rpc(
      "reserve_event_ticket",
      {
        p_event_id: parsed.event_id,
        p_ticket_type_id: parsed.ticket_type_id,
        p_user_id: userId,
        p_participant_name: parsed.participant_name,
        p_participant_nim: parsed.participant_nim,
        p_participant_email: parsed.participant_email,
        p_participant_phone: parsed.participant_phone,
        p_participant_faculty: parsed.participant_faculty,
        p_participant_study_program: parsed.participant_study_program,
      },
    );

    if (rpcErr || !rpcResult) {
      throw new ApiError(
        409,
        rpcErr?.message || "Kuota tiket habis atau pendaftaran tidak tersedia",
        "RESERVATION_FAILED",
      );
    }

    const result = rpcResult as {
      reservation_id?: string;
      status?: string;
      ticket_token?: string | null;
      ticket_id?: string | null;
    };

    if (!result.reservation_id) {
      throw new ApiError(502, "Reservasi tidak mengembalikan identitas yang valid", "RESERVATION_FAILED");
    }

    if (result.ticket_token && result.ticket_id) {
      const delivery = await dispatchIssuedTicketEmail(result.ticket_token, request);
      await admin.from("ticket_delivery_logs").insert({
        ticket_id: result.ticket_id,
        recipient_email: parsed.participant_email,
        status: delivery.status,
        attempts: 1,
        last_error: delivery.error,
      });
    }

    const response = apiOk({ reservation: rpcResult }, 201);
    response.headers.set("Cache-Control", "private, no-store");
    response.cookies.set({
      name: reservationAccessCookieName(result.reservation_id),
      value: issueReservationAccess(result.reservation_id),
      httpOnly: true,
      secure: new URL(request.url).protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: RESERVATION_ACCESS_COOKIE_MAX_AGE,
    });
    return response;
  } catch (error) {
    return apiError(error);
  }
}
