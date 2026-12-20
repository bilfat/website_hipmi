import { z } from "zod";
import { assertValidId, throwMappedDbError } from "@/lib/server/admin-domain";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import { syncEventRevenueToUnitWallet } from "@/lib/server/finance-sync";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { scheduleIssuedTicketEmail } from "@/lib/server/ticket-email-schedule";
import { resolveActorName } from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const walkInSchema = z
  .object({
    ticket_type_id: z.string().uuid().optional(),
    participant_name: z.string().trim().min(2).max(150),
    participant_nim: z.string().trim().min(3).max(40),
    participant_email: z.string().trim().toLowerCase().pipe(z.email()),
    participant_phone: z.string().trim().min(6).max(30),
    participant_faculty: z.string().trim().max(150).optional().default(""),
    participant_study_program: z.string().trim().max(150).optional().default(""),
    payment_method: z.enum(["qris", "cash", "free"]).optional().default("qris"),
    mark_checked_in: z.boolean().optional().default(false),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canVerifyTicketPayment && !auth.perms.canManageEvents && !auth.perms.isSystemAdmin) {
      throw new ApiError(
        403,
        "Anda tidak memiliki izin mencatat transaksi walk-in",
        "FORBIDDEN",
      );
    }

    const { id: eventId } = await context.params;
    assertValidId(eventId, "Event ID");
    const parsed = walkInSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const scope = await fetchEventScope(admin, eventId);
    assertCanManageEvent(auth.perms, scope);

    let ticketTypeId = parsed.ticket_type_id;
    if (!ticketTypeId) {
      const { data: firstTier } = await admin
        .from("event_ticket_types")
        .select("id")
        .eq("event_id", eventId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (!firstTier) {
        throw new ApiError(404, "Jenis tiket event belum tersedia", "TICKET_TYPE_NOT_FOUND");
      }
      ticketTypeId = (firstTier as { id: string }).id;
    }

    const { data, error } = await admin.rpc("create_walkin_ticket", {
      p_event_id: eventId,
      p_ticket_type_id: ticketTypeId,
      p_actor_id: auth.userId,
      p_participant_name: parsed.participant_name,
      p_participant_nim: parsed.participant_nim,
      p_participant_email: parsed.participant_email,
      p_participant_phone: parsed.participant_phone,
      p_participant_faculty: parsed.participant_faculty,
      p_participant_study_program: parsed.participant_study_program,
      p_payment_method: parsed.payment_method,
      p_mark_checked_in: parsed.mark_checked_in,
    });

    if (error || !data) {
      if (error?.message) {
        throw new ApiError(409, error.message, "WALKIN_FAILED");
      }
      throwMappedDbError(error, { defaultMessage: "Gagal menerbitkan tiket walk-in" });
    }

    const result = data as {
      reservation: { id: string; participant_email: string; order_code?: string };
      ticket: { id: string; ticket_token: string };
    };

    const syncedFinanceTx = await syncEventRevenueToUnitWallet(admin, eventId);

    let emailDelivery: { status: string; error: string | null } | null = null;
    if (result.ticket?.id && result.ticket?.ticket_token) {
      try {
        emailDelivery = await scheduleIssuedTicketEmail({
          ticketId: result.ticket.id,
          ticketToken: result.ticket.ticket_token,
          recipientEmail: parsed.participant_email,
          request,
          sentBy: auth.userId,
        });
      } catch (cause) {
        emailDelivery = {
          status: "failed",
          error: cause instanceof Error ? cause.message : "Email gagal dikirim",
        };
      }
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await Promise.all([
      recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "CREATE_WALKIN_TICKET",
        resourceType: "TicketReservation",
        resourceId: result.reservation.id,
        beforeState: null,
        afterState: {
          order_code: result.reservation.order_code,
          ticket_token: result.ticket.ticket_token,
          payment_method: parsed.payment_method,
        },
      }),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "menerbitkan tiket Walk-in OTS",
        target: `${parsed.participant_name} (${parsed.participant_nim})`,
        module: "Event",
        projectId: scope.project_id,
      }),
    ]);

    return apiOk(
      {
        reservation: result.reservation,
        ticket: result.ticket,
        email_delivery: emailDelivery,
        synced_transaction: syncedFinanceTx,
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
