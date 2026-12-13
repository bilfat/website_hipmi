import { z } from "zod";
import { fetchMappedUserProfile } from "@/lib/server/bootstrap";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { resolveServerPermissions } from "@/lib/server/permissions";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseServerClient } from "@/lib/server/supabase";

const loginBodySchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Format email tidak valid")),
  password: z.string().min(1, "Kata sandi wajib diisi").max(128),
});

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "auth-login", 20, 600);
    const rawBody = await parseJsonBody(request);
    const parsed = loginBodySchema.parse(rawBody);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.email,
      password: parsed.password,
    });

    if (error || !data?.user) {
      if (error?.message?.toLowerCase().includes("email not confirmed")) {
        throw new ApiError(
          403,
          "Email belum diverifikasi. Silakan cek kotak masuk email Anda.",
          "EMAIL_NOT_VERIFIED",
        );
      }
      throw new ApiError(
        401,
        "Email atau kata sandi salah",
        "INVALID_CREDENTIALS",
      );
    }

    const profile = await fetchMappedUserProfile(data.user.id);

    if (!profile) {
      await supabase.auth.signOut();
      throw new ApiError(
        403,
        "Profil akun tidak ditemukan",
        "PROFILE_NOT_FOUND",
      );
    }

    if (profile.account_status === "suspended") {
      await supabase.auth.signOut();
      throw new ApiError(
        403,
        "Akun Anda ditangguhkan oleh administrator sistem",
        "ACCOUNT_SUSPENDED",
        { account_status: profile.account_status },
      );
    }

    if (profile.account_status === "inactive") {
      await supabase.auth.signOut();
      throw new ApiError(
        403,
        "Akun Anda sedang berstatus tidak aktif",
        "ACCOUNT_INACTIVE",
        { account_status: profile.account_status },
      );
    }

    if (profile.account_status === "verification_pending") {
      await supabase.auth.signOut();
      throw new ApiError(
        403,
        "Akun Anda masih menunggu verifikasi email",
        "ACCOUNT_VERIFICATION_PENDING",
        { account_status: profile.account_status },
      );
    }

    const perms = await resolveServerPermissions(data.user.id);
    const defaultDashboard = perms.isSystemAdmin
      ? "/admin/cabinets"
      : perms.canAccessOrganization
        ? "/organization/dashboard"
        : perms.isPureProjectManager
          ? "/personal/aktivitas?tab=proker"
          : "/personal/dashboard";

    return apiOk({
      user: data.user,
      profile,
      permissions: perms,
      default_dashboard: defaultDashboard,
    });
  } catch (error) {
    return apiError(error);
  }
}
