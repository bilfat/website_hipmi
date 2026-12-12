import { z } from "zod";
import { idParamSchema } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/server/supabase";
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

    if (result.ticket_token && result.ticket_id) {
      const delivery = await dispatchIssuedTicketEmail(result.ticket_token);
      await admin.from("ticket_delivery_logs").insert({
        ticket_id: result.ticket_id,
        recipient_email: parsed.participant_email,
        status: delivery.status,
        attempts: 1,
        last_error: delivery.error,
      });
    }

    return apiOk({ reservation: rpcResult }, 201);
  } catch (error) {
    return apiError(error);
  }
}
