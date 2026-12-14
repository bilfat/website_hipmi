import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ApiError, type ServerPermissions } from "./permissions";
import { resolvePublicAssetUrl } from "./r2";
import type { BaseRole, SpecialServiceKey } from "@/types/domain";

export const ENTITY_ID_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/;

export const idParamSchema = z
  .string()
  .trim()
  .regex(ENTITY_ID_PATTERN, "Format ID tidak valid");

export const STRUCTURAL_LEADERSHIP_ROLES = [
  "ketum",
  "waketum",
  "sekjen",
  "sekum",
  "bendum",
  "kabid",
  "kakom",
] as const;

export const ALL_STRUCTURAL_ROLES = [
  ...STRUCTURAL_LEADERSHIP_ROLES,
  "staff",
] as const;

export const SPECIAL_SERVICE_KEYS: readonly SpecialServiceKey[] = [
  "cadres",
  "achievements",
  "medpart",
  "articles",
  "feedback",
  "businesses",
  "companies",
];

export const specialServiceKeySchema = z.enum([
  "cadres",
  "achievements",
  "medpart",
  "articles",
  "feedback",
  "businesses",
  "companies",
]);

export const lpjReviewerScopeSchema = z.enum([
  "top_management",
  "sekum",
  "both",
]);

export const emptyStringToNull = (val: unknown): unknown =>
  typeof val === "string" && val.trim() === "" ? null : val;

export const nullableTrimmed = (max: number) =>
  z.preprocess(emptyStringToNull, z.string().trim().max(max).nullable());

export const optionalNullableId = z.preprocess(
  emptyStringToNull,
  idParamSchema.nullable().optional(),
);

export const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
  .refine((value) => {
    const [yStr, mStr, dStr] = value.split("-");
    const year = Number(yStr);
    const month = Number(mStr);
    const day = Number(dStr);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month - 1 &&
      parsed.getUTCDate() === day
    );
  }, "Tanggal kalender tidak valid");

export const safeHttpUrlSchema = z.preprocess(
  emptyStringToNull,
  z
    .string()
    .trim()
    .max(500)
    .pipe(z.url("Format URL tidak valid"))
    .refine(
      (url) => url.startsWith("https://") || url.startsWith("http://"),
      "URL harus menggunakan protokol http atau https",
    )
    .nullable(),
);

export function assertValidId(value: string, label = "ID"): string {
  const parsed = idParamSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(400, `${label} tidak valid`, "INVALID_ID");
  }
  return parsed.data;
}

export function assertSafePublicObjectKey(
  key: string,
  label = "object_key",
): string {
  if (
    typeof key !== "string" ||
    key.length === 0 ||
    key !== key.trim() ||
    /[\u0000-\u001f\u007f]/.test(key) ||
    /%(?:2e|2f|5c|00|25)/i.test(key) ||
    key.includes("..") ||
    key.includes("\\") ||
    key.startsWith("/") ||
    key.endsWith("/")
  ) {
    throw new ApiError(400, `${label} tidak valid`, "INVALID_OBJECT_KEY");
  }
  const segments = key.split("/");
  if (segments.some((seg) => seg.length === 0 || seg === "." || seg === "..")) {
    throw new ApiError(400, `${label} tidak valid`, "INVALID_OBJECT_KEY");
  }
  return key;
}

export async function parseOptionalJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let rawText = "";
  try {
    rawText = await request.text();
  } catch {
    throw new ApiError(400, "Invalid JSON request body", "INVALID_JSON");
  }
  if (rawText.trim().length === 0) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new ApiError(400, "Request body must be a JSON object", "INVALID_JSON");
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, "Invalid JSON request body", "INVALID_JSON");
  }
}

export function requireSystemAdmin(perms: ServerPermissions): void {
  if (!perms.isSystemAdmin) {
    throw new ApiError(
      403,
      "FORBIDDEN: Hanya Admin Sistem aktif yang berhak melakukan tindakan ini",
      "FORBIDDEN",
    );
  }
}

export function requireCadreVerifier(perms: ServerPermissions): void {
  if (!perms.canVerifyCadres && !perms.isSystemAdmin) {
    throw new ApiError(
      403,
      "FORBIDDEN: Hanya unit pengelola Database Kader atau Admin Sistem yang berhak melakukan tindakan ini",
      "FORBIDDEN",
    );
  }
}

export function canReadCadreDirectory(perms: ServerPermissions): boolean {
  return (
    perms.isSystemAdmin ||
    perms.canVerifyCadres ||
    perms.canManageCadres ||
    perms.activeAssignments.length > 0
  );
}

export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export interface SupabaseLikeError {
  message?: string;
  code?: string | null;
}

export function throwMappedDbError(
  error: SupabaseLikeError | null | undefined,
  options: {
    defaultMessage: string;
    defaultCode?: string;
    conflictMessage?: string;
    conflictCode?: string;
    inUseMessage?: string;
    inUseCode?: string;
    treatInvalidUuidAsNotFound?: boolean;
    notFoundMessage?: string;
  },
): never {
  const code = error?.code ?? "";
  if (code === "23505") {
    throw new ApiError(
      409,
      options.conflictMessage ?? "Data duplikat sudah ada dalam sistem",
      options.conflictCode ?? "CONFLICT",
    );
  }
  if (code === "23503") {
    throw new ApiError(
      409,
      options.inUseMessage ??
        "Data masih direferensikan oleh entitas lain dan tidak dapat dihapus",
      options.inUseCode ?? "RESOURCE_IN_USE",
    );
  }
  if (code === "22P02") {
    if (options.treatInvalidUuidAsNotFound) {
      throw new ApiError(
        404,
        options.notFoundMessage ?? "Data tidak ditemukan",
        "NOT_FOUND",
      );
    }
    throw new ApiError(400, "Format ID tidak valid", "INVALID_ID");
  }
  throw new ApiError(
    500,
    options.defaultMessage,
    options.defaultCode ?? "DATABASE_ERROR",
  );
}

export async function resolveActorName(
  admin: SupabaseClient,
  userId: string,
  fallbackEmail: string | null,
): Promise<string> {
  const { data } = await admin
    .from("profiles")
    .select("name")
    .eq("id", userId)
    .maybeSingle();
  const row = data as { name?: string | null } | null;
  if (row?.name && row.name.trim().length > 0) {
    return row.name.trim();
  }
  return fallbackEmail ?? userId;
}

export interface CabinetDbRow {
  id: string;
  name: string;
  period_label: string;
  logo_key: string | null;
  philosophy: string | null;
  vision: string | null;
  mission: unknown;
  logo_mindmap_items: unknown;
  period_start: string;
  period_end: string;
  status: "active" | "archived";
  archived_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export function mapCabinetRecord(row: CabinetDbRow) {
  return {
    id: row.id,
    name: row.name,
    period: row.period_label,
    period_label: row.period_label,
    logo: resolvePublicAssetUrl(row.logo_key) ?? "",
    logo_key: row.logo_key ?? null,
    philosophy: row.philosophy ?? "",
    vision: row.vision ?? "",
    mission: Array.isArray(row.mission)
      ? row.mission.filter((item): item is string => typeof item === "string")
      : [],
    logo_mindmap_items: Array.isArray(row.logo_mindmap_items)
      ? row.logo_mindmap_items
      : [],
    period_start: row.period_start,
    period_end: row.period_end,
    status: row.status,
    archived_at: row.archived_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export interface LeadershipDbRow {
  id: string;
  cabinet_id: string;
  profile_id: string | null;
  leader_role: "ketum" | "waketum";
  display_name: string;
  role_title: string;
  sub_role: string | null;
  tag: string | null;
  faculty_name: string | null;
  study_program_name: string | null;
  photo_key: string | null;
  is_full_body_photo: boolean | null;
  quote: string | null;
  duties: unknown;
  achievements: unknown;
  official_email: string | null;
  linkedin_url: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export function mapLeadershipRecord(row: LeadershipDbRow) {
  return {
    id: row.id,
    cabinet_id: row.cabinet_id,
    profile_id: row.profile_id ?? null,
    leader_role: row.leader_role,
    display_name: row.display_name,
    role_title: row.role_title,
    sub_role: row.sub_role ?? "",
    tag: row.tag ?? "",
    faculty_name: row.faculty_name ?? "",
    study_program_name: row.study_program_name ?? "",
    photo_key: row.photo_key ?? null,
    photo_url: resolvePublicAssetUrl(row.photo_key) ?? "",
    is_full_body_photo: Boolean(row.is_full_body_photo),
    quote: row.quote ?? "",
    duties: Array.isArray(row.duties)
      ? row.duties.filter((item): item is string => typeof item === "string")
      : [],
    achievements: Array.isArray(row.achievements)
      ? row.achievements.filter(
          (item): item is string => typeof item === "string",
        )
      : [],
    official_email: row.official_email ?? null,
    instagram_url: row.linkedin_url ?? null,
    linkedin_url: row.linkedin_url ?? null,
    updated_by: row.updated_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export interface FieldDbRow {
  id: string;
  cabinet_id: string;
  code: string;
  name: string;
  description: string | null;
  mandate: string | null;
  focus_areas: unknown;
  theme_color: string | null;
  icon_key: string | null;
  sort_order: number | null;
  created_at?: string;
  updated_at?: string;
}

export function mapFieldRecord(row: FieldDbRow) {
  return {
    id: row.id,
    cabinet_id: row.cabinet_id,
    code: row.code,
    name: row.name,
    description: row.description ?? "",
    mandate: row.mandate ?? "",
    focus_areas: Array.isArray(row.focus_areas)
      ? row.focus_areas.filter(
          (item): item is string => typeof item === "string",
        )
      : [],
    theme_color: row.theme_color ?? null,
    icon_key: row.icon_key ?? null,
    icon_path: resolvePublicAssetUrl(row.icon_key) ?? "",
    sort_order: Number(row.sort_order ?? 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function fetchCabinetOrThrow(
  admin: SupabaseClient,
  cabinetId: string,
): Promise<CabinetDbRow> {
  assertValidId(cabinetId, "Cabinet ID");
  const { data, error } = await admin
    .from("cabinets")
    .select(
      "id, name, period_label, logo_key, philosophy, vision, mission, logo_mindmap_items, period_start, period_end, status, archived_at, created_at, updated_at",
    )
    .eq("id", cabinetId)
    .maybeSingle();

  if (error) {
    throwMappedDbError(error, {
      defaultMessage: "Gagal memuat data kabinet",
      treatInvalidUuidAsNotFound: true,
      notFoundMessage: "Kabinet tidak ditemukan",
    });
  }
  if (!data) {
    throw new ApiError(404, "Kabinet tidak ditemukan", "CABINET_NOT_FOUND");
  }
  return data as CabinetDbRow;
}

export async function assertCabinetActive(
  admin: SupabaseClient,
  cabinetId: string,
): Promise<CabinetDbRow> {
  const cabinet = await fetchCabinetOrThrow(admin, cabinetId);
  if (cabinet.status !== "active") {
    throw new ApiError(
      409,
      "Kabinet yang sudah diarsipkan bersifat read-only dan tidak dapat diubah",
      "CABINET_ARCHIVED",
    );
  }
  return cabinet;
}

const TERMINAL_LETTER_STATUSES = new Set([
  "draft",
  "approved",
  "completed",
  "rejected",
  "archived",
]);
const TERMINAL_FUND_STATUSES = new Set(["draft", "settled", "rejected"]);
const TERMINAL_LPJ_STATUSES = new Set(["approved", "archived"]);

export interface CabinetArchiveReadiness {
  cabinet_id: string;
  status: "active" | "archived";
  open_projects_count: number;
  pending_letters_count: number;
  unsettled_funds_count: number;
  pending_lpjs_count: number;
  active_assignments_count: number;
  total_blockers: number;
  canArchive: boolean;
}

export async function computeCabinetArchiveReadiness(
  admin: SupabaseClient,
  cabinet: CabinetDbRow,
): Promise<CabinetArchiveReadiness> {
  const [projectsRes, lettersRes, fundsRes, lpjsRes, assignmentsRes] =
    await Promise.all([
      admin
        .from("projects")
        .select("id, operational_status")
        .eq("cabinet_id", cabinet.id),
      admin
        .from("correspondence_requests")
        .select("id, status")
        .eq("cabinet_id", cabinet.id),
      admin
        .from("fund_requests")
        .select("id, status")
        .eq("cabinet_id", cabinet.id),
      admin
        .from("lpj_reports")
        .select("id, status")
        .eq("cabinet_id", cabinet.id),
      admin
        .from("cabinet_assignments")
        .select("id, status")
        .eq("cabinet_id", cabinet.id)
        .eq("status", "active"),
    ]);

  if (projectsRes.error) {
    throwMappedDbError(projectsRes.error, {
      defaultMessage: "Gagal memeriksa status program kerja kabinet",
    });
  }
  if (lettersRes.error) {
    throwMappedDbError(lettersRes.error, {
      defaultMessage: "Gagal memeriksa status persuratan kabinet",
    });
  }
  if (fundsRes.error) {
    throwMappedDbError(fundsRes.error, {
      defaultMessage: "Gagal memeriksa status pengajuan dana kabinet",
    });
  }
  if (lpjsRes.error) {
    throwMappedDbError(lpjsRes.error, {
      defaultMessage: "Gagal memeriksa status LPJ kabinet",
    });
  }
  if (assignmentsRes.error) {
    throwMappedDbError(assignmentsRes.error, {
      defaultMessage: "Gagal memeriksa penugasan aktif kabinet",
    });
  }

  const projects = (projectsRes.data ?? []) as Array<{
    id: string;
    operational_status: string;
  }>;
  const letters = (lettersRes.data ?? []) as Array<{
    id: string;
    status: string;
  }>;
  const funds = (fundsRes.data ?? []) as Array<{
    id: string;
    status: string;
  }>;
  const lpjs = (lpjsRes.data ?? []) as Array<{
    id: string;
    status: string;
  }>;
  const activeAssignments = (assignmentsRes.data ?? []) as Array<{
    id: string;
    status: string;
  }>;

  const openProjectsCount = projects.filter(
    (p) =>
      p.operational_status !== "archived" &&
      p.operational_status !== "cancelled",
  ).length;
  const pendingLettersCount = letters.filter(
    (l) => !TERMINAL_LETTER_STATUSES.has(l.status),
  ).length;
  const unsettledFundsCount = funds.filter(
    (f) => !TERMINAL_FUND_STATUSES.has(f.status),
  ).length;
  const pendingLpjsCount = lpjs.filter(
    (l) => !TERMINAL_LPJ_STATUSES.has(l.status),
  ).length;
  const activeAssignmentsCount = activeAssignments.filter(
    (a) => a.status === "active",
  ).length;

  const totalBlockers =
    openProjectsCount +
    pendingLettersCount +
    unsettledFundsCount +
    pendingLpjsCount;

  return {
    cabinet_id: cabinet.id,
    status: cabinet.status,
    open_projects_count: openProjectsCount,
    pending_letters_count: pendingLettersCount,
    unsettled_funds_count: unsettledFundsCount,
    pending_lpjs_count: pendingLpjsCount,
    active_assignments_count: activeAssignmentsCount,
    total_blockers: totalBlockers,
    canArchive: cabinet.status === "active" && totalBlockers === 0,
  };
}

/**
 * Neutralize spreadsheet formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * and apply standard RFC 4180 CSV double-quote escaping.
 */
export function escapeCsvCell(value: unknown): string {
  let str =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : JSON.stringify(value);

  if (/^[\t\r ]*[=+\-@]|^[\t\r]/.test(str)) {
    str = `'${str}`;
  }

  return `"${str.replace(/"/g, '""')}"`;
}

export async function resolveOrGenerateUniqueMemberId(
  admin: SupabaseClient,
  options: {
    userId: string;
    nim: string | null;
    explicitMemberId?: string | null;
    presetMemberId?: string | null;
    existingMemberId?: string | null;
  },
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const nimPart =
    options.nim && options.nim.trim().length > 0
      ? options.nim.trim().replace(/\s+/g, "")
      : options.userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase() ||
        "KADER";

  const preferred =
    options.explicitMemberId?.trim() ||
    options.presetMemberId?.trim() ||
    options.existingMemberId?.trim() ||
    `HIPMI-TU-${year}-${nimPart}`;

  let candidate = preferred;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await admin
      .from("profiles")
      .select("id")
      .eq("member_id", candidate)
      .neq("id", options.userId)
      .limit(1)
      .maybeSingle();

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memeriksa keunikan nomor e-KTA",
      });
    }

    if (!data) {
      return candidate;
    }

    if (options.explicitMemberId?.trim()) {
      throw new ApiError(
        409,
        "Nomor e-KTA tersebut sudah digunakan oleh kader lain",
        "MEMBER_ID_ALREADY_EXISTS",
      );
    }

    const suffix = randomBytes(2).toString("hex").toUpperCase();
    candidate = `HIPMI-TU-${year}-${nimPart}-${suffix}`;
  }

  return `HIPMI-TU-${year}-${nimPart}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function resolveMasterPositionForAssignment(
  admin: SupabaseClient,
  cabinetId: string,
  baseRole: BaseRole,
  requestedPositionId?: string | null,
): Promise<{ id: string; title: string }> {
  if (requestedPositionId) {
    const { data, error } = await admin
      .from("master_positions")
      .select("id, cabinet_id, title, base_role")
      .eq("id", requestedPositionId)
      .eq("cabinet_id", cabinetId)
      .maybeSingle();

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat master jabatan",
        treatInvalidUuidAsNotFound: true,
        notFoundMessage: "Master jabatan tidak ditemukan",
      });
    }
    if (!data) {
      throw new ApiError(
        404,
        "Master jabatan tidak ditemukan pada kabinet ini",
        "MASTER_POSITION_NOT_FOUND",
      );
    }
    const row = data as { id: string; title: string; base_role: BaseRole };
    if (row.base_role !== baseRole) {
      throw new ApiError(
        400,
        `Master jabatan '${row.title}' tidak sesuai dengan role '${baseRole}'`,
        "MASTER_POSITION_ROLE_MISMATCH",
      );
    }
    return { id: row.id, title: row.title };
  }

  const { data, error } = await admin
    .from("master_positions")
    .select("id, title")
    .eq("cabinet_id", cabinetId)
    .eq("base_role", baseRole)
    .limit(1)
    .maybeSingle();

  if (error) {
    throwMappedDbError(error, {
      defaultMessage: "Gagal mencari master jabatan kabinet",
    });
  }
  if (!data) {
    throw new ApiError(
      400,
      `Belum ada master jabatan untuk role '${baseRole}' pada kabinet ini`,
      "MASTER_POSITION_NOT_FOUND",
    );
  }
  const row = data as { id: string; title: string };
  return { id: row.id, title: row.title };
}
