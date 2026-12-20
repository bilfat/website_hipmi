import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2Env } from "./env";
import { ApiError, type ServerPermissions } from "./permissions";
import { createSupabaseAdminClient } from "./supabase";

const MB = 1024 * 1024;
export const MAX_STORED_IMAGE_BYTES = 1 * MB;

export const UPLOAD_PRESIGN_TTL_SEC = 120;
export const DOWNLOAD_PRESIGN_DEFAULT_TTL_SEC = 600;
export const DOWNLOAD_PRESIGN_MIN_TTL_SEC = 60;
export const DOWNLOAD_PRESIGN_MAX_TTL_SEC = 900;

export const UPLOAD_CATEGORIES = [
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
  "image/webp",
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
    maxBytes: 1 * MB,
  },
  cabinet_branding: {
    bucketType: "public",
    prefix: "branding/cabinets",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  leadership_photo: {
    bucketType: "public",
    prefix: "branding/leadership",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  field_icon: {
    bucketType: "public",
    prefix: "branding/fields",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  project_logo: {
    bucketType: "public",
    prefix: "projects",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  project_cover: {
    bucketType: "public",
    prefix: "projects/covers",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  event_poster: {
    bucketType: "public",
    prefix: "events",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  event_qris: {
    bucketType: "public",
    prefix: "events",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  article_cover: {
    bucketType: "public",
    prefix: "cms/articles",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  cms_media: {
    bucketType: "public",
    prefix: "cms/library",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  medpart_qris: {
    bucketType: "public",
    prefix: "cms/medpart",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  business_image: {
    bucketType: "public",
    prefix: "businesses",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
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
    maxBytes: 5 * MB,
  },
  correspondence_file: {
    bucketType: "private",
    prefix: "correspondence",
    allowedMimeTypes: ["application/pdf", DOCX_MIME, ...PUBLIC_IMAGE_MIMES],
    maxBytes: 5 * MB,
  },
  finance_proposal: {
    bucketType: "private",
    prefix: "finance",
    allowedMimeTypes: ["application/pdf", XLSX_MIME],
    maxBytes: 5 * MB,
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
  dues_qris: {
    bucketType: "public",
    prefix: "finance/dues-qris",
    allowedMimeTypes: PUBLIC_IMAGE_MIMES,
    maxBytes: 1 * MB,
  },
  dues_payment_proof: {
    bucketType: "private",
    prefix: "dues",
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
    maxBytes: 5 * MB,
  },
  lpj_attachment: {
    bucketType: "private",
    prefix: "lpj",
    allowedMimeTypes: ["application/pdf", "application/zip"],
    maxBytes: 5 * MB,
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
    input.sizeBytes <= 0
  ) {
    throw new ApiError(
      400,
      `File size must be a positive integer for '${input.category}'`,
      "INVALID_FILE_SIZE",
    );
  }

  const effectiveMaxBytes = normalizedMimeType.startsWith("image/")
    ? Math.min(policy.maxBytes, MAX_STORED_IMAGE_BYTES)
    : policy.maxBytes;

  if (input.sizeBytes > effectiveMaxBytes) {
    throw new ApiError(
      400,
      `File size (${input.sizeBytes} bytes) exceeds maximum ${effectiveMaxBytes} bytes for '${input.category}'`,
      "FILE_TOO_LARGE",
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

export interface PrivateObjectOwnership {
  projectCompartmentId?: string | null;
  projectFieldId?: string | null;
  correspondenceSubmitterId?: string | null;
  projectId?: string | null;
  eventLeadOrganizerUserId?: string | null;
  eventProjectId?: string | null;
  eventCompartmentId?: string | null;
}

/**
 * Enforce active account status, prefix validity, and entity-level ownership
 * before signing a private R2 object download URL.
 */
export function canAccessPrivateObjectKey(
  perms: ServerPermissions,
  objectKey: string,
  ownership?: PrivateObjectOwnership,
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
        perms.managedProjectIds.includes(entityId) ||
        (perms.isKakom &&
          (perms.managedCompartmentIds.includes(entityId) ||
            Boolean(
              ownership?.projectCompartmentId &&
                perms.managedCompartmentIds.includes(
                  ownership.projectCompartmentId,
                ),
            ))) ||
        (perms.isKabid &&
          (perms.managedFieldIds.includes(entityId) ||
            Boolean(
              ownership?.projectFieldId &&
                perms.managedFieldIds.includes(ownership.projectFieldId),
            )))
      );
    case "lpj":
      return (
        perms.canReviewLPJ ||
        perms.isTopManagement ||
        perms.isSekum ||
        perms.isBendum ||
        perms.managedProjectIds.includes(entityId) ||
        (perms.isKakom &&
          Boolean(
            ownership?.projectCompartmentId &&
              perms.managedCompartmentIds.includes(
                ownership.projectCompartmentId,
              ),
          )) ||
        (perms.isKabid &&
          Boolean(
            ownership?.projectFieldId &&
              perms.managedFieldIds.includes(ownership.projectFieldId),
          ))
      );
    case "correspondence":
      return (
        perms.canReviewLetter ||
        perms.isSekum ||
        perms.isTopManagement ||
        ownership?.correspondenceSubmitterId === perms.userId ||
        Boolean(
          ownership?.projectId &&
            perms.managedProjectIds.includes(ownership.projectId),
        ) ||
        Boolean(
          ownership?.projectCompartmentId &&
            perms.managedCompartmentIds.includes(
              ownership.projectCompartmentId,
            ),
        ) ||
        (perms.isKabid &&
          Boolean(
            ownership?.projectFieldId &&
              perms.managedFieldIds.includes(ownership.projectFieldId),
          )) ||
        perms.managedProjectIds.includes(entityId)
      );
    case "documents":
      return perms.canAccessOrganization;
    case "medpart":
      return (
        perms.canReviewMedpart || perms.isTopManagement || perms.isBendum
      );
    case "dues":
      return (
        perms.isBendum ||
        perms.canManageFinance ||
        perms.isTopManagement ||
        perms.isSekum ||
        perms.isSystemAdmin ||
        entityId === perms.userId
      );
    case "tickets":
      if (perms.isBendum) {
        return false;
      }
      if (ownership !== undefined) {
        return (
          ownership.eventLeadOrganizerUserId === perms.userId ||
          Boolean(
            ownership.eventProjectId &&
              perms.managedProjectIds.includes(ownership.eventProjectId),
          ) ||
          (perms.isKakom &&
            Boolean(
              ownership.eventCompartmentId &&
                perms.managedCompartmentIds.includes(
                  ownership.eventCompartmentId,
                ),
            ))
        );
      }
      return (
        perms.canVerifyTicketPayment &&
        perms.managedProjectIds.includes(entityId)
      );
    default:
      return false;
  }
}

function matchesProjectOrCompartment(
  perms: ServerPermissions,
  entityId: string,
  ownership: PrivateObjectOwnership | undefined,
  allowCompartmentDirectMatch: boolean,
): boolean {
  if (perms.managedProjectIds.includes(entityId)) {
    return true;
  }
  if (
    allowCompartmentDirectMatch &&
    perms.managedCompartmentIds.includes(entityId)
  ) {
    return true;
  }
  return Boolean(
    ownership?.projectCompartmentId &&
      perms.managedCompartmentIds.includes(ownership.projectCompartmentId),
  );
}

/**
 * Enforce category-level and entity-scoped upload authorization for authenticated actors.
 */
export function canUploadCategory(
  perms: ServerPermissions,
  category: UploadCategory,
  entityId: string,
  ownership?: PrivateObjectOwnership,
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
    case "leadership_photo":
      if (perms.canManageCabinets || perms.isSystemAdmin) return true;
      return (perms.activeAssignments ?? []).some(
        (a) =>
          (a.base_role === "ketum" || a.base_role === "waketum") &&
          entityId === `${a.cabinet_id}-${a.base_role}`,
      );
    case "field_icon":
      return perms.canManageCabinets || perms.isSystemAdmin;
    case "project_logo":
    case "project_cover":
      return (
        perms.managedProjectIds.includes(entityId) ||
        (perms.isKakom &&
          matchesProjectOrCompartment(perms, entityId, ownership, true))
      );
    case "event_poster":
    case "event_qris":
      return perms.canManageEvents || perms.isSystemAdmin;
    case "article_cover":
      return perms.canManageArticles;
    case "cms_media":
      return (
        perms.canManageArticles ||
        perms.canReviewMedpart ||
        perms.isSystemAdmin
      );
    case "medpart_qris":
      return (
        perms.canReviewMedpart ||
        perms.canPublishMedpart ||
        perms.isSystemAdmin
      );
    case "business_image":
      return perms.canAccessKeanggotaan || perms.canManageBusinesses;
    case "achievement_doc":
      return perms.canManageAchievements;
    case "correspondence_file":
      return perms.canCreateLetter || perms.canReviewLetter;
    case "finance_proposal":
      return (
        perms.managedProjectIds.includes(entityId) ||
        ((perms.isKakom || perms.isStaff) &&
          matchesProjectOrCompartment(perms, entityId, ownership, true))
      );
    case "finance_tx_proof":
      return (
        perms.isBendum ||
        perms.managedProjectIds.includes(entityId) ||
        ((perms.isKakom || perms.isStaff) &&
          matchesProjectOrCompartment(perms, entityId, ownership, true)) ||
        (perms.isKabid &&
          (perms.managedFieldIds.includes(entityId) ||
            Boolean(
              ownership?.projectFieldId &&
                perms.managedFieldIds.includes(ownership.projectFieldId),
            )))
      );
    case "finance_disbursement_proof":
      return perms.canDisburseFund || perms.isBendum;
    case "dues_qris":
      return perms.isBendum || perms.isSystemAdmin;
    case "dues_payment_proof":
      return (
        entityId === perms.userId &&
        ((perms.activeAssignments?.length ?? 0) > 0 || perms.isSystemAdmin)
      );
    case "document_file":
      return perms.canAccessOrganization;
    case "lpj_attachment":
      return (
        !perms.isBendum &&
        (perms.managedProjectIds.includes(entityId) ||
          (perms.isKakom &&
            matchesProjectOrCompartment(perms, entityId, ownership, false)))
      );
    default: {
      const exhaustive: never = category;
      return exhaustive;
    }
  }
}

function isInvalidUuidError(
  error: { code?: string | null } | null | undefined,
): boolean {
  return error?.code === "22P02";
}

async function fetchProjectOwnership(
  projectId: string,
): Promise<PrivateObjectOwnership> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("projects")
    .select("id, field_id, compartment_id")
    .eq("id", projectId)
    .maybeSingle();

  if (error) {
    if (isInvalidUuidError(error)) {
      return {};
    }
    throw new Error(`Failed to resolve project ownership: ${error.message}`);
  }
  if (!data) {
    return {};
  }

  const row = data as {
    id: string;
    field_id: string | null;
    compartment_id: string | null;
  };
  return {
    projectId: row.id,
    projectFieldId: row.field_id,
    projectCompartmentId: row.compartment_id,
  };
}

/**
 * Determine whether `canAccessPrivateObjectKey` still needs entity metadata from Supabase
 * (i.e. caller lacks cabinet-wide privilege for this prefix).
 */
export function needsPrivateObjectOwnership(
  perms: ServerPermissions,
  sanitizedKey: string,
): boolean {
  if (perms.accountStatus !== "active") {
    return false;
  }

  const segments = sanitizedKey.split("/");
  if (segments.length < 3) {
    return false;
  }
  const [prefix, entityId] = segments;

  switch (prefix) {
    case "finance":
      if (
        perms.isBendum ||
        perms.canManageFinance ||
        perms.isTopManagement ||
        perms.isSekum ||
        perms.managedProjectIds.includes(entityId) ||
        (perms.isKakom && perms.managedCompartmentIds.includes(entityId))
      ) {
        return false;
      }
      return perms.isKakom || perms.isKabid;
    case "lpj":
      if (
        perms.canReviewLPJ ||
        perms.isTopManagement ||
        perms.isSekum ||
        perms.isBendum ||
        perms.managedProjectIds.includes(entityId)
      ) {
        return false;
      }
      return perms.isKakom || perms.isKabid;
    case "correspondence":
      if (perms.canReviewLetter || perms.isSekum || perms.isTopManagement) {
        return false;
      }
      return perms.canAccessOrganization;
    case "tickets":
      return !perms.isBendum;
    default:
      return false;
  }
}

/**
 * Resolve entity ownership metadata for private objects from Supabase admin queries.
 */
export async function resolvePrivateObjectOwnership(
  objectKey: string,
): Promise<PrivateObjectOwnership> {
  const sanitizedKey = sanitizePrivateObjectKey(objectKey);
  const segments = sanitizedKey.split("/");
  if (segments.length < 3) {
    return {};
  }

  const [prefix, entityId] = segments;
  if (!ENTITY_ID_REGEX.test(entityId)) {
    return {};
  }

  if (prefix === "finance" || prefix === "lpj") {
    return fetchProjectOwnership(entityId);
  }

  const admin = createSupabaseAdminClient();

  if (prefix === "correspondence") {
    const { data, error } = await admin
      .from("correspondence_requests")
      .select("id, submitter_user_id, project_id")
      .eq("id", entityId)
      .maybeSingle();

    if (error) {
      if (isInvalidUuidError(error)) {
        return {};
      }
      throw new Error(
        `Failed to resolve correspondence ownership: ${error.message}`,
      );
    }

    if (!data) {
      return fetchProjectOwnership(entityId);
    }

    const row = data as {
      id: string;
      submitter_user_id: string | null;
      project_id: string | null;
    };
    const projectOwnership = row.project_id
      ? await fetchProjectOwnership(row.project_id)
      : {};

    return {
      ...projectOwnership,
      correspondenceSubmitterId: row.submitter_user_id,
      projectId: row.project_id,
    };
  }

  if (prefix === "tickets") {
    const { data: resData, error: resError } = await admin
      .from("ticket_reservations")
      .select("id, event_id")
      .eq("id", entityId)
      .maybeSingle();

    if (resError) {
      if (isInvalidUuidError(resError)) {
        return {};
      }
      throw new Error(
        `Failed to resolve ticket reservation ownership: ${resError.message}`,
      );
    }

    const resRow = resData as { id: string; event_id: string | null } | null;
    const eventId = resRow?.event_id ?? entityId;

    const { data: eventData, error: eventError } = await admin
      .from("events")
      .select("id, project_id, lead_organizer_user_id")
      .eq("id", eventId)
      .maybeSingle();

    if (eventError) {
      if (isInvalidUuidError(eventError)) {
        return {};
      }
      throw new Error(`Failed to resolve event ownership: ${eventError.message}`);
    }

    if (!eventData) {
      return {};
    }

    const eventRow = eventData as {
      id: string;
      project_id: string | null;
      lead_organizer_user_id: string | null;
    };
    const projectOwnership = eventRow.project_id
      ? await fetchProjectOwnership(eventRow.project_id)
      : {};

    return {
      eventLeadOrganizerUserId: eventRow.lead_organizer_user_id,
      eventProjectId: eventRow.project_id,
      eventCompartmentId: projectOwnership.projectCompartmentId ?? null,
    };
  }

  return {};
}

/**
 * Resolve project compartment ownership for Kakom/Staff project-scoped uploads
 * when not already matched by `managedProjectIds` or `managedCompartmentIds`.
 */
export async function resolveUploadProjectOwnership(
  perms: ServerPermissions,
  category: UploadCategory,
  entityId: string,
): Promise<PrivateObjectOwnership | undefined> {
  if (perms.accountStatus !== "active") {
    return undefined;
  }

  const isKakomProjectUpload =
    (category === "project_logo" ||
      category === "project_cover" ||
      category === "lpj_attachment") &&
    perms.isKakom &&
    !perms.managedProjectIds.includes(entityId);

  const isUnitFinanceUpload =
    (category === "finance_proposal" || category === "finance_tx_proof") &&
    (perms.isKakom || perms.isStaff) &&
    !perms.managedProjectIds.includes(entityId) &&
    !perms.managedCompartmentIds.includes(entityId);

  if (!isKakomProjectUpload && !isUnitFinanceUpload) {
    return undefined;
  }

  return fetchProjectOwnership(entityId);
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

function isR2DevHostname(urlString: string): boolean {
  try {
    return new URL(urlString).hostname.toLowerCase().endsWith(".r2.dev");
  } catch {
    return false;
  }
}

const PUBLIC_BUCKET_PREFIXES = Array.from(
  new Set(
    Object.values(UPLOAD_POLICIES)
      .filter((p) => p.bucketType === "public")
      .map((p) => `${p.prefix}/`),
  ),
);

/**
 * Validates that an object key cleanly belongs to one of the public R2 prefixes
 * and never points to a private vault prefix.
 */
export function isPublicStorageObjectKey(key: string): boolean {
  let sanitized: string;
  try {
    sanitized = sanitizePrivateObjectKey(key);
  } catch {
    return false;
  }
  return PUBLIC_BUCKET_PREFIXES.some((prefix) => sanitized.startsWith(prefix));
}

function buildEffectivePublicAssetUrl(
  objectKey: string,
  publicBaseUrl: string,
): string | null {
  const cleanKey = objectKey.replace(/^\/+/, "");
  if (!publicBaseUrl) {
    return null;
  }
  if (isR2DevHostname(publicBaseUrl)) {
    return `/api/v1/storage/public?key=${encodeURIComponent(cleanKey)}`;
  }
  return `${publicBaseUrl}/${cleanKey}`;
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
      policy.bucketType === "public"
        ? buildEffectivePublicAssetUrl(objectKey, env.publicBaseUrl)
        : null,
    expiresInSec: UPLOAD_PRESIGN_TTL_SEC,
  };
}

/**
 * Upload an already-validated file buffer directly from the server to Cloudflare R2.
 * Used as a CORS-free same-origin path when direct browser PUT to R2 fails or is blocked.
 */
export async function uploadBufferToR2(
  input: ValidateObjectKeyInput & { buffer: Uint8Array },
): Promise<{
  objectKey: string;
  bucketType: BucketType;
  publicUrl: string | null;
  mimeType: string;
  sizeBytes: number;
}> {
  const { policy, normalizedMimeType, objectKey } = validateUploadInput(input);
  if (input.buffer.byteLength !== input.sizeBytes) {
    throw new ApiError(400, "Uploaded byte length mismatch", "INVALID_FILE_SIZE");
  }

  const env = getR2Env();
  const bucket =
    policy.bucketType === "public" ? env.publicBucket : env.privateBucket;

  const client = createR2Client(env);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: input.buffer,
      ContentType: normalizedMimeType,
      ContentLength: input.sizeBytes,
    }),
  );

  return {
    objectKey,
    bucketType: policy.bucketType,
    publicUrl:
      policy.bucketType === "public"
        ? buildEffectivePublicAssetUrl(objectKey, env.publicBaseUrl)
        : null,
    mimeType: normalizedMimeType,
    sizeBytes: input.sizeBytes,
  };
}

/**
 * Fetch a validated public-bucket object directly from R2 S3 API for same-origin delivery
 * (protects against blocked *.r2.dev domains in regions like Indonesia).
 */
export async function readPublicObjectFromR2(objectKey: string): Promise<{
  body: Uint8Array;
  contentType: string;
}> {
  const sanitizedKey = sanitizePrivateObjectKey(objectKey);
  if (!isPublicStorageObjectKey(sanitizedKey)) {
    throw new ApiError(403, "Forbidden object prefix", "FORBIDDEN");
  }

  const env = getR2Env();
  const client = createR2Client(env);
  const res = await client.send(
    new GetObjectCommand({
      Bucket: env.publicBucket,
      Key: sanitizedKey,
    }),
  );

  if (!res.Body) {
    throw new ApiError(404, "Berkas publik tidak ditemukan", "NOT_FOUND");
  }

  const bytes = await res.Body.transformToByteArray();
  const rawType = (res.ContentType ?? "").trim().toLowerCase();
  const safeContentType =
    PUBLIC_IMAGE_MIMES.includes(rawType as (typeof PUBLIC_IMAGE_MIMES)[number]) ||
    rawType === "application/pdf"
      ? rawType
      : "application/octet-stream";

  return {
    body: bytes,
    contentType: safeContentType,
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

/**
 * Best-effort deletion of a private R2 vault object (e.g. rejected dues proof cleanup).
 */
export async function deletePrivateObject(objectKey: string): Promise<void> {
  try {
    const sanitizedKey = sanitizePrivateObjectKey(objectKey);
    const env = getR2Env();
    const client = createR2Client(env);
    await client.send(
      new DeleteObjectCommand({
        Bucket: env.privateBucket,
        Key: sanitizedKey,
      }),
    );
  } catch (err) {
    console.warn(
      "[r2] best-effort deletePrivateObject skipped:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Best-effort deletion of a public R2 CDN object (only allows keys inside public prefixes).
 */
export async function deletePublicObject(objectKey: string): Promise<void> {
  try {
    const sanitizedKey = sanitizePrivateObjectKey(objectKey);
    if (!isPublicStorageObjectKey(sanitizedKey)) {
      return;
    }
    const env = getR2Env();
    const client = createR2Client(env);
    await client.send(
      new DeleteObjectCommand({
        Bucket: env.publicBucket,
        Key: sanitizedKey,
      }),
    );
  } catch (err) {
    console.warn(
      "[r2] best-effort deletePublicObject skipped:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Removes an obsolete R2 object when a DB record's key is replaced, cleared, or deleted.
 * Safely skips URLs, local `/assets/...` paths, empty strings, or unchanged keys.
 */
export async function cleanupReplacedR2Object(input: {
  bucketType: BucketType;
  oldKey: string | null | undefined;
  newKey?: string | null | undefined;
}): Promise<void> {
  const prev = input.oldKey?.trim() ?? "";
  const next = input.newKey?.trim() ?? "";
  if (!prev || prev === next) return;
  if (
    prev.startsWith("/") ||
    prev.startsWith("http://") ||
    prev.startsWith("https://")
  ) {
    return;
  }

  if (input.bucketType === "public") {
    await deletePublicObject(prev);
  } else {
    await deletePrivateObject(prev);
  }
}

/**
 * Resolve a stored R2 object key or URL into a usable public URL.
 * Rewrites blocked `*.r2.dev` URLs to `/api/v1/storage/public?key=...` so Indonesian ISPs never block media.
 * Preserves custom HTTPS CDN domains and root-relative URLs; returns null if empty or public R2 base URL is unset.
 */
export function resolvePublicAssetUrl(
  objectKey: string | null | undefined,
): string | null {
  const trimmed = objectKey?.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    if (isR2DevHostname(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        const extractedKey = parsed.pathname.replace(/^\/+/, "");
        if (extractedKey && isPublicStorageObjectKey(extractedKey)) {
          return `/api/v1/storage/public?key=${encodeURIComponent(extractedKey)}`;
        }
      } catch {
        // fallback below
      }
    }
    return trimmed;
  }

  if (trimmed.startsWith("/")) {
    return trimmed;
  }

  const publicBaseUrl = (
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() || ""
  ).replace(/\/+$/, "");

  return buildEffectivePublicAssetUrl(trimmed, publicBaseUrl);
}
