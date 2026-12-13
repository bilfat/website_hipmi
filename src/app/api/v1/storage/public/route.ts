import { ApiError, apiError } from "@/lib/server/http";
import { readPublicObjectFromR2 } from "@/lib/server/r2";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key") ?? "";
    if (!key.trim()) {
      throw new ApiError(400, "Parameter key wajib diisi", "MISSING_KEY");
    }

    const { body, contentType } = await readPublicObjectFromR2(key);
    return new Response(Buffer.from(body), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(body.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch (error) {
    const statusCandidate =
      error &&
      typeof error === "object" &&
      "$metadata" in error &&
      (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
    const errName =
      error && typeof error === "object" && "name" in error
        ? String((error as { name?: unknown }).name)
        : "";
    if (statusCandidate === 404 || errName === "NoSuchKey") {
      return apiError(new ApiError(404, "Berkas publik tidak ditemukan", "NOT_FOUND"));
    }
    return apiError(error);
  }
}
