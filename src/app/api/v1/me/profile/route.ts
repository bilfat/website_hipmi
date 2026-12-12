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

const emptyStringToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

const profilePatchSchema = z
  .object({
    name: z.string().trim().min(2, "Nama minimal 2 karakter").max(150).optional(),
    phone: z
      .preprocess(emptyStringToNull, z.string().trim().max(30).nullable())
      .optional(),
    faculty_id: z
      .preprocess(emptyStringToNull, z.string().uuid().nullable())
      .optional(),
    study_program_id: z
      .preprocess(emptyStringToNull, z.string().uuid().nullable())
      .optional(),
    study_program: z
      .preprocess(emptyStringToNull, z.string().trim().max(150).nullable())
      .optional(),
    batch_year: z
      .preprocess(emptyStringToNull, z.string().trim().max(16).nullable())
      .optional(),
    avatar_key: z
      .preprocess(emptyStringToNull, z.string().trim().max(300).nullable())
      .optional(),
  })
  .strict();

function isValidAvatarObjectKey(userId: string, key: string): boolean {
  if (
    key.includes("..") ||
    key.includes("\\") ||
    key.startsWith("/") ||
    /[\u0000-\u001f\u007f]/.test(key)
  ) {
    return false;
  }
  const expectedPrefix = `avatars/${userId}/`;
  return key.startsWith(expectedPrefix) && key.length > expectedPrefix.length;
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth(request);
    const rawBody = await parseJsonBody(request);
    const parsed = profilePatchSchema.parse(rawBody);

    const updates: Record<string, string | null> = {};
    if (parsed.name !== undefined) updates.name = parsed.name;
    if (parsed.phone !== undefined) updates.phone = parsed.phone;
    if (parsed.faculty_id !== undefined) updates.faculty_id = parsed.faculty_id;
    if (parsed.study_program_id !== undefined) {
      updates.study_program_id = parsed.study_program_id;
    }
    if (parsed.study_program !== undefined) {
      updates.study_program = parsed.study_program;
    }
    if (parsed.batch_year !== undefined) updates.batch_year = parsed.batch_year;
    if (parsed.avatar_key !== undefined) {
      if (
        parsed.avatar_key !== null &&
        !isValidAvatarObjectKey(auth.userId, parsed.avatar_key)
      ) {
        throw new ApiError(
          400,
          "avatar_key tidak valid atau bukan milik akun Anda",
          "INVALID_AVATAR_KEY",
        );
      }
      updates.avatar_key = parsed.avatar_key;
    }

    if (Object.keys(updates).length === 0) {
      throw new ApiError(
        400,
        "Minimal satu kolom profil harus disertakan untuk diperbarui",
        "EMPTY_UPDATE",
      );
    }

    const admin = createSupabaseAdminClient();
    const { error } = await admin
      .from("profiles")
      .update(updates)
      .eq("id", auth.userId)
      .select("id")
      .maybeSingle();

    if (error) {
      throw new ApiError(
        400,
        "Gagal memperbarui data profil",
        "PROFILE_UPDATE_FAILED",
      );
    }

    const profile = await fetchMappedUserProfile(auth.userId);
    if (!profile) {
      throw new ApiError(404, "Profil tidak ditemukan", "NOT_FOUND");
    }

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName: profile.name,
      action: "memperbarui data profil pribadi",
      target: profile.email,
      module: "Profil Saya",
    });

    return apiOk({ profile });
  } catch (error) {
    return apiError(error);
  }
}
