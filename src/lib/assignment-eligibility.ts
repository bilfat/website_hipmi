import type { BaseRole, CabinetAssignment } from "@/types/domain";
import type { PublicCabinetAssignment } from "@/types/bootstrap";

export const TOP_MANAGEMENT_AND_KABID_ROLES = new Set<BaseRole>([
  "ketum",
  "waketum",
  "sekjen",
  "sekum",
  "bendum",
  "kabid",
]);

const ROLE_SHORT_LABELS: Partial<Record<BaseRole, string>> = {
  ketum: "Ketua Umum",
  waketum: "Wakil Ketua Umum",
  sekjen: "Sekretaris Jenderal",
  sekum: "Sekretaris Umum",
  bendum: "Bendahara Umum",
  kabid: "Kepala Bidang",
  kakom: "Ketua Kompartemen",
  staff: "Staff Kompartemen",
};

type AssignmentLike = CabinetAssignment | PublicCabinetAssignment;

function hasUserId(
  item: AssignmentLike,
): item is CabinetAssignment {
  return "user_id" in item && typeof item.user_id === "string" && item.user_id.length > 0;
}

/**
 * For "Tunjuk Staff Kompartemen":
 * Any user already holding an active structural cabinet assignment (Top Management,
 * Kabid, Kakom, or Staff in any compartment) cannot be appointed as Staff.
 * Verified cadres & pure Pengelola Proker remain eligible.
 */
export function buildStaffAppointmentBlockedMap(
  assignments: ReadonlyArray<AssignmentLike> | undefined,
  cabinetId: string,
  targetCompartmentId: string,
): Record<string, string> {
  const map: Record<string, string> = {};
  if (!assignments) return map;

  for (const a of assignments) {
    if (a.status !== "active" || a.cabinet_id !== cabinetId || !hasUserId(a)) {
      continue;
    }
    if (a.base_role === "staff" && a.compartment_id === targetCompartmentId) {
      continue;
    }
    if (!map[a.user_id]) {
      const label =
        a.position_title?.trim() || ROLE_SHORT_LABELS[a.base_role] || a.base_role;
      map[a.user_id] =
        a.base_role === "staff"
          ? `Sudah Staff (${label})`
          : `Sudah Menjabat: ${label}`;
    }
  }

  return map;
}

/**
 * For "Tunjuk Pengelola Proker":
 * Staff, Kakom, other Pengelola Proker, and verified cadres ARE allowed,
 * EXCEPT Top Management (Ketum, Waketum, Sekjen, Sekum, Bendum) and Kabid.
 */
export function buildProjectManagerBlockedMap(
  assignments: ReadonlyArray<AssignmentLike> | undefined,
  cabinetId?: string | null,
): Record<string, string> {
  const map: Record<string, string> = {};
  if (!assignments) return map;

  for (const a of assignments) {
    if (a.status !== "active" || !hasUserId(a)) continue;
    if (cabinetId && a.cabinet_id !== cabinetId) continue;
    if (!TOP_MANAGEMENT_AND_KABID_ROLES.has(a.base_role)) continue;
    if (!map[a.user_id]) {
      const label =
        a.position_title?.trim() || ROLE_SHORT_LABELS[a.base_role] || a.base_role;
      map[a.user_id] = `${label} • Tidak dapat ditunjuk`;
    }
  }

  return map;
}

