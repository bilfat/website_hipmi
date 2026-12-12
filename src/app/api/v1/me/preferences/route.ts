import { z } from "zod";
import { fetchMappedUserProfile } from "@/lib/server/bootstrap";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

const preferencesPatchSchema = z
  .object({
    notif_in_app: z.boolean().optional(),
    notif_email: z.boolean().optional(),
    notif_event: z.boolean().optional(),
    two_factor_enabled: z.boolean().optional(),
  })
  .strict();

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth(request);
    const rawBody = await parseJsonBody(request);
    const parsed = preferencesPatchSchema.parse(rawBody);

    const updates: Record<string, boolean> = {};
    if (parsed.notif_in_app !== undefined) {
      updates.notif_in_app = parsed.notif_in_app;
    }
    if (parsed.notif_email !== undefined) {
      updates.notif_email = parsed.notif_email;
    }
    if (parsed.notif_event !== undefined) {
      updates.notif_event = parsed.notif_event;
    }
    if (parsed.two_factor_enabled !== undefined) {
      updates.two_factor_enabled = parsed.two_factor_enabled;
    }

    if (Object.keys(updates).length === 0) {
      throw new ApiError(
        400,
        "Minimal satu preferensi harus disertakan",
        "EMPTY_UPDATE",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: updatedRow, error } = await admin
      .from("profiles")
      .update(updates)
      .eq("id", auth.userId)
      .select("notif_in_app, notif_email, notif_event, two_factor_enabled")
      .maybeSingle();

    if (error) {
      throw new ApiError(
        400,
        "Gagal memperbarui preferensi akun",
        "PREFERENCES_UPDATE_FAILED",
      );
    }

    const profile = await fetchMappedUserProfile(auth.userId);
    if (!profile) {
      throw new ApiError(404, "Profil tidak ditemukan", "NOT_FOUND");
    }

    const row = (updatedRow ?? {}) as Partial<{
      notif_in_app: boolean;
      notif_email: boolean;
      notif_event: boolean;
      two_factor_enabled: boolean;
    }>;

    const preferences = {
      notif_in_app: row.notif_in_app ?? profile.notif_in_app,
      notif_email: row.notif_email ?? profile.notif_email,
      notif_event: row.notif_event ?? profile.notif_event,
      two_factor_enabled: row.two_factor_enabled ?? profile.two_factor_enabled,
    };

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName: profile.name,
      action: "memperbarui preferensi notifikasi & keamanan",
      target: profile.email,
      module: "Pengaturan Akun",
    });

    return apiOk({ preferences, profile });
  } catch (error) {
    return apiError(error);
  }
}
