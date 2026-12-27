import { describe, expect, it } from "vitest";
import {
  buildAdminCabinetTopNav,
  buildUnifiedTopNav,
  resolveActiveNavHref,
} from "@/lib/navigation/unified-nav";
import type { ResolvedPermissions } from "@/lib/auth/permission-resolver";

function makePermissions(
  overrides: Partial<ResolvedPermissions>,
): ResolvedPermissions {
  return {
    canAccessPersonal: true,
    canAccessKeanggotaan: true,
    canAccessOrganization: true,
    canAccessWorkspace: true,
    canAccessAdmin: false,
    orgRoleProfile: "kabid",
    isPureProjectManager: false,
    roleBadgeTitle: "Kepala Bidang",
    roleScopeSubtitle: "Bidang 1",
    primaryWorkspaceHref: null,
    managedFieldId: "field-1",
    managedCompartmentId: null,
    managedCompartmentIds: [],
    managedProjectIds: [],
    activeAssignments: [],
    isSekum: false,
    isBendum: false,
    isKakom: false,
    isKabid: false,
    isTopManagement: false,
    isSystemAdmin: false,
    assignedSpecialServices: [],
    serviceOwnerLabels: {},
    assignedWorkspaces: [],
    ...overrides,
  } as unknown as ResolvedPermissions;
}

describe("resolveActiveNavHref across all dashboard roles", () => {
  it("highlights Event, Administrasi Bidang, and Kompartemen & Proker for Kabid on subpages without query strings", () => {
    const kabidItems = buildUnifiedTopNav(
      makePermissions({
        orgRoleProfile: "kabid",
        isKabid: true,
        managedFieldId: "field-1",
      }),
    );

    expect(
      resolveActiveNavHref(kabidItems, "/organization/events", "?scope=unit"),
    ).toBe("/organization/events?scope=unit");

    expect(
      resolveActiveNavHref(
        kabidItems,
        "/organization/events/evt-123/scanner",
        "",
      ),
    ).toBe("/organization/events?scope=unit");

    expect(
      resolveActiveNavHref(kabidItems, "/organization/correspondence", ""),
    ).toBe("/organization/correspondence?scope=unit");

    expect(
      resolveActiveNavHref(kabidItems, "/workspace/comp-99", ""),
    ).toBe("/workspace/field-1");
  });

  it("highlights Staff, Administrasi Unit, and Event for Kakom", () => {
    const kakomItems = buildUnifiedTopNav(
      makePermissions({
        orgRoleProfile: "kakom",
        isKakom: true,
        managedFieldId: "field-1",
        managedCompartmentId: "comp-1",
      }),
    );

    expect(
      resolveActiveNavHref(kakomItems, "/organization/staff", ""),
    ).toBe("/organization/staff");
    expect(
      resolveActiveNavHref(kakomItems, "/organization/events/evt-9", ""),
    ).toBe("/organization/events?scope=unit");
    expect(
      resolveActiveNavHref(kakomItems, "/workspace/projects/proj-5", ""),
    ).toBe("/workspace/comp-1");
  });

  it("keeps Admin Master Jabatan (?tab=positions) distinct from Struktur & Jabatan", () => {
    const adminItems = buildAdminCabinetTopNav("cab-1");

    expect(
      resolveActiveNavHref(
        adminItems,
        "/admin/cabinets/cab-1/structure",
        "",
        { adminCabinetId: "cab-1" },
      ),
    ).toBe("/admin/cabinets/cab-1/structure");

    expect(
      resolveActiveNavHref(
        adminItems,
        "/admin/cabinets/cab-1/structure",
        "?tab=positions",
        { adminCabinetId: "cab-1" },
      ),
    ).toBe("/admin/cabinets/cab-1/structure?tab=positions");
  });
});
