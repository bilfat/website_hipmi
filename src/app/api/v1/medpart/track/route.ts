import { z } from "zod";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const trackQuerySchema = z.object({
  code: z.string().trim().min(4, "Kode tracking tidak valid").max(40),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Masukkan email pendaftar yang valid sebagai verifikasi kepemilikan")),
});

function escapeLikeExact(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function GET(request: Request) {
  try {
    await enforcePublicRateLimit(request, "medpart-track", 20, 600);
    const { searchParams } = new URL(request.url);
    const parsed = trackQuerySchema.parse({
      code: searchParams.get("code") ?? "",
      email: searchParams.get("email") ?? "",
    });

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("medpart_submissions")
      .select(
        "tracking_code, applicant_name, organization, event_name, package_type, package_name_snapshot, amount, requested_publish_date, status, reviewer_notes, published_at, created_at",
      )
      .ilike("tracking_code", escapeLikeExact(parsed.code))
      .ilike("contact_email", escapeLikeExact(parsed.email))
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new ApiError(500, "Gagal memeriksa status pengajuan media partner", "TRACK_QUERY_FAILED");
    }

    if (!data) {
      throw new ApiError(
        404,
        "Pengajuan tidak ditemukan atau email pendaftar tidak cocok dengan kode tracking tersebut.",
        "MEDPART_NOT_FOUND",
      );
    }

    return apiOk({ submission: data });
  } catch (error) {
    return apiError(error);
  }
}
