import { z } from "zod";
import { assertValidId } from "@/lib/server/admin-domain";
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
import { assertCanScanEvent, fetchEventScope } from "@/lib/server/event-access";

export const dynamic = "force-dynamic";

const checkInSchema = z
  .object({
    ticket_token: z.string().trim().min(3).max(120),
    method: z.enum(["qr_scan", "manual", "manual_token"]).optional().default("qr_scan"),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canScanAttendance) {
      throw new ApiError(
        403,
        "Anda tidak memiliki izin melakukan scan presensi event",
        "FORBIDDEN",
      );
    }

    const { id: eventId } = await context.params;
    assertValidId(eventId, "Event ID");
    const parsed = checkInSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    assertCanScanEvent(auth.perms, await fetchEventScope(admin, eventId));
    const { data: ticketRow, error: fetchErr } = await admin
      .from("issued_tickets")
      .select("*")
      .eq("ticket_token", parsed.ticket_token)
      .maybeSingle();

    if (fetchErr || !ticketRow) {
      throw new ApiError(404, "Tiket tidak ditemukan", "TICKET_NOT_FOUND");
    }

    const ticket = ticketRow as {
      id: string;
      event_id: string;
      ticket_token: string;
      participant_name: string;
      participant_nim: string;
      is_checked_in: boolean;
      checked_in_at: string | null;
    };

    // Enforce event-unique barcode isolation against cross-event scans
    if (ticket.event_id !== eventId) {
      throw new ApiError(
        409,
        "Tiket ini terdaftar untuk event lain dan tidak berlaku di event ini",
        "WRONG_EVENT_TICKET",
      );
    }

    if (ticket.is_checked_in) {
      throw new ApiError(
        409,
        `Tiket sudah digunakan untuk check-in pada ${ticket.checked_in_at ?? "sebelumnya"}`,
        "ALREADY_CHECKED_IN",
      );
    }

    const normalizedMethod = parsed.method === "qr_scan" ? "qr_scan" : "manual";
    const now = new Date().toISOString();
    const { data: updated, error: updateErr } = await admin
      .from("issued_tickets")
      .update({
        is_checked_in: true,
        checked_in_at: now,
        check_in_operator_id: auth.userId,
        check_in_method: normalizedMethod,
        check_in_notes: parsed.notes ?? null,
      })
      .eq("id", ticket.id)
      .eq("is_checked_in", false)
      .select("*")
      .maybeSingle();

    if (updateErr) {
      throw new ApiError(500, "Gagal menyimpan presensi check-in", "CHECK_IN_FAILED");
    }
    if (!updated) {
      throw new ApiError(409, "Tiket sudah digunakan untuk check-in", "ALREADY_CHECKED_IN");
    }

    const actorName = await resolveActorName(admin, auth.userId, auth.email);
    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CHECK_IN_TICKET",
      resourceType: "IssuedTicket",
      resourceId: ticket.id,
      beforeState: { is_checked_in: false },
      afterState: { is_checked_in: true, method: normalizedMethod },
    });

    return apiOk({ ticket: updated });
  } catch (error) {
    return apiError(error);
  }
}
