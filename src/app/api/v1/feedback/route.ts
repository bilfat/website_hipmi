import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const submitFeedbackSchema = z
  .object({
    category: z.string().trim().min(2).max(100),
    subject: z.string().trim().min(2).max(200),
    message: z.string().trim().min(5).max(4000),
    is_anonymous: z.boolean().optional().default(true),
    sender_name: z.string().trim().max(150).optional(),
    sender_email: z.string().trim().max(150).optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    // Strict SoD: System Admin CANNOT read Kotak Suara / Feedback submissions
    if (auth.perms.isSystemAdmin || !auth.perms.canReadFeedback) {
      throw new ApiError(403, "Akses kotak suara dibatasi untuk kompartemen berwenang", "FORBIDDEN");
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("feedback_submissions")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      throwMappedDbError(error, { defaultMessage: "Gagal memuat daftar masukan" });
    }

    return apiOk({ feedbacks: data ?? [] });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await enforcePublicRateLimit(request, "feedback-submit", 10, 600);
    const parsed = submitFeedbackSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("feedback_submissions")
      .insert({
        category: parsed.category,
        subject: parsed.subject,
        message: parsed.message,
        is_anonymous: parsed.is_anonymous,
        sender_name: parsed.is_anonymous ? null : parsed.sender_name ?? null,
        sender_email: parsed.is_anonymous ? null : parsed.sender_email ?? null,
        status: "submitted",
      })
      .select("id, category, subject, status, created_at")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal mengirim masukan" });
    }

    return apiOk({ feedback: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
