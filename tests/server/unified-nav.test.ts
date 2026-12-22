import { describe, expect, it } from "vitest";
import {
  buildUnifiedTopNav,
  resolveActiveNavHref,
} from "@/lib/navigation/unified-nav";
import type { ResolvedPermissions } from "@/lib/auth/permission-resolver";

function makeResolvedPermissions(
  overrides: Partial<ResolvedPermissions> = {},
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
    roleScopeSubtitle: "Bidang 1: Organisasi & Kaderisasi",
    primaryWorkspaceHref: "/workspace/field-1",
    managedFieldId: "field-1",
    managedCompartmentId: null,
    managedCompartmentIds: [],
    managedProjectIds: [],
    activeAssignments: [],
    isSekum: false,
    isBendum: false,
    isKakom: false,
    isKabid: true,
    isTopManagement: false,
    isSystemAdmin: false,
    canManageLetters: false,
    canCreateLetter: true,
    canReviewLetter: false,
    canManageFinance: false,
    canCreateFundRequest: false,
    canApproveFundRequest: false,
    canDisburseFund: false,
    canManageEvents: false,
    canVerifyTicketPayment: false,
    canScanAttendance: false,
    canReviewMedpart: false,
    canPublishMedpart: false,
    canCreateContent: false,
    canPublishContent: false,
    canManageCadres: false,
    canVerifyCadres: false,
    canManageBusinesses: false,
    canManagePartnerships: false,
    canReadSponsors: true,
    canManageFeedback: false,
    canReviewLPJ: false,
    assignedSpecialServices: [],
    serviceOwnerLabels: {
      cadres: "Kompartemen PSDM",
      feedback: "Kompartemen ADKESKA",
      achievements: "Belum ditetapkan",
      medpart: "Belum ditetapkan",
      articles: "Belum ditetapkan",
      businesses: "Belum ditetapkan",
      companies: "Belum ditetapkan",
    },
    allowedAreas: ["personal", "organization", "workspace"],
    assignedWorkspaces: [],
    ...overrides,
  };
}

describe("buildUnifiedTopNav — Kabid inherited special services", () => {
  it("renders Layanan Bidang (2) with Database Kader and Kotak Suara when kabid inherits cadres & feedback", () => {
    const nav = buildUnifiedTopNav(
      makeResolvedPermissions({
        assignedSpecialServices: ["cadres", "feedback"],
        canManageCadres: true,
        canVerifyCadres: true,
        canManageFeedback: true,
      }),
    );

    const layananItem = nav.find((item) => item.id === "layanan-bidang-kabid");
    expect(layananItem).toBeDefined();
    expect(layananItem?.label).toBe("Layanan Bidang (2)");
    expect(layananItem?.children?.map((c) => c.label)).toEqual([
      "Database Kader",
      "Kotak Suara",
    ]);
    expect(layananItem?.children?.map((c) => c.href)).toEqual([
      "/organization/directory/cadres",
      "/organization/cms/feedback",
    ]);
  });

  it("renders single Layanan Bidang item when kabid inherits 1 service and omits it when empty", () => {
    const singleNav = buildUnifiedTopNav(
      makeResolvedPermissions({
        assignedSpecialServices: ["businesses"],
        canManageBusinesses: true,
      }),
    );
    const singleItem = singleNav.find((item) => item.id === "svc-kabid-businesses");
    expect(singleItem?.label).toBe("Layanan Bidang");
    expect(singleItem?.children?.[0]?.href).toBe("/organization/directory/businesses");

    const emptyNav = buildUnifiedTopNav(
      makeResolvedPermissions({ assignedSpecialServices: [] }),
    );
    expect(
      emptyNav.some((item) => item.label.startsWith("Layanan Bidang")),
    ).toBe(false);
  });
});

describe("resolveActiveNavHref — Single active menu accuracy", () => {
  it("highlights only Kas Pengurus when on /organization/finance/kas for Bendum (never double-active with Buku Kas Kabinet)", () => {
    const bendumNav = buildUnifiedTopNav(
      makeResolvedPermissions({
        orgRoleProfile: "bendum",
        isBendum: true,
        isKabid: false,
      }),
    );

    expect(
      resolveActiveNavHref(bendumNav, "/organization/finance/kas"),
    ).toBe("/organization/finance/kas");
    expect(
      resolveActiveNavHref(bendumNav, "/organization/finance"),
    ).toBe("/organization/finance");
    expect(
      resolveActiveNavHref(bendumNav, "/organization/finance/transactions"),
    ).toBe("/organization/finance");
    expect(
      resolveActiveNavHref(bendumNav, "/organization/finance/revenue"),
    ).toBe("/organization/finance/revenue");
  });
});

describe("buildUnifiedTopNav — Kakom & Staff independent Staff Kompartemen menu", () => {
  it("places Staff Kompartemen (/organization/staff) right after Pengelolaan Proker for Kakom and Staff", () => {
    const kakomNav = buildUnifiedTopNav(
      makeResolvedPermissions({
        orgRoleProfile: "kakom",
        isKabid: false,
        isKakom: true,
        managedFieldId: null,
        managedCompartmentId: "comp-1",
        managedCompartmentIds: ["comp-1"],
      }),
    );

    expect(kakomNav.map((i) => i.label).slice(0, 4)).toEqual([
      "Dashboard",
      "Pengelolaan Proker",
      "Staff Kompartemen",
      "Administrasi Unit",
    ]);
    expect(
      kakomNav.find((i) => i.id === "staff-kompartemen")?.href,
    ).toBe("/organization/staff");
    expect(
      resolveActiveNavHref(kakomNav, "/organization/staff"),
    ).toBe("/organization/staff");

    const staffNav = buildUnifiedTopNav(
      makeResolvedPermissions({
        orgRoleProfile: "staff",
        isKabid: false,
        isKakom: false,
        managedFieldId: null,
        managedCompartmentId: "comp-1",
        managedCompartmentIds: ["comp-1"],
      }),
    );

    expect(staffNav.map((i) => i.label).slice(0, 4)).toEqual([
      "Dashboard",
      "Kompartemen & Proker",
      "Staff Kompartemen",
      "Administrasi Unit",
    ]);
    expect(
      staffNav.find((i) => i.id === "staff-kompartemen")?.href,
    ).toBe("/organization/staff");
  });

  it("uses Kompartemen & Proker label for Kabid workspace monitor menu", () => {
    const kabidNav = buildUnifiedTopNav(
      makeResolvedPermissions({
        orgRoleProfile: "kabid",
        isKabid: true,
      }),
    );

    expect(
      kabidNav.find((i) => i.id === "pengelolaan-proker")?.label,
    ).toBe("Kompartemen & Proker");
  });
});
