import { z } from "zod";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import {
  canUploadCategory,
  createPresignedUploadUrl,
  ENTITY_ID_REGEX,
  isPublicUploadCategory,
  resolveUploadProjectOwnership,
  UPLOAD_CATEGORIES,
} from "@/lib/server/r2";

const presignUploadBodySchema = z.object({
  category: z.enum(UPLOAD_CATEGORIES),
  entityId: z
    .string()
    .regex(ENTITY_ID_REGEX, "entityId must be 1-64 alphanumeric, '_' or '-' characters"),
  mimeType: z.string().trim().min(1).max(128),
  sizeBytes: z.number().int().positive(),
  fileName: z.string().min(1).max(255),
});

export async function POST(request: Request) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new ApiError(400, "Invalid JSON request body", "INVALID_JSON");
    }

    const parsed = presignUploadBodySchema.parse(rawBody);

    if (!isPublicUploadCategory(parsed.category)) {
      const auth = await requireAuth(request);
      const ownership = await resolveUploadProjectOwnership(
        auth.perms,
        parsed.category,
        parsed.entityId,
      );
      if (
        !canUploadCategory(
          auth.perms,
          parsed.category,
          parsed.entityId,
          ownership,
        )
      ) {
        throw new ApiError(
          403,
          "FORBIDDEN: You are not authorized to upload files for this category",
          "FORBIDDEN",
        );
      }
    }

    const result = await createPresignedUploadUrl(parsed);
    return apiOk(result);
  } catch (error) {
    return apiError(error);
  }
}
