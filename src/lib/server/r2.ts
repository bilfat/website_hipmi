import { randomUUID } from "node:crypto";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2Env } from "./env";
import { ApiError, type ServerPermissions } from "./permissions";

const MB = 1024 * 1024;

export const UPLOAD_PRESIGN_TTL_SEC = 120;
export const DOWNLOAD_PRESIGN_DEFAULT_TTL_SEC = 600;
export const DOWNLOAD_PRESIGN_MIN_TTL_SEC = 60;
export const DOWNLOAD_PRESIGN_MAX_TTL_SEC = 900;

export const UPLOAD_CATEGORIES = [
  "avatar",
  "cabinet_branding",
  "project_logo",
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
  "document_file",
  "lpj_attachment",
] as const;

export type UploadCategory = (typeof UPLOAD_CATEGORIES)[number];
export type BucketType = "public" | "private";

export interface UploadPolicy {
  readonly bucketType: BucketType;
  readonly prefix: string;
  readonly allowedMimeTypes: readonly string[];
  readonly maxBytes: number;
}

const PUBLIC_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const PRIVATE_PROOF_MIMES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Strict 2-bucket policy matrix: public CDN media vs private vault objects.
 * Scriptable/executable MIME types (including SVG and HTML) are excluded.
 */
export const UPLOAD_POLICIES: Record<UploadCategory, UploadPolicy> = {
  avatar: {
    bucketType: "public",
    prefix: "avatars",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 2 * MB,
  },
  cabinet_branding: {
    bucketType: "public",
    prefix: "branding/cabinets",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 3 * MB,
  },
  project_logo: {
    bucketType: "public",
    prefix: "projects",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 3 * MB,
  },
  event_poster: {
    bucketType: "public",
    prefix: "events",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 5 * MB,
  },
  event_qris: {
    bucketType: "public",
    prefix: "events",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 5 * MB,
  },
  article_cover: {
    bucketType: "public",
    prefix: "cms/articles",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 3 * MB,
  },
  cms_media: {
    bucketType: "public",
    prefix: "cms/library",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 5 * MB,
  },
  medpart_qris: {
    bucketType: "public",
    prefix: "cms/medpart",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 5 * MB,
  },
  business_image: {
    bucketType: "public",
    prefix: "businesses",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 3 * MB,
  },
  achievement_doc: {
    bucketType: "public",
    prefix: "achievements",
    allowedMimeTypes: [...PUBLIC_IMAGE_MIMES, "application/pdf"],
    maxBytes: 5 * MB,
  },
  ticket_payment_proof: {
    bucketType: "private",
    prefix: "tickets",
    allowedMimeTypes: PRIVATE_PROOF_MIMES,
    maxBytes: 5 * MB,
  },
  medpart_submission: {
    bucketType: "private",
    prefix: "medpart",
    allowedMimeTypes: PRIVATE_PROOF_MIMES,
    maxBytes: 10 * MB,
  },
  correspondence_file: {
    bucketType: "private",
    prefix: "correspondence",
    allowedMimeTypes: ["application/pdf", DOCX_MIME],
    maxBytes: 10 * MB,
  },
  finance_proposal: {
    bucketType: "private",
    prefix: "finance",
    allowedMimeTypes: ["application/pdf", XLSX_MIME],
    maxBytes: 10 * MB,
  },
  finance_disbursement_proof: {
    bucketType: "private",
    prefix: "finance",
    allowedMimeTypes: PRIVATE_PROOF_MIMES,
    maxBytes: 5 * MB,
  },
  finance_tx_proof: {
    bucketType: "private",
    prefix: "finance",
    allowedMimeTypes: PRIVATE_PROOF_MIMES,
    maxBytes: 5 * MB,
  },
  document_file: {
    bucketType: "private",
    prefix: "documents",
    allowedMimeTypes: [
      "application/pdf",
      DOCX_MIME,
      XLSX_MIME,
      "application/zip",
    ],
    maxBytes: 20 * MB,
  },
  lpj_attachment: {
    bucketType: "private",
    prefix: "lpj",
    allowedMimeTypes: ["application/pdf", "application/zip"],
    maxBytes: 20 * MB,
  },
};

export const PUBLIC_UPLOAD_CATEGORIES: ReadonlySet<UploadCategory> = new Set([
  "ticket_payment_proof",
  "medpart_submission",
]);

const DISALLOWED_EXECUTABLE_MIMES: ReadonlySet<string> = new Set([
  "application/x-msdownload",
  "application/x-dosexec",
  "application/x-executable",
  "application/x-sh",
  "application/javascript",
  "text/javascript",
  "image/svg+xml",
  "text/html",
  "application/xhtml+xml",
]);

export const ENTITY_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f]/;
const ENCODED_TRAVERSAL_REGEX = /%(?:2e|2f|5c|00|25)/i;

export interface ValidateObjectKeyInput {
  category: UploadCategory;
  entityId: string;
  mimeType: string;
  sizeBytes: number;
  fileName: string;
}

export interface ValidatedObjectKeyResult {
  bucketType: BucketType;
  objectKey: string;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  objectKey: string;
  bucketType: BucketType;
  publicUrl: string | null;
  expiresInSec: number;
}

export interface PresignedDownloadResult {
  downloadUrl: string;
  expiresInSec: number;
}

export function isPublicUploadCategory(category: UploadCategory): boolean {
  return PUBLIC_UPLOAD_CATEGORIES.has(category);
}

function sanitizeFileName(fileName: string): string {
  if (
    typeof fileName !== "string" ||
    fileName.trim().length === 0 ||
    CONTROL_CHAR_REGEX.test(fileName)
  ) {
    throw new ApiError(400, "Invalid file name", "INVALID_FILE_NAME");
  }

  const pathParts = fileName.trim().split(/[\\/]+/).filter(Boolean);
  const rawBase = pathParts[pathParts.length - 1] ?? "";
  if (rawBase === "." || rawBase === "..") {
    throw new ApiError(400, "Invalid file name", "INVALID_FILE_NAME");
  }

  let safe = rawBase
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/-{2,}/g, "-")
    .replace(/-+\./g, ".")
    .replace(/\.-+/g, ".")
    .replace(/^[.-]+|[.-]+$/g, "");

  if (safe.length === 0 || safe === "." || safe === "..") {
    throw new ApiError(400, "Invalid file name", "INVALID_FILE_NAME");
  }

  if (safe.length > 100) {
    const extMatch = safe.match(/(\.[a-zA-Z0-9]{1,12})$/);
    const ext = extMatch ? extMatch[1] : "";
    const stemMax = Math.max(1, 100 - ext.length);
    safe = `${safe.slice(0, stemMax).replace(/[.-]+$/g, "")}${ext}`;
  }

  return safe;
}

interface InternalValidatedUpload {
  policy: UploadPolicy;
  normalizedMimeType: string;
  objectKey: string;
}

function validateUploadInput(
  input: ValidateObjectKeyInput,
): InternalValidatedUpload {
  if (
    typeof input.category !== "string" ||
    !Object.hasOwn(UPLOAD_POLICIES, input.category)
  ) {
    throw new ApiError(400, "Invalid upload category", "INVALID_UPLOAD_CATEGORY");
  }

  const policy = UPLOAD_POLICIES[input.category];

  if (
    typeof input.entityId !== "string" ||
    !ENTITY_ID_REGEX.test(input.entityId)
  ) {
    throw new ApiError(400, "Invalid entityId format", "INVALID_ENTITY_ID");
  }

  const normalizedMimeType =
    typeof input.mimeType === "string"
      ? input.mimeType.trim().toLowerCase()
      : "";

  if (
    normalizedMimeType.length === 0 ||
    DISALLOWED_EXECUTABLE_MIMES.has(normalizedMimeType) ||
    !policy.allowedMimeTypes.includes(normalizedMimeType)
  ) {
    throw new ApiError(
      400,
      `Disallowed MIME type '${normalizedMimeType || "empty"}' for category '${input.category}'`,
      "INVALID_MIME_TYPE",
    );
  }

  if (
    typeof input.sizeBytes !== "number" ||
    !Number.isFinite(input.sizeBytes) ||
    !Number.isInteger(input.sizeBytes) ||
    input.sizeBytes <= 0 ||
    input.sizeBytes > policy.maxBytes
  ) {
    throw new ApiError(
      400,
      `File size must be between 1 and ${policy.maxBytes} bytes for '${input.category}'`,
      "INVALID_FILE_SIZE",
    );
  }

  const safeFileName = sanitizeFileName(input.fileName);
  const objectKey = `${policy.prefix}/${input.entityId}/${randomUUID()}-${safeFileName}`;

  return {
    policy,
    normalizedMimeType,
    objectKey,
  };
}

/**
 * Validate upload policy constraints and generate a clean `<prefix>/<entityId>/<uuid>-<safeFileName>` key.
 */
export function validateAndBuildObjectKey(
  input: ValidateObjectKeyInput,
): ValidatedObjectKeyResult {
  const validated = validateUploadInput(input);
  return {
    bucketType: validated.policy.bucketType,
    objectKey: validated.objectKey,
  };
}

/**
 * Reject empty keys, path traversal (`..`, `.`), leading/trailing `/`,
 * backslashes, control chars, or URL-encoded traversal sequences.
 */
export function sanitizePrivateObjectKey(key: string): string {
  if (
    typeof key !== "string" ||
    key.length === 0 ||
    key !== key.trim() ||
    CONTROL_CHAR_REGEX.test(key) ||
    key.includes("\\") ||
    key.startsWith("/") ||
    key.endsWith("/") ||
    ENCODED_TRAVERSAL_REGEX.test(key) ||
    key.includes("..")
  ) {
    throw new ApiError(400, "Invalid private object key", "INVALID_OBJECT_KEY");
  }

  const segments = key.split("/");
  if (
    segments.length === 0 ||
    segments.some((seg) => seg.length === 0 || seg === "." || seg === "..")
  ) {
    throw new ApiError(400, "Invalid private object key", "INVALID_OBJECT_KEY");
  }

  return key;
}

/**
 * Enforce active account status, prefix validity, and entity-level ownership
 * before signing a private R2 object download URL.
 */
export function canAccessPrivateObjectKey(
  perms: ServerPermissions,
  objectKey: string,
): boolean {
  if (perms.accountStatus !== "active") {
    return false;
  }

  let sanitizedKey: string;
  try {
    sanitizedKey = sanitizePrivateObjectKey(objectKey);
  } catch {
    return false;
  }

  const segments = sanitizedKey.split("/");
  if (segments.length < 3) {
    return false;
  }

  const [prefix, entityId] = segments;
  if (!ENTITY_ID_REGEX.test(entityId)) {
    return false;
  }

  switch (prefix) {
    case "finance":
      return (
        perms.isBendum ||
        perms.canManageFinance ||
        perms.isTopManagement ||
        perms.isSekum ||
        perms.managedProjectIds.includes(entityId)
      );
    case "lpj":
      return (
        perms.canReviewLPJ ||
        perms.isTopManagement ||
        perms.isSekum ||
        perms.isBendum ||
        perms.isKabid ||
        perms.managedProjectIds.includes(entityId)
      );
    case "correspondence":
      return (
        perms.canReviewLetter ||
        perms.isSekum ||
        perms.isTopManagement ||
        perms.isKabid ||
        perms.isKakom ||
        perms.isStaff ||
        perms.managedProjectIds.includes(entityId)
      );
    case "documents":
      return perms.canAccessOrganization;
    case "medpart":
      return (
        perms.canReviewMedpart || perms.isTopManagement || perms.isBendum
      );
    case "tickets":
      return (
        perms.canVerifyTicketPayment ||
        perms.canManageEvents ||
        perms.isTopManagement ||
        perms.isBendum
      );
    default:
      return false;
  }
}

/**
 * Enforce category-level and entity-scoped upload authorization for authenticated actors.
 */
export function canUploadCategory(
  perms: ServerPermissions,
  category: UploadCategory,
  entityId: string,
): boolean {
  if (perms.accountStatus !== "active" || !ENTITY_ID_REGEX.test(entityId)) {
    return false;
  }

  switch (category) {
    case "ticket_payment_proof":
    case "medpart_submission":
      return true;
    case "avatar":
      return entityId === perms.userId;
    case "cabinet_branding":
      return perms.canManageCabinets;
    case "project_logo":
      return perms.isKakom || perms.managedProjectIds.includes(entityId);
    case "event_poster":
    case "event_qris":
      return perms.canManageEvents;
    case "article_cover":
    case "cms_media":
      return perms.canManageArticles;
    case "medpart_qris":
      return perms.canReviewMedpart || perms.canPublishMedpart;
    case "business_image":
      return perms.canAccessKeanggotaan || perms.canManageBusinesses;
    case "achievement_doc":
      return perms.canManageAchievements;
    case "correspondence_file":
      return (
        perms.canCreateLetter ||
        perms.canReviewLetter ||
        perms.isTopManagement
      );
    case "finance_proposal":
    case "finance_tx_proof":
      return (
        perms.isBendum ||
        perms.canManageFinance ||
        perms.isKakom ||
        perms.isStaff ||
        perms.managedProjectIds.includes(entityId)
      );
    case "finance_disbursement_proof":
      return perms.canDisburseFund || perms.isBendum;
    case "document_file":
      return perms.canAccessOrganization;
    case "lpj_attachment":
      return (
        !perms.isBendum &&
        (perms.isKakom ||
          perms.isStaff ||
          perms.managedProjectIds.includes(entityId))
      );
    default: {
      const exhaustive: never = category;
      return exhaustive;
    }
  }
}

function createR2Client(env = getR2Env()): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${env.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.accessKeyId,
      secretAccessKey: env.secretAccessKey,
    },
  });
}

/**
 * Validate upload policy first, then create a 120s PutObject presigned URL
 * targeting either the public CDN bucket or private vault bucket.
 */
export async function createPresignedUploadUrl(
  input: ValidateObjectKeyInput,
): Promise<PresignedUploadResult> {
  const { policy, normalizedMimeType, objectKey } = validateUploadInput(input);
  const env = getR2Env();
  const bucket =
    policy.bucketType === "public" ? env.publicBucket : env.privateBucket;

  const client = createR2Client(env);
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: objectKey,
    ContentType: normalizedMimeType,
    ContentLength: input.sizeBytes,
  });

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: UPLOAD_PRESIGN_TTL_SEC,
  });

  return {
    uploadUrl,
    objectKey,
    bucketType: policy.bucketType,
    publicUrl:
      policy.bucketType === "public" ? `${env.publicBaseUrl}/${objectKey}` : null,
    expiresInSec: UPLOAD_PRESIGN_TTL_SEC,
  };
}

/**
 * Sanitize object key first, then create a GetObject presigned URL on the private bucket
 * with TTL clamped safely between 60s and 900s (default 600s).
 */
export async function createPresignedDownloadUrl(
  objectKey: string,
  expiresInSec = DOWNLOAD_PRESIGN_DEFAULT_TTL_SEC,
): Promise<PresignedDownloadResult> {
  const sanitizedKey = sanitizePrivateObjectKey(objectKey);

  if (typeof expiresInSec !== "number" || !Number.isFinite(expiresInSec)) {
    throw new ApiError(400, "Invalid expiresInSec", "INVALID_EXPIRES_IN");
  }

  const clampedTtl = Math.min(
    DOWNLOAD_PRESIGN_MAX_TTL_SEC,
    Math.max(DOWNLOAD_PRESIGN_MIN_TTL_SEC, Math.floor(expiresInSec)),
  );

  const env = getR2Env();
  const client = createR2Client(env);
  const command = new GetObjectCommand({
    Bucket: env.privateBucket,
    Key: sanitizedKey,
  });

  const downloadUrl = await getSignedUrl(client, command, {
    expiresIn: clampedTtl,
  });

  return {
    downloadUrl,
    expiresInSec: clampedTtl,
  };
}
