import { z } from "zod";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { recordActivityLog } from "@/lib/server/logging";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/server/supabase";
import { safePurgeExpiredUnverifiedAccounts } from "@/lib/server/unverified-cleanup";

export const dynamic = "force-dynamic";

const verifyEmailSchema = z
  .object({
    token_hash: z.string().trim().min(10, "Token verifikasi tidak valid"),
    type: z.enum(["signup", "magiclink", "email"]).default("signup"),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request);
    const parsed = verifyEmailSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    await safePurgeExpiredUnverifiedAccounts(admin);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: parsed.token_hash,
      type: parsed.type,
    });

    if (error || !data?.user) {
      throw new ApiError(
        400,
        "Tautan verifikasi tidak valid atau batas waktu 30 menit telah berakhir. Akun yang belum diverifikasi dalam 30 menit dihapus permanen otomatis — silakan daftar ulang.",
        "INVALID_VERIFICATION_TOKEN",
      );
    }

    // Fetch updated profile (trigger handle_auth_user_email_confirmed already ran)
    const { data: profile } = await admin
      .from("profiles")
      .select("id, name, email, nim, account_status, cadre_status, member_id")
      .eq("id", data.user.id)
      .maybeSingle();

    const prof = profile as {
      id: string;
      name: string;
      email: string;
      nim: string | null;
      account_status: string;
      cadre_status: string;
      member_id: string | null;
    } | null;

    await recordActivityLog({
      actorUserId: data.user.id,
      actorName: prof?.name || data.user.email || "Pengguna",
      action: "memverifikasi alamat email akun",
      target: prof?.email || data.user.email || data.user.id,
      module: "Autentikasi",
    });

    return apiOk({
      verified: true,
      user: {
        id: data.user.id,
        email: data.user.email,
      },
      cadreVerified: prof?.cadre_status === "verified",
      memberId: prof?.member_id ?? null,
    });
  } catch (error) {
    return apiError(error);
  }
}
