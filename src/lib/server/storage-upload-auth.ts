import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import { assertReservationAccess } from "@/lib/server/guest-reservation-access";
import { ApiError, requireAuth } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import {
  canUploadCategory,
  resolveUploadProjectOwnership,
  type ValidateObjectKeyInput,
  validateAndBuildObjectKey,
} from "@/lib/server/r2";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  readTicketClaimCookie,
  verifyTicketClaimToken,
} from "@/lib/server/ticket-claim-access";

/**
 * Shared validation, rate-limiting, authentication, and entity-ownership authorization
 * used by both `/api/v1/storage/presign-upload` and `/api/v1/storage/upload`.
 */
export async function authorizeStorageUploadRequest(
  request: Request,
  input: ValidateObjectKeyInput,
): Promise<void> {
  if (
    input.category === "ticket_payment_proof" ||
    input.category === "medpart_submission"
  ) {
    await enforcePublicRateLimit(request, `storage-${input.category}`, 20, 600);
  }

  validateAndBuildObjectKey(input);

  if (input.category === "ticket_payment_proof") {
    const admin = createSupabaseAdminClient();
    const { data: reservation, error } = await admin
      .from("ticket_reservations")
      .select(
        "id, event_id, user_id, participant_nim, payment_status, registration_status, reservation_expires_at",
      )
      .eq("id", input.entityId)
      .maybeSingle();

    if (error || !reservation) {
      throw new ApiError(404, "Reservasi tidak ditemukan", "NOT_FOUND");
    }

    const claimOk = verifyTicketClaimToken(
      readTicketClaimCookie(request),
      (reservation as { participant_nim?: string }).participant_nim ?? "",
    );
    if (!claimOk) {
      await assertReservationAccess(request, reservation);
    }

    const isInitialUpload =
      reservation.payment_status === "unpaid" &&
      reservation.registration_status === "reserved" &&
      new Date(reservation.reservation_expires_at).getTime() > Date.now();
    const isRejectedReupload =
      reservation.payment_status === "rejected" &&
      reservation.registration_status !== "expired" &&
      reservation.registration_status !== "cancelled";

    if (!isInitialUpload && !isRejectedReupload) {
      throw new ApiError(
        409,
        "Reservasi tidak menerima bukti pembayaran",
        "INVALID_RESERVATION_STATUS",
      );
    }
    return;
  }

  if (input.category === "medpart_submission") {
    return;
  }

  const auth = await requireAuth(request);
  const ownership = await resolveUploadProjectOwnership(
    auth.perms,
    input.category,
    input.entityId,
  );
  if (
    !canUploadCategory(auth.perms, input.category, input.entityId, ownership)
  ) {
    throw new ApiError(
      403,
      "FORBIDDEN: You are not authorized to upload files for this category",
      "FORBIDDEN",
    );
  }

  if (
    (input.category === "event_poster" || input.category === "event_qris") &&
    !auth.perms.canManageEvents &&
    !auth.perms.isSystemAdmin
  ) {
    throw new ApiError(403, "Anda tidak berwenang mengunggah aset event", "FORBIDDEN");
  }

  if (
    (input.category === "event_poster" || input.category === "event_qris") &&
    input.entityId !== "event-new"
  ) {
    const admin = createSupabaseAdminClient();
    assertCanManageEvent(auth.perms, await fetchEventScope(admin, input.entityId));
  }

  if (input.category === "business_image" && input.entityId !== auth.userId) {
    const admin = createSupabaseAdminClient();
    const { data: business, error } = await admin
      .from("cadre_businesses")
      .select("id, owner_user_id")
      .eq("id", input.entityId)
      .maybeSingle();
    if (error || !business) {
      throw new ApiError(404, "Bisnis tidak ditemukan", "NOT_FOUND");
    }
    if (
      business.owner_user_id !== auth.userId &&
      !auth.perms.canManageBusinesses
    ) {
      throw new ApiError(
        403,
        "Anda tidak berwenang mengubah gambar bisnis ini",
        "FORBIDDEN",
      );
    }
  }

  if (input.category === "finance_disbursement_proof") {
    const admin = createSupabaseAdminClient();
    const { data: fund, error } = await admin
      .from("fund_requests")
      .select("id, cabinet_id, status")
      .eq("id", input.entityId)
      .maybeSingle();
    if (error || !fund) {
      throw new ApiError(404, "Pengajuan dana tidak ditemukan", "NOT_FOUND");
    }
    assertActiveCabinetScope(auth.perms, fund.cabinet_id);
    if (!["approved", "partially_disbursed"].includes(fund.status)) {
      throw new ApiError(
        409,
        "Pengajuan dana belum dapat dicairkan",
        "INVALID_FUND_STATUS",
      );
    }
  }
}
