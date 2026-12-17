import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  canManageEvent,
  canScanEvent,
  canViewEventOps,
  type EventScope,
} from "@/lib/server/event-access";
import {
  issueReservationAccess,
  verifyReservationAccess,
} from "@/lib/server/guest-reservation-access";
import { computeServerPermissions, type PermissionContextInput } from "@/lib/server/permissions";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";

function permissions(overrides: Partial<PermissionContextInput> = {}) {
  return computeServerPermissions({
    userId: "actor", email: "actor@example.test", accountStatus: "active",
    cadreStatus: "verified", isSystemAdmin: false, activeCabinetId: "cab-current",
    assignments: [], projectManagers: [], serviceAssignments: [],
    ...overrides,
  });
}

const event: EventScope = {
  id: "event-1", cabinet_id: "cab-current", project_id: "project-1",
  lead_organizer_user_id: "another-user", project_compartment_id: "comp-1",
};

describe("Poin 1: identitas, kabinet, dan kepemilikan", () => {
  const originalEnv = { ...process.env };
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-signing-key";
  });
  afterEach(() => { process.env = { ...originalEnv }; });

  it("does not adopt an assignment belonging to another user", () => {
    const perms = permissions({ assignments: [{ user_id: "other", cabinet_id: "cab-current", base_role: "ketum" }] });
    expect(perms.isTopManagement).toBe(false);
    expect(perms.canAccessOrganization).toBe(false);
  });

  it("revokes event management when the current role is removed and rejects another cabinet", () => {
    const manager = permissions({ projectManagers: [{ project_id: "project-1", cabinet_id: "cab-current", status: "active" }] });
    expect(canManageEvent(manager, event)).toBe(true);
    expect(canManageEvent(manager, { ...event, cabinet_id: "cab-old" })).toBe(false);
    const revoked = permissions({ projectManagers: [{ project_id: "project-1", cabinet_id: "cab-current", status: "revoked" }] });
    expect(canManageEvent(revoked, { ...event, lead_organizer_user_id: "actor" })).toBe(false);
  });

  it("lets assigned staff scan compartment project events and fully manage compartment-level events", () => {
    const staff = permissions({ assignments: [{ cabinet_id: "cab-current", base_role: "staff", compartment_id: "comp-1" }] });
    expect(canManageEvent(staff, event)).toBe(false);
    expect(canScanEvent(staff, event)).toBe(true);
    expect(canScanEvent(staff, { ...event, project_compartment_id: "comp-2" })).toBe(false);
    expect(canScanEvent(staff, { ...event, cabinet_id: "cab-old" })).toBe(false);

    const compEvent: EventScope = {
      id: "event-comp-1",
      cabinet_id: "cab-current",
      project_id: null,
      compartment_id: "comp-1",
      lead_organizer_user_id: "kakom-user",
      project_compartment_id: null,
    };
    expect(canManageEvent(staff, compEvent)).toBe(true);
    expect(canManageEvent(staff, { ...compEvent, compartment_id: "comp-2" })).toBe(false);
  });

  it("lets kabid create and manage own field-level events while keeping subordinate compartment and proker events view-only", () => {
    const kabid = permissions({
      assignments: [
        { cabinet_id: "cab-current", base_role: "kabid", field_id: "field-1" },
      ],
    });
    const ownFieldEvent: EventScope = {
      id: "event-own-field-1",
      cabinet_id: "cab-current",
      project_id: null,
      field_id: "field-1",
      compartment_id: null,
      lead_organizer_user_id: "other-kabid-or-co",
      project_compartment_id: null,
    };
    const subordinateCompEvent: EventScope = {
      id: "event-field-1",
      cabinet_id: "cab-current",
      project_id: null,
      field_id: "field-1",
      compartment_id: "comp-1",
      lead_organizer_user_id: "kakom-user",
      project_compartment_id: null,
    };
    const subordinateProkerEvent: EventScope = {
      id: "event-proker-1",
      cabinet_id: "cab-current",
      project_id: "project-9",
      field_id: "field-1",
      compartment_id: "comp-1",
      lead_organizer_user_id: "pm-user",
      project_compartment_id: "comp-1",
      project_field_id: "field-1",
    };
    const otherFieldEvent: EventScope = {
      id: "event-field-2",
      cabinet_id: "cab-current",
      project_id: null,
      field_id: "field-2",
      compartment_id: "comp-9",
      lead_organizer_user_id: "other-user",
      project_compartment_id: null,
    };

    expect(kabid.canManageEvents).toBe(true);
    expect(kabid.canVerifyTicketPayment).toBe(true);
    expect(kabid.canScanAttendance).toBe(true);

    expect(canManageEvent(kabid, ownFieldEvent)).toBe(true);
    expect(canScanEvent(kabid, ownFieldEvent)).toBe(true);

    expect(canManageEvent(kabid, subordinateCompEvent)).toBe(false);
    expect(canScanEvent(kabid, subordinateCompEvent)).toBe(false);
    expect(canViewEventOps(kabid, subordinateCompEvent)).toBe(true);

    expect(canManageEvent(kabid, subordinateProkerEvent)).toBe(false);
    expect(canViewEventOps(kabid, subordinateProkerEvent)).toBe(true);

    expect(canViewEventOps(kabid, otherFieldEvent)).toBe(false);
  });

  it("enforces the active cabinet before service-role mutations", () => {
    const staff = permissions({ assignments: [{ cabinet_id: "cab-current", base_role: "staff", compartment_id: "comp-1" }] });
    expect(() => assertActiveCabinetScope(staff, "cab-current")).not.toThrow();
    expect(() => assertActiveCabinetScope(staff, "cab-old")).toThrowError(/kabinet aktif/);
  });

  it("binds the guest access token to one reservation and expiry", () => {
    const now = 1_800_000_000;
    const token = issueReservationAccess("reservation-a", now);
    expect(verifyReservationAccess("reservation-a", token, now + 1)).toBe(true);
    expect(verifyReservationAccess("reservation-b", token, now + 1)).toBe(false);
    expect(verifyReservationAccess("reservation-a", token, now + 7 * 24 * 60 * 60)).toBe(false);
    const separator = token.indexOf(".") + 1;
    const changed = `${token.slice(0, separator)}${token[separator] === "A" ? "B" : "A"}${token.slice(separator + 1)}`;
    expect(verifyReservationAccess("reservation-a", changed, now + 1)).toBe(false);
  });
});
