import { z } from "zod";
import {
  buildEmailVerificationConfirmUrl,
  loadActiveCabinetEmailBranding,
} from "@/lib/server/auth-email";
import { sendAccountVerificationEmail } from "@/lib/server/brevo";
import { ApiError, apiError, apiOk, parseJsonBody } from "@/lib/server/http";
import { recordActivityLog } from "@/lib/server/logging";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { safePurgeExpiredUnverifiedAccounts } from "@/lib/server/unverified-cleanup";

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
    await enforcePublicRateLimit(request, "auth-register", 10, 600);
    const rawBody = await parseJsonBody(request);
    const parsed = registerBodySchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    await safePurgeExpiredUnverifiedAccounts(admin);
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

    const userMetadata = {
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
    };

    const { data, error } = await admin.auth.admin.generateLink({
      type: "signup",
      email: parsed.email,
      password: parsed.password,
      options: {
        data: userMetadata,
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

    if (!data?.user) {
      throw new ApiError(
        500,
        "Gagal membuat akun pengguna baru",
        "SIGNUP_FAILED",
      );
    }

    const hashedToken = data.properties?.hashed_token;
    if (!hashedToken) {
      throw new ApiError(
        500,
        "Gagal membuat tautan verifikasi email",
        "VERIFICATION_LINK_FAILED",
      );
    }

    const branding = await loadActiveCabinetEmailBranding(request);
    const verificationUrl = buildEmailVerificationConfirmUrl({
      tokenHash: hashedToken,
      type: "signup",
      email: parsed.email,
      request,
    });

    let emailSent = true;
    try {
      await sendAccountVerificationEmail({
        toEmail: parsed.email,
        recipientName: parsed.name,
        nim: parsed.nim,
        cabinetName: branding.cabinetName,
        hipmiLogoUrl: branding.hipmiLogoUrl,
        cabinetLogoUrl: branding.cabinetLogoUrl,
        verificationUrl,
      });
    } catch (mailError) {
      emailSent = false;
      console.error("[auth/register] Failed to send Brevo verification email:", mailError);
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
        requiresEmailVerification: true,
        emailSent,
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
