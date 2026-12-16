import { assertValidId } from "@/lib/server/admin-domain";
import { assertCanViewEventOps, fetchEventScope } from "@/lib/server/event-access";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createPresignedDownloadUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; resId: string }> },
) {
  try {
    const auth = await requireAuth(request);
    if (
      auth.perms.isBendum ||
      (!auth.perms.isTopManagement &&
        !auth.perms.isSekum &&
        !auth.perms.isKabid &&
        !auth.perms.canVerifyTicketPayment &&
        !auth.perms.canManageEvents &&
        !auth.perms.isSystemAdmin)
    ) {
      throw new ApiError(403, "Anda tidak memiliki izin melihat bukti pembayaran", "FORBIDDEN");
    }

    const { id, resId } = await context.params;
    assertValidId(id, "Event ID");
    assertValidId(resId, "Reservation ID");

    const admin = createSupabaseAdminClient();
    assertCanViewEventOps(auth.perms, await fetchEventScope(admin, id));

    const { data: reservation, error } = await admin
      .from("ticket_reservations")
      .select("id, event_id, proof_object_key")
      .eq("id", resId)
      .eq("event_id", id)
      .maybeSingle();

    if (error || !reservation) {
      throw new ApiError(404, "Reservasi event tidak ditemukan", "NOT_FOUND");
    }

    const proofKey = (reservation as { proof_object_key?: string | null }).proof_object_key;
    if (!proofKey || proofKey.trim().length === 0) {
      throw new ApiError(404, "Bukti pembayaran belum diunggah", "PROOF_NOT_FOUND");
    }

    if (proofKey.startsWith("http://") || proofKey.startsWith("https://")) {
      return apiOk({ downloadUrl: proofKey, expiresInSeconds: 0 });
    }

    const signed = await createPresignedDownloadUrl(proofKey);
    const response = apiOk(signed);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
