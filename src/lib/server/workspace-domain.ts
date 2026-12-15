import { ApiError, type ServerPermissions } from "@/lib/server/permissions";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import {
  assertValidId,
  fetchCabinetOrThrow,
  resolveActorName,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProjectOperationalStatus } from "@/types/domain";

export const PROJECT_OPERATIONAL_STATUSES = [
  "draft",
  "planned",
  "ongoing",
  "post_event",
  "archived",
] as const;

export const PROJECT_PUBLICATION_STATUSES = [
  "unpublished",
  "draft",
  "review",
  "published",
  "archived",
] as const;

export const TASK_STATUSES = [
  "To Do",
  "In Progress",
  "Blocked",
  "Done",
] as const;

export const ROSTER_ACCESS_LEVELS = ["Manager", "Member"] as const;

export const CALENDAR_CATEGORIES = [
  "Rapat",
  "Pleno",
  "Radiv",
  "Event Formal",
  "Main Event Proker",
  "Lainnya",
] as const;

export const VISIBILITY_VALUES = ["public", "internal"] as const;

export const PROJECT_SELECT =
  "id, cabinet_id, field_id, compartment_id, name, purpose, description, start_date, main_event_date, target_date, hide_main_event_date_public, location, logo_key, cover_key, tag, operational_status, publication_status, created_by, closed_by, closed_at, created_at, updated_at";

export interface ProjectDbRow {
  id: string;
  cabinet_id: string;
  field_id: string;
  compartment_id: string;
  name: string;
  purpose: string;
  description: string;
  start_date: string;
  main_event_date: string | null;
  target_date: string | null;
  hide_main_event_date_public: boolean;
  location: string;
  logo_key: string | null;
  cover_key: string | null;
  tag: string | null;
  operational_status: ProjectOperationalStatus;
  publication_status: string;
  created_by: string;
  closed_by: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export function mapProjectRow(row: ProjectDbRow) {
  return {
    id: row.id,
    cabinet_id: row.cabinet_id,
    field_id: row.field_id,
    compartment_id: row.compartment_id,
    name: row.name,
    purpose: row.purpose,
    description: row.description,
    start_date: row.start_date,
    main_event_date: row.main_event_date ?? undefined,
    target_date: row.target_date ?? undefined,
    hide_main_event_date_public: row.hide_main_event_date_public,
    location: row.location,
    logo_key: row.logo_key,
    logo_url: resolvePublicAssetUrl(row.logo_key) ?? undefined,
    cover_key: row.cover_key,
    cover_url: resolvePublicAssetUrl(row.cover_key) ?? undefined,
    tag: row.tag ?? undefined,
    operational_status: row.operational_status,
    publication_status: row.publication_status,
    created_by: row.created_by,
    closed_by: row.closed_by,
    closed_at: row.closed_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function canReadProject(
  perms: ServerPermissions,
  project: Pick<ProjectDbRow, "id" | "cabinet_id" | "field_id" | "compartment_id">,
): boolean {
  if (perms.isSystemAdmin) return true;
  if (perms.accountStatus !== "active" || project.cabinet_id !== perms.activeCabinetId) return false;
  if (perms.isTopManagement || perms.isSekum || perms.isBendum) {
    return true;
  }
  if (perms.isKabid && perms.managedFieldIds.includes(project.field_id)) {
    return true;
  }
  if (
    (perms.isKakom || perms.isStaff) &&
    perms.managedCompartmentIds.includes(project.compartment_id)
  ) {
    return true;
  }
  if (perms.managedProjectIds.includes(project.id)) {
    return true;
  }
  return false;
}

export function canManageProjectOperations(
  perms: ServerPermissions,
  project: Pick<ProjectDbRow, "id" | "compartment_id">,
): boolean {
  if (perms.isKakom && perms.managedCompartmentIds.includes(project.compartment_id)) {
    return true;
  }
  if (perms.managedProjectIds.includes(project.id)) {
    return true;
  }
  return false;
}

export function isProjectOwnerKakom(
  perms: ServerPermissions,
  project: Pick<ProjectDbRow, "compartment_id">,
): boolean {
  return (
    perms.isKakom && perms.managedCompartmentIds.includes(project.compartment_id)
  );
}

export function assertCanReadProject(
  perms: ServerPermissions,
  project: Pick<ProjectDbRow, "id" | "cabinet_id" | "field_id" | "compartment_id">,
): void {
  if (!canReadProject(perms, project)) {
    throw new ApiError(
      403,
      "Anda tidak memiliki akses ke program kerja ini",
      "PROJECT_FORBIDDEN",
    );
  }
}

export function assertCanManageProjectOperations(
  perms: ServerPermissions,
  project: Pick<ProjectDbRow, "id" | "compartment_id">,
): void {
  if (!canManageProjectOperations(perms, project)) {
    throw new ApiError(
      403,
      "Hanya Kepala Kompartemen pemilik atau Pengelola Proker aktif yang dapat mengubah data ini",
      "PROJECT_WRITE_FORBIDDEN",
    );
  }
}

export function assertIsProjectOwnerKakom(
  perms: ServerPermissions,
  project: Pick<ProjectDbRow, "compartment_id">,
): void {
  if (!isProjectOwnerKakom(perms, project)) {
    throw new ApiError(
      403,
      "Hanya Kepala Kompartemen pemilik unit yang berwenang melakukan tindakan ini",
      "OWNER_KAKOM_REQUIRED",
    );
  }
}

export async function fetchProjectOrThrow(
  admin: SupabaseClient,
  projectId: string,
): Promise<ProjectDbRow> {
  assertValidId(projectId, "Project ID");
  const { data, error } = await admin
    .from("projects")
    .select(PROJECT_SELECT)
    .eq("id", projectId)
    .maybeSingle();

  if (error) {
    throwMappedDbError(error, {
      defaultMessage: "Gagal memuat data program kerja",
      treatInvalidUuidAsNotFound: true,
      notFoundMessage: "Program kerja tidak ditemukan",
    });
  }
  if (!data) {
    throw new ApiError(404, "Program kerja tidak ditemukan", "PROJECT_NOT_FOUND");
  }
  return data as ProjectDbRow;
}

export async function assertProjectWritable(
  admin: SupabaseClient,
  projectId: string,
): Promise<ProjectDbRow> {
  const project = await fetchProjectOrThrow(admin, projectId);
  const cabinet = await fetchCabinetOrThrow(admin, project.cabinet_id);
  if (cabinet.status !== "active") {
    throw new ApiError(
      409,
      "Kabinet telah diarsipkan (Read-Only)",
      "CABINET_ARCHIVED",
    );
  }
  if (project.operational_status === "archived") {
    throw new ApiError(
      409,
      "Program kerja telah diarsipkan dan bersifat Read-Only",
      "PROJECT_ARCHIVED",
    );
  }
  return project;
}

export async function computeProjectClosureReadiness(
  admin: SupabaseClient,
  projectId: string,
) {
  const [projectRes, lpjRes, lettersRes, fundsRes, tasksRes] = await Promise.all([
    admin
      .from("projects")
      .select("id, operational_status")
      .eq("id", projectId)
      .maybeSingle(),
    admin
      .from("lpj_reports")
      .select("id, status, updated_at")
      .eq("project_id", projectId)
      .order("updated_at", { ascending: false })
      .limit(1),
    admin
      .from("correspondence_requests")
      .select("id, title, status")
      .eq("project_id", projectId),
    admin
      .from("fund_requests")
      .select("id, purpose, status")
      .eq("project_id", projectId),
    admin
      .from("project_tasks")
      .select("id, title, status")
      .eq("project_id", projectId),
  ]);

  if (projectRes.error || lpjRes.error || lettersRes.error || fundsRes.error || tasksRes.error) {
    throw new ApiError(
      500,
      "Gagal memeriksa kesiapan penutupan program kerja",
      "CLOSURE_CHECK_FAILED",
    );
  }

  const isCancelled =
    (projectRes.data as { operational_status?: string } | null)?.operational_status ===
    "cancelled";

  const latestLpj = (lpjRes.data?.[0] ?? null) as
    | { id: string; status: string; updated_at: string }
    | null;
  const lpjApproved = isCancelled || latestLpj?.status === "approved";

  const letters = (lettersRes.data ?? []) as Array<{
    id: string;
    title: string;
    status: string;
  }>;
  const blockingLetters = letters.filter(
    (l) => !["draft", "completed", "rejected", "archived"].includes(l.status),
  );

  const funds = (fundsRes.data ?? []) as Array<{
    id: string;
    purpose: string;
    status: string;
  }>;
  const blockingFunds = funds.filter(
    (f) => !["draft", "settled", "rejected"].includes(f.status),
  );

  const tasks = (tasksRes.data ?? []) as Array<{
    id: string;
    title: string;
    status: string;
  }>;
  const incompleteTasks = tasks.filter((t) => t.status !== "Done");

  const blockers: string[] = [];
  if (!lpjApproved) {
    blockers.push(
      latestLpj
        ? `LPJ belum disetujui (status saat ini: ${latestLpj.status})`
        : "LPJ belum diajukan dan disetujui",
    );
  }
  if (blockingLetters.length > 0) {
    blockers.push(
      `${blockingLetters.length} pengajuan surat proker belum selesai (completed/rejected)`,
    );
  }
  if (blockingFunds.length > 0) {
    blockers.push(
      `${blockingFunds.length} pengajuan dana proker belum tuntas (settled/rejected)`,
    );
  }

  const warnings: string[] = [];
  if (incompleteTasks.length > 0) {
    warnings.push(
      `${incompleteTasks.length} tugas pada Task Board belum berstatus Done`,
    );
  }

  return {
    ready: blockers.length === 0,
    blockers,
    warnings,
    summary: {
      lpj_status: latestLpj?.status ?? null,
      lpj_approved: lpjApproved,
      total_letters: letters.length,
      blocking_letters_count: blockingLetters.length,
      total_fund_requests: funds.length,
      blocking_fund_requests_count: blockingFunds.length,
      total_tasks: tasks.length,
      incomplete_tasks_count: incompleteTasks.length,
    },
  };
}

export { resolveActorName };
