export const MAX_RAW_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_COMPRESSED_IMAGE_BYTES = 1 * 1024 * 1024;

export const CLIENT_UPLOAD_CATEGORIES = [
  "avatar",
  "cabinet_branding",
  "leadership_photo",
  "field_icon",
  "project_logo",
  "project_cover",
  "event_poster",
  "event_qris",
  "article_cover",
  "cms_media",
  "medpart_qris",
  "business_image",
  "achievement_doc",
  "ticket_payment_proof",
  "medpart_submission",
  "correspondence_file",
  "finance_proposal",
  "finance_disbursement_proof",
  "finance_tx_proof",
  "dues_qris",
  "dues_payment_proof",
  "document_file",
  "lpj_attachment",
] as const;

export type ClientUploadCategory = (typeof CLIENT_UPLOAD_CATEGORIES)[number];

const PUBLIC_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const HYBRID_PROOF_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const CLIENT_CATEGORY_ALLOWED_MIMES: Record<
  ClientUploadCategory,
  readonly string[]
> = {
  avatar: PUBLIC_IMAGE_MIMES,
  cabinet_branding: PUBLIC_IMAGE_MIMES,
  leadership_photo: PUBLIC_IMAGE_MIMES,
  field_icon: PUBLIC_IMAGE_MIMES,
  project_logo: PUBLIC_IMAGE_MIMES,
  project_cover: PUBLIC_IMAGE_MIMES,
  event_poster: PUBLIC_IMAGE_MIMES,
  event_qris: PUBLIC_IMAGE_MIMES,
  article_cover: PUBLIC_IMAGE_MIMES,
  cms_media: PUBLIC_IMAGE_MIMES,
  medpart_qris: PUBLIC_IMAGE_MIMES,
  business_image: PUBLIC_IMAGE_MIMES,
  achievement_doc: HYBRID_PROOF_MIMES,
  ticket_payment_proof: HYBRID_PROOF_MIMES,
  medpart_submission: HYBRID_PROOF_MIMES,
  correspondence_file: [
    "application/pdf",
    DOCX_MIME,
    ...PUBLIC_IMAGE_MIMES,
  ],
  finance_proposal: ["application/pdf", XLSX_MIME],
  finance_disbursement_proof: HYBRID_PROOF_MIMES,
  finance_tx_proof: HYBRID_PROOF_MIMES,
  dues_qris: PUBLIC_IMAGE_MIMES,
  dues_payment_proof: HYBRID_PROOF_MIMES,
  document_file: ["application/pdf", DOCX_MIME, XLSX_MIME, "application/zip"],
  lpj_attachment: ["application/pdf", "application/zip"],
};

const PRIVATE_CATEGORIES: ReadonlySet<ClientUploadCategory> = new Set([
  "ticket_payment_proof",
  "medpart_submission",
  "correspondence_file",
  "finance_proposal",
  "finance_disbursement_proof",
  "finance_tx_proof",
  "dues_payment_proof",
  "document_file",
  "lpj_attachment",
]);

export function isClientPrivateCategory(
  category: ClientUploadCategory,
): boolean {
  return PRIVATE_CATEGORIES.has(category);
}

const DEFAULT_DIMENSIONS = [2048, 1600, 1280, 1024, 800] as const;
const SHARP_DIMENSIONS = [1600, 1280, 1024] as const;
const QUALITY_STEPS = [0.88, 0.78, 0.68, 0.56, 0.44] as const;

export interface ImageEncodeStepParams {
  file: File;
  maxDimension: number;
  quality: number;
  mimeType: "image/webp" | "image/jpeg";
}

export type ImageEncodeFn = (
  params: ImageEncodeStepParams,
) => Promise<Blob | null>;

export interface CompressImageOptions {
  preserveSharpness?: boolean;
  encodeStep?: ImageEncodeFn;
}

export interface UploadAssetToR2Input {
  file: File;
  category: ClientUploadCategory;
  entityId: string;
  preserveSharpness?: boolean;
  allowedMimes?: readonly string[];
  encodeStep?: ImageEncodeFn;
  fetchImpl?: typeof fetch;
  onStageChange?: (stage: "compressing" | "uploading") => void;
}

export interface UploadedAssetResult {
  objectKey: string;
  publicUrl: string | null;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  bucketType: "public" | "private";
}

const CLIENT_EXT_MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".docx": DOCX_MIME,
  ".xlsx": XLSX_MIME,
  ".zip": "application/zip",
};

const MAX_PROXY_UPLOAD_BYTES = 4 * 1024 * 1024;

export function inferClientMimeType(file: {
  type?: string | null;
  name?: string | null;
}): string {
  const normalizedType = (file.type || "").trim().toLowerCase();
  if (normalizedType && normalizedType !== "application/octet-stream") {
    return normalizedType;
  }
  const fileName = (file.name || "").trim().toLowerCase();
  const extMatch = fileName.match(/(\.[a-z0-9]+)$/);
  if (extMatch && CLIENT_EXT_MIME_MAP[extMatch[1]]) {
    return CLIENT_EXT_MIME_MAP[extMatch[1]];
  }
  return normalizedType;
}

/**
 * Validate raw file size (max 5 MB, non-empty) and optional allowed MIME types before upload.
 */
export function validateRawUploadFile(
  file: { size: number; type: string; name: string },
  allowedMimes?: readonly string[],
): void {
  if (
    !file ||
    typeof file.size !== "number" ||
    !Number.isFinite(file.size) ||
    file.size <= 0
  ) {
    throw new Error("File kosong tidak valid");
  }

  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new Error("Ukuran file maksimal 5 MB");
  }

  if (allowedMimes && allowedMimes.length > 0) {
    const normalizedType = inferClientMimeType(file);
    const normalizedAllowed = allowedMimes.map((m) => m.trim().toLowerCase());
    const matchesAllowed =
      normalizedType.length > 0 &&
      normalizedAllowed.some((allowed) =>
        allowed.endsWith("/*")
          ? normalizedType.startsWith(allowed.slice(0, -1))
          : normalizedType === allowed,
      );
    if (!matchesAllowed) {
      throw new Error(
        `Format file tidak didukung (${normalizedType || "tidak diketahui"}). Format yang diizinkan: ${normalizedAllowed.join(", ")}`,
      );
    }
  }
}

interface LoadedCanvasSource {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  cleanup: () => void;
}

async function loadCanvasSource(file: File): Promise<LoadedCanvasSource> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, width, height) => ctx.drawImage(bitmap, 0, 0, width, height),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement if createImageBitmap rejects specific EXIF/color profile
    }
  }

  if (typeof Image === "undefined" || typeof URL === "undefined") {
    throw new Error(
      "Lingkungan browser tidak mendukung pembacaan gambar untuk kompresi",
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error("Gagal memuat gambar untuk dikompres"));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, width, height) => ctx.drawImage(img, 0, 0, width, height),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function createCanvasEncoder(
  source: LoadedCanvasSource,
): ImageEncodeFn {
  return async ({ maxDimension, quality, mimeType }) => {
    if (typeof document === "undefined") {
      throw new Error(
        "Kompresi Canvas hanya tersedia di browser atau dengan encodeStep",
      );
    }

    const longestSide = Math.max(source.width, source.height, 1);
    const scale = Math.min(1, maxDimension / longestSide);
    const targetWidth = Math.max(1, Math.round(source.width * scale));
    const targetHeight = Math.max(1, Math.round(source.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context tidak tersedia di browser");
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (mimeType === "image/jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    } else {
      ctx.clearRect(0, 0, targetWidth, targetHeight);
    }
    source.draw(ctx, targetWidth, targetHeight);

    const primaryBlob = await canvasToBlob(canvas, mimeType, quality);
    if (primaryBlob && primaryBlob.type === mimeType) {
      return primaryBlob;
    }

    // Fallback when browser Canvas cannot encode WebP natively
    if (mimeType === "image/webp") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      source.draw(ctx, targetWidth, targetHeight);
      const jpegBlob = await canvasToBlob(canvas, "image/jpeg", quality);
      if (jpegBlob && jpegBlob.type === "image/jpeg") {
        return jpegBlob;
      }
      return jpegBlob ?? primaryBlob;
    }

    return primaryBlob;
  };
}

function replaceFileExtension(
  originalName: string,
  mimeType: string,
): string {
  const ext = mimeType === "image/jpeg" ? ".jpg" : ".webp";
  const stem = (originalName || "upload").replace(/\.[^/.]+$/, "").trim();
  return `${stem || "upload"}${ext}`;
}

/**
 * Automatically compress image files above 1 MB down to <= 1 MB using progressive
 * Canvas dimension and quality steps (WebP preferred, JPEG fallback).
 * Non-images and images already <= 1 MB are returned untouched.
 */
export async function compressImageToMax1MB(
  file: File,
  options?: CompressImageOptions,
): Promise<File> {
  const normalizedType = inferClientMimeType(file);
  if (!normalizedType.startsWith("image/")) {
    return file;
  }

  if (file.size <= MAX_COMPRESSED_IMAGE_BYTES) {
    return file;
  }

  const dimensions = options?.preserveSharpness
    ? SHARP_DIMENSIONS
    : DEFAULT_DIMENSIONS;

  let source: LoadedCanvasSource | null = null;
  let encodeStep: ImageEncodeFn;

  if (options?.encodeStep) {
    encodeStep = options.encodeStep;
  } else {
    source = await loadCanvasSource(file);
    encodeStep = createCanvasEncoder(source);
  }

  try {
    for (const maxDimension of dimensions) {
      for (const quality of QUALITY_STEPS) {
        const blob = await encodeStep({
          file,
          maxDimension,
          quality,
          mimeType: "image/webp",
        });

        if (!blob || blob.size <= 0) {
          continue;
        }

        const outMime =
          blob.type === "image/jpeg" || blob.type === "image/webp"
            ? blob.type
            : "image/webp";

        if (blob.size <= MAX_COMPRESSED_IMAGE_BYTES) {
          return new File([blob], replaceFileExtension(file.name, outMime), {
            type: outMime,
            lastModified: file.lastModified,
          });
        }
      }
    }

    throw new Error(
      "Gambar tidak dapat dikompres hingga <= 1 MB. Silakan gunakan gambar dengan ukuran atau resolusi lebih kecil.",
    );
  } finally {
    source?.cleanup();
  }
}

function extractApiErrorMessage(payload: unknown, fallback: string): string {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    payload.error &&
    typeof payload.error === "object" &&
    "message" in payload.error &&
    typeof payload.error.message === "string" &&
    payload.error.message.trim().length > 0
  ) {
    return payload.error.message;
  }
  return fallback;
}

/**
 * Validate raw input (<= 5 MB), compress images to <= 1 MB, request a presigned
 * R2 upload URL, and PUT the prepared file directly to Cloudflare R2.
 */
export async function uploadAssetToR2(
  input: UploadAssetToR2Input,
): Promise<UploadedAssetResult> {
  const allowedMimes =
    input.allowedMimes ?? CLIENT_CATEGORY_ALLOWED_MIMES[input.category];
  validateRawUploadFile(input.file, allowedMimes);

  const rawMime = inferClientMimeType(input.file);
  const needsCompression =
    rawMime.startsWith("image/") &&
    input.file.size > MAX_COMPRESSED_IMAGE_BYTES;

  if (needsCompression) {
    input.onStageChange?.("compressing");
  }

  const preparedFile = await compressImageToMax1MB(input.file, {
    preserveSharpness: input.preserveSharpness,
    encodeStep: input.encodeStep,
  });

  input.onStageChange?.("uploading");

  const fetcher = input.fetchImpl ?? fetch;
  const mimeType =
    inferClientMimeType(preparedFile) || "application/octet-stream";

  const presignRes = await fetcher("/api/v1/storage/presign-upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      category: input.category,
      entityId: input.entityId,
      mimeType,
      sizeBytes: preparedFile.size,
      fileName: preparedFile.name,
    }),
  });

  let presignPayload: unknown = null;
  try {
    presignPayload = await presignRes.json();
  } catch {
    presignPayload = null;
  }

  const parsedData =
    presignPayload &&
    typeof presignPayload === "object" &&
    "ok" in presignPayload &&
    presignPayload.ok === true &&
    "data" in presignPayload &&
    presignPayload.data &&
    typeof presignPayload.data === "object"
      ? (presignPayload.data as {
          uploadUrl?: string;
          objectKey?: string;
          bucketType?: "public" | "private";
          publicUrl?: string | null;
        })
      : null;

  if (
    !presignRes.ok ||
    !parsedData?.uploadUrl ||
    !parsedData?.objectKey ||
    !parsedData?.bucketType
  ) {
    throw new Error(
      extractApiErrorMessage(
        presignPayload,
        `Gagal menyiapkan tautan unggah (HTTP ${presignRes.status})`,
      ),
    );
  }

  let directPutStatus: number | null = null;
  try {
    const putRes = await fetcher(parsedData.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": mimeType,
      },
      body: preparedFile,
    });
    if (putRes.ok) {
      return {
        objectKey: parsedData.objectKey,
        publicUrl: parsedData.publicUrl ?? null,
        fileName: preparedFile.name,
        sizeBytes: preparedFile.size,
        mimeType,
        bucketType: parsedData.bucketType,
      };
    }
    directPutStatus = putRes.status;
  } catch {
    // Network or CORS failure on direct browser->R2 PUT: fall back below
    directPutStatus = null;
  }

  // Fallback via same-origin API upload route (immune to R2 CORS & domain mismatch)
  if (preparedFile.size <= MAX_PROXY_UPLOAD_BYTES && typeof FormData !== "undefined") {
    const formData = new FormData();
    formData.append("file", preparedFile, preparedFile.name);
    formData.append("category", input.category);
    formData.append("entityId", input.entityId);

    const proxyRes = await fetcher("/api/v1/storage/upload", {
      method: "POST",
      body: formData,
    });

    let proxyPayload: unknown = null;
    try {
      proxyPayload = await proxyRes.json();
    } catch {
      proxyPayload = null;
    }

    const proxyData =
      proxyPayload &&
      typeof proxyPayload === "object" &&
      "ok" in proxyPayload &&
      proxyPayload.ok === true &&
      "data" in proxyPayload &&
      proxyPayload.data &&
      typeof proxyPayload.data === "object"
        ? (proxyPayload.data as {
            objectKey?: string;
            bucketType?: "public" | "private";
            publicUrl?: string | null;
            fileName?: string;
            sizeBytes?: number;
            mimeType?: string;
          })
        : null;

    if (
      proxyRes.ok &&
      proxyData?.objectKey &&
      proxyData?.bucketType
    ) {
      return {
        objectKey: proxyData.objectKey,
        publicUrl: proxyData.publicUrl ?? null,
        fileName: proxyData.fileName ?? preparedFile.name,
        sizeBytes: proxyData.sizeBytes ?? preparedFile.size,
        mimeType: proxyData.mimeType ?? mimeType,
        bucketType: proxyData.bucketType,
      };
    }

    throw new Error(
      extractApiErrorMessage(
        proxyPayload,
        `Gagal mengunggah file ke penyimpanan R2 (HTTP ${proxyRes.status})`,
      ),
    );
  }

  throw new Error(
    directPutStatus !== null
      ? `Gagal mengunggah file ke penyimpanan R2 (HTTP ${directPutStatus})`
      : "Gagal terhubung langsung ke penyimpanan Cloudflare R2 (periksa CORS bucket atau ukuran file ≤ 4 MB).",
  );
}

/**
 * Request a short-lived presigned download URL for a private R2 object key.
 */
export async function fetchPrivateDownloadUrl(
  objectKey: string,
  fetchImpl?: typeof fetch,
): Promise<string> {
  const trimmedKey = objectKey?.trim();
  if (!trimmedKey) {
    throw new Error("Kunci file privat tidak valid");
  }

  const fetcher = fetchImpl ?? fetch;
  const res = await fetcher(
    `/api/v1/storage/presign-download?key=${encodeURIComponent(trimmedKey)}`,
    { method: "GET" },
  );

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  const downloadUrl =
    payload &&
    typeof payload === "object" &&
    "ok" in payload &&
    payload.ok === true &&
    "data" in payload &&
    payload.data &&
    typeof payload.data === "object" &&
    "downloadUrl" in payload.data &&
    typeof payload.data.downloadUrl === "string"
      ? payload.data.downloadUrl
      : null;

  if (!res.ok || !downloadUrl) {
    throw new Error(
      extractApiErrorMessage(
        payload,
        `Gagal mengambil tautan file privat (HTTP ${res.status})`,
      ),
    );
  }

  return downloadUrl;
}

function isClientR2DevHostname(urlString: string): boolean {
  try {
    return new URL(urlString).hostname.toLowerCase().endsWith(".r2.dev");
  } catch {
    return false;
  }
}

/**
 * Browser-safe resolver for public R2 object keys and existing URLs.
 * Automatically routes blocked `*.r2.dev` URLs through `/api/v1/storage/public?key=...`.
 */
export function resolveClientPublicAssetUrl(
  objectKey: string | null | undefined,
): string | null {
  const trimmed = objectKey?.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    if (isClientR2DevHostname(trimmed)) {
      try {
        const keyPath = new URL(trimmed).pathname.replace(/^\/+/, "");
        if (keyPath) {
          return `/api/v1/storage/public?key=${encodeURIComponent(keyPath)}`;
        }
      } catch {
        // fallback below
      }
    }
    return trimmed;
  }

  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }

  const cleanKey = trimmed.replace(/^\/+/, "");
  const baseUrl = (
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() || ""
  ).replace(/\/+$/, "");

  if (!baseUrl || isClientR2DevHostname(baseUrl)) {
    return `/api/v1/storage/public?key=${encodeURIComponent(cleanKey)}`;
  }

  return `${baseUrl}/${cleanKey}`;
}
