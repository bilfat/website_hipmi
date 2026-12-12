import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, type ServerPermissions } from "./permissions";

export function assertActiveCabinetScope(
  perms: ServerPermissions,
  cabinetId: string,
): void {
  if (
    perms.accountStatus !== "active" ||
    (!perms.isSystemAdmin &&
      (!perms.activeCabinetId || cabinetId !== perms.activeCabinetId))
  ) {
    throw new ApiError(403, "Objek berada di luar kabinet aktif Anda", "CABINET_FORBIDDEN");
  }
}

export async function assertWritableProjectScope(
  admin: SupabaseClient,
  perms: ServerPermissions,
  cabinetId: string,
  projectId: string | null | undefined,
): Promise<void> {
  assertActiveCabinetScope(perms, cabinetId);
  if (!projectId) return;

  const { data: project, error } = await admin.from("projects")
    .select("id, cabinet_id, field_id, compartment_id, operational_status")
    .eq("id", projectId).maybeSingle();
  if (error || !project || project.cabinet_id !== cabinetId || project.operational_status === "archived") {
    throw new ApiError(403, "Proker berada di luar scope aktif Anda", "PROJECT_FORBIDDEN");
  }
  if (
    perms.isSystemAdmin || perms.isTopManagement || perms.isSekum || perms.isBendum ||
    perms.managedProjectIds.includes(projectId) ||
    (project.field_id && perms.managedFieldIds.includes(project.field_id)) ||
    (project.compartment_id && perms.managedCompartmentIds.includes(project.compartment_id))
  ) return;
  throw new ApiError(403, "Anda tidak berwenang pada proker ini", "PROJECT_FORBIDDEN");
}
