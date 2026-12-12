import { z } from "zod";
import { getAppUrl } from "@/lib/server/env";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { recordActivityLog } from "@/lib/server/logging";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/server/supabase";

const optionalUuid = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  z.string().uuid().optional().nullable(),
);

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (val) => {
      if (typeof val === "number") return String(val);
      if (typeof val === "string" && val.trim() === "") return undefined;
      return val;
    },
    z.string().trim().max(max).optional().nullable(),
  );

const registerBodySchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(150),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Format email tidak valid")),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(128),
  nim: z.string().trim().min(3, "NIM minimal 3 karakter").max(40),
  phone: optionalTrimmed(30),
  faculty_id: optionalUuid,
  study_program_id: optionalUuid,
  study_program: optionalTrimmed(150),
  batch_year: optionalTrimmed(16),
});

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request);
    const parsed = registerBodySchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const { data: existingNim, error: nimCheckError } = await admin
      .from("profiles")
      .select("id")
      .ilike("nim", escapeLikePattern(parsed.nim))
      .limit(1)
      .maybeSingle();

    if (nimCheckError) {
      throw new ApiError(
        500,
        "Gagal memverifikasi ketersediaan NIM",
        "NIM_CHECK_FAILED",
      );
    }

    if (existingNim) {
      throw new ApiError(
        409,
        "NIM ini sudah terdaftar dalam sistem",
        "NIM_ALREADY_EXISTS",
      );
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: parsed.email,
      password: parsed.password,
      options: {
        emailRedirectTo: `${getAppUrl()}/api/v1/auth/callback`,
        data: {
          name: parsed.name,
          nim: parsed.nim,
          ...(parsed.phone ? { phone: parsed.phone } : {}),
          ...(parsed.faculty_id ? { faculty_id: parsed.faculty_id } : {}),
          ...(parsed.study_program_id
            ? { study_program_id: parsed.study_program_id }
            : {}),
          ...(parsed.study_program
            ? { study_program: parsed.study_program }
            : {}),
          ...(parsed.batch_year ? { batch_year: parsed.batch_year } : {}),
        },
      },
    });

    if (error) {
      if (/already.*(registered|exists)|duplicate/i.test(error.message)) {
        throw new ApiError(
          409,
          "Email ini sudah terdaftar dalam sistem",
          "EMAIL_ALREADY_EXISTS",
        );
      }
      throw new ApiError(
        400,
        error.message || "Pendaftaran akun gagal",
        "SIGNUP_FAILED",
      );
    }

    if (
      !data.user ||
      (Array.isArray(data.user.identities) && data.user.identities.length === 0)
    ) {
      throw new ApiError(
        409,
        "Email ini sudah terdaftar dalam sistem",
        "EMAIL_ALREADY_EXISTS",
      );
    }

    await recordActivityLog({
      actorUserId: data.user.id,
      actorName: parsed.name,
      action: "mendaftarkan akun baru",
      target: parsed.email,
      module: "Autentikasi",
    });

    return apiOk(
      {
        user: data.user,
        requiresEmailVerification: !data.session,
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
