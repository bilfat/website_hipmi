import { z } from "zod";
import { assertValidId } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { assertReservationAccess } from "@/lib/server/guest-reservation-access";
import { resolvePublicAssetUrl, sanitizePrivateObjectKey } from "@/lib/server/r2";
import {
  readTicketClaimCookie,
  verifyTicketClaimToken,
} from "@/lib/server/ticket-claim-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { safePurgeExpiredTicketReservations } from "@/lib/server/ticket-reservation-cleanup";

export const dynamic = "force-dynamic";

const submitProofSchema = z
  .object({
    proof_object_key: z.string().trim().min(3).max(300),
    proof_file_name: z.string().trim().min(1).max(200),
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await enforcePublicRateLimit(request, "ticket-reservation-read", 60, 60);
    const { id } = await context.params;
    assertValidId(id, "Reservation ID");
    const admin = createSupabaseAdminClient();
    await safePurgeExpiredTicketReservations(admin);
    const { data, error } = await admin
      .from("ticket_reservations")
      .select(
        "id, event_id, ticket_type_id, user_id, participant_name, participant_nim, participant_email, participant_phone, participant_faculty, participant_study_program, amount, payment_status, registration_status, reservation_expires_at, proof_file_name, proof_submitted_at, rejection_reason, created_at, issued_tickets(id, ticket_token, is_checked_in), events(title, qris_image_key)",
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Reservasi tidak ditemukan", "NOT_FOUND");
    }

    const claimOk = verifyTicketClaimToken(
      readTicketClaimCookie(request),
      (data as { participant_nim?: string }).participant_nim ?? "",
    );
    if (!claimOk) {
      await assertReservationAccess(request, data);
    }
    const {
      user_id: _userId,
      events: rawEvent,
      issued_tickets: rawIssuedTickets,
      ...reservation
    } = data as Record<string, unknown> & {
      events?: { title?: string | null; qris_image_key?: string | null } | Array<{ title?: string | null; qris_image_key?: string | null }> | null;
      issued_tickets?: unknown;
    };
    const linkedEvent = Array.isArray(rawEvent) ? rawEvent[0] : rawEvent;
    const eventQrisUrl = resolvePublicAssetUrl(linkedEvent?.qris_image_key ?? null) ?? null;
    const normalizedIssuedTickets = Array.isArray(rawIssuedTickets)
      ? rawIssuedTickets
      : rawIssuedTickets && typeof rawIssuedTickets === "object"
        ? [rawIssuedTickets]
        : [];

    const response = apiOk({
      reservation: {
        ...reservation,
        issued_tickets: normalizedIssuedTickets,
        event_title: linkedEvent?.title ?? null,
        event_qris_url: eventQrisUrl,
      },
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await enforcePublicRateLimit(request, "ticket-reservation-proof", 15, 600);
    const { id } = await context.params;
    assertValidId(id, "Reservation ID");
    const parsed = submitProofSchema.parse(await parseJsonBody(request));
    const objectKey = sanitizePrivateObjectKey(parsed.proof_object_key);
    if (!objectKey.startsWith(`tickets/${id}/`)) {
      throw new ApiError(400, "Bukti pembayaran tidak sesuai reservasi", "INVALID_PROOF_KEY");
    }

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("ticket_reservations")
      .select("id, event_id, user_id, participant_nim, payment_status, registration_status, reservation_expires_at")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Reservasi tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      event_id: string;
      user_id: string | null;
      participant_nim?: string;
      payment_status: string;
      registration_status: string;
      reservation_expires_at: string;
    };
    const claimOk = verifyTicketClaimToken(
      readTicketClaimCookie(request),
      row.participant_nim ?? "",
    );
    if (!claimOk) {
      await assertReservationAccess(request, row);
    }
    const canUploadInitial =
      row.payment_status === "unpaid" &&
      row.registration_status === "reserved" &&
      new Date(row.reservation_expires_at).getTime() > Date.now();

    if (!canUploadInitial) {
      throw new ApiError(
        409,
        "Bukti pembayaran tidak dapat diunggah untuk status reservasi saat ini. Silakan lakukan pemesanan tiket ulang.",
        "INVALID_RESERVATION_STATUS",
      );
    }

    const { data, error } = await admin
      .from("ticket_reservations")
      .update({
        proof_object_key: parsed.proof_object_key,
        proof_file_name: parsed.proof_file_name,
        proof_submitted_at: new Date().toISOString(),
        payment_status: "pending_verification",
        registration_status: "pending_verification",
        rejection_reason: null,
      })
      .eq("id", row.id)
      .eq("payment_status", "unpaid")
      .select("id, payment_status, registration_status, proof_file_name, proof_submitted_at")
      .single();

    if (error || !data) {
      throw new ApiError(500, "Gagal menyimpan bukti pembayaran", "UPLOAD_SAVE_FAILED");
    }

    return apiOk({ reservation: data });
  } catch (error) {
    return apiError(error);
  }
}
