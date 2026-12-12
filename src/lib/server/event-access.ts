import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, type ServerPermissions } from "./permissions";

export interface EventScope {
  id: string;
  cabinet_id: string;
  project_id: string | null;
  lead_organizer_user_id: string;
  project_compartment_id: string | null;
}

export function canManageEvent(perms: ServerPermissions, event: EventScope): boolean {
  if (perms.accountStatus !== "active") return false;
  if (perms.isSystemAdmin) return true;
  if (!perms.canManageEvents) return false;
  if (!perms.activeCabinetId || event.cabinet_id !== perms.activeCabinetId) return false;
  return (
    perms.isTopManagement ||
    event.lead_organizer_user_id === perms.userId ||
    (event.project_id !== null && perms.managedProjectIds.includes(event.project_id)) ||
    (perms.isKakom &&
      event.project_compartment_id !== null &&
      perms.managedCompartmentIds.includes(event.project_compartment_id))
  );
}

export function canScanEvent(perms: ServerPermissions, event: EventScope): boolean {
  if (perms.accountStatus !== "active" || !perms.canScanAttendance) return false;
  if (!perms.activeCabinetId || event.cabinet_id !== perms.activeCabinetId) return false;
  return (
    canManageEvent(perms, event) ||
    (perms.isStaff &&
      event.project_compartment_id !== null &&
      perms.managedCompartmentIds.includes(event.project_compartment_id))
  );
}

export function assertCanScanEvent(perms: ServerPermissions, event: EventScope): void {
  if (!canScanEvent(perms, event)) {
    throw new ApiError(403, "Anda tidak berwenang memindai tiket event ini", "EVENT_FORBIDDEN");
  }
}

export function assertCanManageEvent(perms: ServerPermissions, event: EventScope): void {
  if (!canManageEvent(perms, event)) {
    throw new ApiError(403, "Anda tidak berwenang mengelola event ini", "EVENT_FORBIDDEN");
  }
}

export async function fetchEventScope(
  admin: SupabaseClient,
  eventId: string,
): Promise<EventScope> {
  const { data: event, error } = await admin
    .from("events")
    .select("id, cabinet_id, project_id, lead_organizer_user_id")
    .eq("id", eventId)
    .maybeSingle();

  if (error || !event) {
    throw new ApiError(404, "Event tidak ditemukan", "EVENT_NOT_FOUND");
  }
  const { data: cabinet, error: cabinetError } = await admin.from("cabinets")
    .select("id, status").eq("id", event.cabinet_id).maybeSingle();
  if (cabinetError || !cabinet || cabinet.status !== "active") {
    throw new ApiError(409, "Kabinet event tidak aktif", "EVENT_CABINET_INACTIVE");
  }

  let projectCompartmentId: string | null = null;
  if (event.project_id) {
    const { data: project, error: projectError } = await admin
      .from("projects")
      .select("id, cabinet_id, compartment_id, operational_status")
      .eq("id", event.project_id)
      .maybeSingle();
    if (projectError || !project || project.cabinet_id !== event.cabinet_id || project.operational_status === "archived") {
      throw new ApiError(409, "Relasi proker event tidak valid", "INVALID_EVENT_PROJECT");
    }
    projectCompartmentId = project.compartment_id;
  }

  return {
    id: event.id,
    cabinet_id: event.cabinet_id,
    project_id: event.project_id,
    lead_organizer_user_id: event.lead_organizer_user_id,
    project_compartment_id: projectCompartmentId,
  };
}

export async function assertCanCreateEvent(
  admin: SupabaseClient,
  perms: ServerPermissions,
  cabinetId: string,
  projectId: string | null,
): Promise<void> {
  if (
    perms.accountStatus !== "active" ||
    (!perms.canManageEvents && !perms.isSystemAdmin) ||
    (!perms.isSystemAdmin && cabinetId !== perms.activeCabinetId)
  ) {
    throw new ApiError(403, "Anda tidak berwenang membuat event di kabinet ini", "EVENT_FORBIDDEN");
  }
  if (!projectId && (perms.isSystemAdmin || perms.isTopManagement || perms.isKakom)) return;
  if (!projectId) throw new ApiError(403, "Event pengelola proker harus terkait proker", "EVENT_PROJECT_REQUIRED");

  const { data: project, error } = await admin.from("projects")
    .select("id, cabinet_id, compartment_id, operational_status")
    .eq("id", projectId).maybeSingle();
  if (error || !project || project.cabinet_id !== cabinetId || project.operational_status === "archived") {
    throw new ApiError(403, "Proker event tidak berada dalam scope aktif", "EVENT_PROJECT_FORBIDDEN");
  }
  if (perms.isSystemAdmin || perms.isTopManagement) return;
  if (
    !perms.managedProjectIds.includes(projectId) &&
    !(perms.isKakom && perms.managedCompartmentIds.includes(project.compartment_id))
  ) {
    throw new ApiError(403, "Anda tidak mengelola proker event ini", "EVENT_PROJECT_FORBIDDEN");
  }
}
