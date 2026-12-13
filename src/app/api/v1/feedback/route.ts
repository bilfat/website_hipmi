import crypto from "crypto";
import { z } from "zod";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, parseJsonBody, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const submitFeedbackSchema = z
  .object({
    category: z.enum(["Aspirasi", "Kritik", "Saran", "Pertanyaan"]),
    title: z.string().trim().min(2).max(200).optional(),
    subject: z.string().trim().min(2).max(200).optional(),
    message: z.string().trim().min(5).max(4000),
    is_anonymous: z.boolean().optional().default(true),
    sender_name: z.string().trim().max(150).optional(),
    sender_contact: z.string().trim().max(150).optional(),
    sender_email: z.string().trim().max(150).optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    // Strict SoD: System Admin CANNOT read Kotak Suara / Feedback submissions unless explicitly assigned to feedback compartment
    if (!auth.perms.canReadFeedback) {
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
    const title = parsed.title ?? parsed.subject ?? "";
    if (title.length < 2) {
      throw new ApiError(400, "Judul aspirasi wajib diisi minimal 2 karakter", "VALIDATION_ERROR");
    }

    const senderContact = parsed.sender_contact ?? parsed.sender_email ?? null;
    const receiptCode = `KS-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("feedback_submissions")
      .insert({
        receipt_code: receiptCode,
        category: parsed.category,
        title,
        message: parsed.message,
        sender_name_optional: parsed.is_anonymous ? null : (parsed.sender_name ?? null),
        sender_contact_optional: parsed.is_anonymous ? null : senderContact,
        status: "submitted",
      })
      .select("id, receipt_code, category, title, status, created_at")
      .single();

    if (error || !data) {
      throwMappedDbError(error, { defaultMessage: "Gagal mengirim masukan" });
    }

    return apiOk({ feedback: data }, 201);
  } catch (error) {
    return apiError(error);
  }
}
