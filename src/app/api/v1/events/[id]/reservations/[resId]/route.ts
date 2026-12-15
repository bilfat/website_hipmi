import { z } from "zod";
import { assertValidId, throwMappedDbError } from "@/lib/server/admin-domain";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const editParticipantSchema = z
  .object({
    participant_name: z.string().trim().min(2).max(150),
    participant_nim: z.string().trim().min(3).max(40),
    participant_email: z.string().trim().toLowerCase().pipe(z.email()),
    participant_phone: z.string().trim().min(6).max(30),
    participant_faculty: z.string().trim().max(150).optional().default(""),
    participant_study_program: z.string().trim().max(150).optional().default(""),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; resId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManageEvents && !auth.perms.canVerifyTicketPayment && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Anda tidak memiliki izin menyunting data peserta", "FORBIDDEN");
    }

    const { id: eventId, resId } = await context.params;
    assertValidId(eventId, "Event ID");
    assertValidId(resId, "Reservation ID");
    const parsed = editParticipantSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const scope = await fetchEventScope(admin, eventId);
    assertCanManageEvent(auth.perms, scope);

    const { data: existing } = await admin
      .from("ticket_reservations")
      .select("*")
      .eq("id", resId)
      .eq("event_id", eventId)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Data pesanan tidak ditemukan", "NOT_FOUND");
    }

    const prevRow = existing as {
      participant_name: string;
      participant_nim: string;
      participant_email: string;
    };

    const { data: updatedRes, error: resErr } = await admin
      .from("ticket_reservations")
      .update({
        participant_name: parsed.participant_name,
        participant_nim: parsed.participant_nim,
        participant_email: parsed.participant_email,
        participant_phone: parsed.participant_phone,
        participant_faculty: parsed.participant_faculty,
        participant_study_program: parsed.participant_study_program,
      })
      .eq("id", resId)
      .eq("event_id", eventId)
      .select("*")
      .single();

    if (resErr || !updatedRes) {
      throwMappedDbError(resErr, { defaultMessage: "Gagal memperbarui data peserta" });
    }

    const { data: updatedTicket } = await admin
      .from("issued_tickets")
      .update({
        participant_name: parsed.participant_name,
        participant_nim: parsed.participant_nim,
        participant_email: parsed.participant_email,
      })
      .eq("reservation_id", resId)
      .eq("event_id", eventId)
      .select("*")
      .maybeSingle();

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPDATE_TICKET_PARTICIPANT",
      resourceType: "TicketReservation",
      resourceId: resId,
      beforeState: {
        participant_name: prevRow.participant_name,
        participant_nim: prevRow.participant_nim,
        participant_email: prevRow.participant_email,
      },
      afterState: {
        participant_name: parsed.participant_name,
        participant_nim: parsed.participant_nim,
        participant_email: parsed.participant_email,
      },
    });

    return apiOk({
      reservation: updatedRes,
      ticket: updatedTicket ?? null,
    });
  } catch (error) {
    return apiError(error);
  }
}
