import { z } from "zod";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { recordActivityLog } from "@/lib/server/logging";
import { createSupabaseServerClient } from "@/lib/server/supabase";

const resetPasswordSchema = z.object({
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(128),
});

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request);
    const parsed = resetPasswordSchema.parse(rawBody);

    const supabase = await createSupabaseServerClient();
    const { data: sessionUser, error: userError } = await supabase.auth.getUser();

    if (userError || !sessionUser?.user) {
      throw new ApiError(
        401,
        "Sesi pemulihan kata sandi tidak valid atau telah kedaluwarsa",
        "UNAUTHORIZED",
      );
    }

    const { data, error } = await supabase.auth.updateUser({
      password: parsed.password,
    });

    if (error) {
      throw new ApiError(
        400,
        error.message || "Gagal memperbarui kata sandi",
        "PASSWORD_UPDATE_FAILED",
      );
    }

    await recordActivityLog({
      actorUserId: sessionUser.user.id,
      actorName:
        (sessionUser.user.user_metadata?.name as string | undefined) ??
        sessionUser.user.email ??
        "Pengguna",
      action: "memperbarui kata sandi akun",
      target: sessionUser.user.email ?? sessionUser.user.id,
      module: "Pengaturan Akun",
    });

    return apiOk({
      updated: true,
      user: data.user,
    });
  } catch (error) {
    return apiError(error);
  }
}
