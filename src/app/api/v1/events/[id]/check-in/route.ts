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
import { formatCheckInDateTimeWib } from "@/lib/ticket-checkin-time";

export const dynamic = "force-dynamic";

const checkInSchema = z
  .object({
    ticket_token: z.string().trim().min(3).max(120).optional(),
    participant_nim: z.string().trim().min(3).max(40).optional(),
    method: z.enum(["qr_scan", "manual", "manual_token"]).optional().default("qr_scan"),
    notes: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine(
    (v) => Boolean(v.ticket_token || v.participant_nim),
    "Kode tiket atau NIM wajib diisi",
  );

function escapeLikeExact(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canScanAttendance) {
      throw new ApiError(
        403,
        "Anda tidak memiliki izin memeriksa presensi event",
        "FORBIDDEN",
      );
    }

    const { id: eventId } = await context.params;
    assertValidId(eventId, "Event ID");
    const nim = (new URL(request.url).searchParams.get("nim") || "").trim();
    if (!nim) {
      throw new ApiError(400, "Parameter NIM wajib diisi", "NIM_REQUIRED");
    }

    const admin = createSupabaseAdminClient();
    assertCanScanEvent(auth.perms, await fetchEventScope(admin, eventId));

    const { data: tickets, error } = await admin
      .from("issued_tickets")
      .select(
        "id, event_id, reservation_id, ticket_token, participant_name, participant_nim, participant_email, is_checked_in, checked_in_at, ticket_reservations(order_code, participant_faculty, participant_study_program), event_ticket_types(name)",
      )
      .eq("event_id", eventId)
      .ilike("participant_nim", escapeLikeExact(nim))
      .limit(5);

    if (error) {
      throw new ApiError(500, "Gagal mencari data peserta", "LOOKUP_FAILED");
    }

    return apiOk({ tickets: tickets ?? [] });
  } catch (error) {
    return apiError(error);
  }
}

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

    let ticketRow: Record<string, unknown> | null = null;
    let fetchErr: { message: string } | null = null;

    if (parsed.ticket_token) {
      const res = await admin
        .from("issued_tickets")
        .select("*")
        .eq("ticket_token", parsed.ticket_token)
        .maybeSingle();
      ticketRow = (res.data as Record<string, unknown> | null) ?? null;
      fetchErr = res.error;
    } else if (parsed.participant_nim) {
      const res = await admin
        .from("issued_tickets")
        .select("*")
        .eq("event_id", eventId)
        .ilike("participant_nim", escapeLikeExact(parsed.participant_nim))
        .maybeSingle();
      ticketRow = (res.data as Record<string, unknown> | null) ?? null;
      fetchErr = res.error;
    }

    if (fetchErr || !ticketRow) {
      throw new ApiError(404, "Tiket peserta tidak ditemukan pada event ini", "TICKET_NOT_FOUND");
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
      const checkedInLabel =
        formatCheckInDateTimeWib(ticket.checked_in_at) ?? "sebelumnya";
      throw new ApiError(
        409,
        `Tiket sudah digunakan untuk check-in pada ${checkedInLabel}`,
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
      .select("*, event_ticket_types(id, name, price)")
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
