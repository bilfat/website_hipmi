import { z } from "zod";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { assertReservationAccess } from "@/lib/server/guest-reservation-access";
import {
  readTicketClaimCookie,
  verifyTicketClaimToken,
} from "@/lib/server/ticket-claim-access";
import { assertCanManageEvent, fetchEventScope } from "@/lib/server/event-access";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  canUploadCategory,
  createPresignedUploadUrl,
  ENTITY_ID_REGEX,
  resolveUploadProjectOwnership,
  UPLOAD_CATEGORIES,
  validateAndBuildObjectKey,
} from "@/lib/server/r2";

const presignUploadBodySchema = z.object({
  category: z.enum(UPLOAD_CATEGORIES),
  entityId: z
    .string()
    .regex(ENTITY_ID_REGEX, "entityId must be 1-64 alphanumeric, '_' or '-' characters"),
  mimeType: z.string().trim().min(1).max(128),
  sizeBytes: z.number().int().positive(),
  fileName: z.string().min(1).max(255),
});

export async function POST(request: Request) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new ApiError(400, "Invalid JSON request body", "INVALID_JSON");
    }

    const parsed = presignUploadBodySchema.parse(rawBody);
    if (parsed.category === "ticket_payment_proof" || parsed.category === "medpart_submission") {
      await enforcePublicRateLimit(request, `storage-${parsed.category}`, 20, 600);
    }
    validateAndBuildObjectKey(parsed);

    if (parsed.category === "ticket_payment_proof") {
      const admin = createSupabaseAdminClient();
      const { data: reservation, error } = await admin
        .from("ticket_reservations")
        .select("id, user_id, participant_nim, payment_status, registration_status, reservation_expires_at")
        .eq("id", parsed.entityId)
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
        throw new ApiError(409, "Reservasi tidak menerima bukti pembayaran", "INVALID_RESERVATION_STATUS");
      }
    } else if (parsed.category !== "medpart_submission") {
      const auth = await requireAuth(request);
      const ownership = await resolveUploadProjectOwnership(
        auth.perms,
        parsed.category,
        parsed.entityId,
      );
      if (
        !canUploadCategory(
          auth.perms,
          parsed.category,
          parsed.entityId,
          ownership,
        )
      ) {
        throw new ApiError(
          403,
          "FORBIDDEN: You are not authorized to upload files for this category",
          "FORBIDDEN",
        );
      }
      if (
        (parsed.category === "event_poster" || parsed.category === "event_qris") &&
        !auth.perms.canManageEvents && !auth.perms.isSystemAdmin
      ) {
        throw new ApiError(403, "Anda tidak berwenang mengunggah aset event", "FORBIDDEN");
      }
      if (
        (parsed.category === "event_poster" || parsed.category === "event_qris") &&
        parsed.entityId !== "event-new"
      ) {
        const admin = createSupabaseAdminClient();
        assertCanManageEvent(auth.perms, await fetchEventScope(admin, parsed.entityId));
      }
      if (parsed.category === "business_image" && parsed.entityId !== auth.userId) {
        const admin = createSupabaseAdminClient();
        const { data: business, error } = await admin.from("cadre_businesses")
          .select("id, owner_user_id")
          .eq("id", parsed.entityId).maybeSingle();
        if (error || !business) throw new ApiError(404, "Bisnis tidak ditemukan", "NOT_FOUND");
        if (business.owner_user_id !== auth.userId && !auth.perms.canManageBusinesses) {
          throw new ApiError(403, "Anda tidak berwenang mengubah gambar bisnis ini", "FORBIDDEN");
        }
      }
      if (parsed.category === "finance_disbursement_proof") {
        const admin = createSupabaseAdminClient();
        const { data: fund, error } = await admin.from("fund_requests")
          .select("id, cabinet_id, status")
          .eq("id", parsed.entityId).maybeSingle();
        if (error || !fund) throw new ApiError(404, "Pengajuan dana tidak ditemukan", "NOT_FOUND");
        assertActiveCabinetScope(auth.perms, fund.cabinet_id);
        if (!["approved", "partially_disbursed"].includes(fund.status)) {
          throw new ApiError(409, "Pengajuan dana belum dapat dicairkan", "INVALID_FUND_STATUS");
        }
      }
    }

    const result = await createPresignedUploadUrl(parsed);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
