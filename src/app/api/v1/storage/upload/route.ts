import { z } from "zod";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import {
  ENTITY_ID_REGEX,
  UPLOAD_CATEGORIES,
  uploadBufferToR2,
} from "@/lib/server/r2";
import { authorizeStorageUploadRequest } from "@/lib/server/storage-upload-auth";

export const dynamic = "force-dynamic";

const EXT_MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip": "application/zip",
};

function resolveUploadMimeType(rawType: string, fileName: string): string {
  const cleaned = rawType.trim().toLowerCase();
  if (cleaned && cleaned !== "application/octet-stream") {
    return cleaned;
  }
  const extMatch = fileName.trim().toLowerCase().match(/(\.[a-z0-9]+)$/);
  if (extMatch && EXT_MIME_MAP[extMatch[1]]) {
    return EXT_MIME_MAP[extMatch[1]];
  }
  return cleaned || "application/octet-stream";
}

const formMetaSchema = z.object({
  category: z.enum(UPLOAD_CATEGORIES),
  entityId: z
    .string()
    .regex(
      ENTITY_ID_REGEX,
      "entityId must be 1-64 alphanumeric, '_' or '-' characters",
    ),
});

export async function POST(request: Request) {
  try {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiError(400, "Form upload tidak valid", "INVALID_MULTIPART_FORM");
    }

    const fileEntry = formData.get("file");
    if (
      !fileEntry ||
      typeof fileEntry === "string" ||
      typeof fileEntry.arrayBuffer !== "function"
    ) {
      throw new ApiError(400, "Berkas wajib disertakan", "FILE_REQUIRED");
    }

    const meta = formMetaSchema.parse({
      category: String(formData.get("category") ?? ""),
      entityId: String(formData.get("entityId") ?? ""),
    });

    const rawName =
      "name" in fileEntry && typeof fileEntry.name === "string" && fileEntry.name.trim()
        ? fileEntry.name.trim()
        : "upload.bin";
    const mimeType = resolveUploadMimeType(fileEntry.type || "", rawName);
    const bytes = new Uint8Array(await fileEntry.arrayBuffer());

    const input = {
      category: meta.category,
      entityId: meta.entityId,
      mimeType,
      sizeBytes: bytes.byteLength,
      fileName: rawName,
    };

    await authorizeStorageUploadRequest(request, input);
    const uploaded = await uploadBufferToR2({
      ...input,
      buffer: bytes,
    });

    const response = apiOk({
      objectKey: uploaded.objectKey,
      bucketType: uploaded.bucketType,
      publicUrl: uploaded.publicUrl,
      fileName: rawName,
      sizeBytes: uploaded.sizeBytes,
      mimeType: uploaded.mimeType,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiError(error);
  }
}
