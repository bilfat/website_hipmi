import { z } from "zod";
import { apiError, apiOk, ApiError } from "@/lib/server/http";
import {
  createPresignedUploadUrl,
  ENTITY_ID_REGEX,
  UPLOAD_CATEGORIES,
} from "@/lib/server/r2";
import { authorizeStorageUploadRequest } from "@/lib/server/storage-upload-auth";

const presignUploadBodySchema = z.object({
  category: z.enum(UPLOAD_CATEGORIES),
  entityId: z
    .string()
    .regex(
      ENTITY_ID_REGEX,
      "entityId must be 1-64 alphanumeric, '_' or '-' characters",
    ),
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
    await authorizeStorageUploadRequest(request, parsed);

    const result = await createPresignedUploadUrl(parsed);
    const response = apiOk(result);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
