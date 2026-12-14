import { z } from "zod";
import {
  assertValidId,
  parseOptionalJsonBody,
  requireCadreVerifier,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  fetchMappedUserProfile,
  PROFILE_SELECT_COLUMNS,
  type RawProfileRow,
} from "@/lib/server/bootstrap";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import {
  createUserNotification,
  recordActivityLog,
  recordAuditLog,
} from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const rejectCadreSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const { id } = await context.params;
    assertValidId(id, "Cadre ID");

    const rawBody = await parseOptionalJsonBody(request);
    const parsed = rejectCadreSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const { data: targetRow, error: fetchErr } = await admin
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      throwMappedDbError(fetchErr, {
        defaultMessage: "Gagal memuat profil kandidat kader",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Akun kandidat tidak ditemukan",
      });
    }
    if (!targetRow) {
      throw new ApiError(
        404,
        "Akun kandidat tidak ditemukan",
        "USER_NOT_FOUND",
      );
    }

    const target = targetRow as RawProfileRow;

    // Preserve profiles.nim intact per locked architecture decision
    const { error: updateErr } = await admin
      .from("profiles")
      .update({
        cadre_status: "rejected",
      })
      .eq("id", target.id);

    if (updateErr) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal menolak verifikasi kader",
      });
    }

    const updatedCadre = await fetchMappedUserProfile(target.id);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await Promise.all([
      createUserNotification({
        userId: target.id,
        category: "cadre",
        title: "Verifikasi Keanggotaan Kader Ditolak",
        message: parsed.reason
          ? `Pengajuan verifikasi kader Anda belum dapat disetujui (${parsed.reason}). Hubungi PSDM atau Admin Sistem jika ada ketidaksesuaian NIM.`
          : "Pengajuan verifikasi kader Anda belum dapat disetujui. Hubungi PSDM atau Admin Sistem untuk klarifikasi NIM.",
        sourceRoute: "/personal/profil",
      }),
      recordAuditLog({
        actorId: auth.userId,
        actorName,
        action: "REJECT_CADRE_VERIFICATION",
        resourceType: "User",
        resourceId: target.id,
        beforeState: {
          cadre_status: target.cadre_status,
          nim: target.nim,
        },
        afterState: {
          cadre_status: "rejected",
          nim: target.nim,
          reason: parsed.reason ?? null,
        },
      }),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "menolak verifikasi kader",
        target: `${target.name} (NIM: ${target.nim ?? "-"})`,
        module: "Verifikasi Kader",
      }),
    ]);

    return apiOk({ cadre: updatedCadre });
  } catch (error) {
    return apiError(error);
  }
}
