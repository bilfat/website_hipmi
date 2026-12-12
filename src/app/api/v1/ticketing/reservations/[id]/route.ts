import { z } from "zod";
import { assertValidId } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const submitProofSchema = z
  .object({
    proof_object_key: z.string().trim().min(3).max(300),
    proof_file_name: z.string().trim().min(1).max(200),
  })
  .strict();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    assertValidId(id, "Reservation ID");
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("ticket_reservations")
      .select(
        "id, event_id, ticket_type_id, participant_name, participant_nim, participant_email, amount, status, reservation_expires_at, proof_file_name, proof_submitted_at, rejection_reason, created_at, issued_tickets(id, ticket_token, is_checked_in)",
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Reservasi tidak ditemukan", "NOT_FOUND");
    }

    return apiOk({ reservation: data });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    assertValidId(id, "Reservation ID");
    const parsed = submitProofSchema.parse(await parseJsonBody(request));

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("ticket_reservations")
      .select("id, status, reservation_expires_at")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError(404, "Reservasi tidak ditemukan", "NOT_FOUND");
    }

    const row = existing as {
      id: string;
      status: string;
      reservation_expires_at: string;
    };
    if (!["pending_payment", "rejected"].includes(row.status)) {
      throw new ApiError(
        409,
        "Bukti pembayaran tidak dapat diunggah untuk status reservasi saat ini",
        "INVALID_RESERVATION_STATUS",
      );
    }

    const { data, error } = await admin
      .from("ticket_reservations")
      .update({
        proof_object_key: parsed.proof_object_key,
        proof_file_name: parsed.proof_file_name,
        proof_submitted_at: new Date().toISOString(),
        status: "pending_verification",
      })
      .eq("id", row.id)
      .select("id, status, proof_file_name, proof_submitted_at")
      .single();

    if (error || !data) {
      throw new ApiError(500, "Gagal menyimpan bukti pembayaran", "UPLOAD_SAVE_FAILED");
    }

    return apiOk({ reservation: data });
  } catch (error) {
    return apiError(error);
  }
}
