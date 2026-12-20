import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { BaseRole, SpecialServiceKey } from "@/types/domain";

type QueryResult = { data: unknown; error: { message: string } | null };

interface QueryCall {
  table: string;
  filters: Array<{ op: string; col: string; val: unknown }>;
  single: boolean;
}

const {
  mockGetUser,
  mockFrom,
  mockRpc,
  mockCookies,
  queryCalls,
  setTableResponder,
  resetTableResponders,
} = vi.hoisted(() => {
  const queryCalls: QueryCall[] = [];
  let tableResponders: Record<string, (call: QueryCall) => QueryResult> = {};

  const setTableResponder = (
    table: string,
    fn: (call: QueryCall) => QueryResult,
  ) => {
    tableResponders[table] = fn;
  };

  const resetTableResponders = () => {
    tableResponders = {};
    queryCalls.length = 0;
  };

  const mockGetUser = vi.fn<
    () => Promise<{
      data: { user: { id: string; email?: string } | null };
      error: { message: string } | null;
    }>
  >();

  const mockRpc = vi.fn();

  const mockFrom = vi.fn((table: string) => {
    const call: QueryCall = { table, filters: [], single: false };

    const execute = (): Promise<QueryResult> => {
      queryCalls.push({
        table: call.table,
        filters: [...call.filters],
        single: call.single,
      });
      const responder = tableResponders[table];
      const result: QueryResult = responder
        ? responder(call)
        : { data: call.single ? null : [], error: null };
      return Promise.resolve(result);
    };

    const builder = {
      select: vi.fn((_cols?: string) => builder),
      eq: vi.fn((col: string, val: unknown) => {
        call.filters.push({ op: "eq", col, val });
        return builder;
      }),
      neq: vi.fn((col: string, val: unknown) => {
        call.filters.push({ op: "neq", col, val });
        return builder;
      }),
      maybeSingle: vi.fn(() => {
        call.single = true;
        return execute();
      }),
      then: (
        onfulfilled?: ((value: QueryResult) => unknown) | null,
        onrejected?: ((reason: unknown) => unknown) | null,
      ) => execute().then(onfulfilled, onrejected),
    };

    return builder;
  });

  const mockCookies = vi.fn(async () => ({
    getAll: () => [],
    set: vi.fn(),
  }));

  return {
    mockGetUser,
    mockFrom,
    mockRpc,
    mockCookies,
    queryCalls,
    setTableResponder,
    resetTableResponders,
  };
});

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
  createBrowserClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

vi.mock("next/headers", () => ({
  cookies: mockCookies,
}));

import { ConfigError } from "@/lib/server/env";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import {
  assertActiveAccount,
  assertCanApproveFund,
  assertCanAssignStructuralRole,
  assertCanReviewLetter,
  assertCanReviewLpj,
  assertNotSelfApproval,
  computeServerPermissions,
  PermissionContextInput,
  resolveServerPermissions,
} from "@/lib/server/permissions";

const ALL_SERVICE_ASSIGNMENTS: PermissionContextInput["serviceAssignments"] = [
  { cabinet_id: "cab-1", service_key: "cadres", compartment_id: "comp-psdm" },
  { cabinet_id: "cab-1", service_key: "feedback", compartment_id: "comp-psdm" },
  { cabinet_id: "cab-1", service_key: "achievements", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "medpart", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "articles", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "businesses", compartment_id: "comp-bisnis" },
  { cabinet_id: "cab-1", service_key: "companies", compartment_id: "comp-mitra" },
];

function makeContext(
  overrides: Partial<PermissionContextInput> = {},
): PermissionContextInput {
  return {
    userId: "user-1",
    email: "user1@hipmi.test",
    accountStatus: "active",
    cadreStatus: "verified",
    isSystemAdmin: false,
    activeCabinetId: "cab-1",
    assignments: [],
    projectManagers: [],
    serviceAssignments: ALL_SERVICE_ASSIGNMENTS,
    lpjReviewerScope: "both",
    ...overrides,
  };
}

describe("computeServerPermissions — Account Status Gate", () => {
  it.each(["suspended", "inactive", "verification_pending"] as const)(
    "denies ALL access and operational flags when accountStatus is %s",
    (status) => {
      const perms = computeServerPermissions(
        makeContext({
          accountStatus: status,
          isSystemAdmin: true,
          assignments: [
            {
              cabinet_id: "cab-1",
              base_role: "ketum",
            },
            {
              cabinet_id: "cab-1",
              base_role: "sekum",
            },
            {
              cabinet_id: "cab-1",
              base_role: "kakom",
              compartment_id: "comp-medkom",
            },
          ],
          projectManagers: [
            {
              project_id: "proj-1",
              cabinet_id: "cab-1",
              operational_status: "ongoing",
              status: "active",
            },
          ],
        }),
      );

      expect(perms.isSystemAdmin).toBe(false);
      expect(perms.activeAssignments).toEqual([]);
      expect(perms.canAccessPersonal).toBe(false);
      expect(perms.canAccessKeanggotaan).toBe(false);
      expect(perms.canAccessOrganization).toBe(false);
      expect(perms.canAccessWorkspace).toBe(false);
      expect(perms.canAccessAdmin).toBe(false);
      expect(perms.canManageCabinets).toBe(false);
      expect(perms.canAssignLeadership).toBe(false);
      expect(perms.canManageMasterPositions).toBe(false);
      expect(perms.canViewAuditLogs).toBe(false);
      expect(perms.canManageUsers).toBe(false);
      expect(perms.canManageLetters).toBe(false);
      expect(perms.canCreateLetter).toBe(false);
      expect(perms.canReviewLetter).toBe(false);
      expect(perms.canManageFinance).toBe(false);
      expect(perms.canCreateFundRequest).toBe(false);
      expect(perms.canApproveFundRequest).toBe(false);
      expect(perms.canDisburseFund).toBe(false);
      expect(perms.canManageEvents).toBe(false);
      expect(perms.canVerifyTicketPayment).toBe(false);
      expect(perms.canScanAttendance).toBe(false);
      expect(perms.canReviewMedpart).toBe(false);
      expect(perms.canPublishMedpart).toBe(false);
      expect(perms.canCreateContent).toBe(false);
      expect(perms.canPublishContent).toBe(false);
      expect(perms.canManageCadres).toBe(false);
      expect(perms.canVerifyCadres).toBe(false);
      expect(perms.canManageBusinesses).toBe(false);
      expect(perms.canManagePartnerships).toBe(false);
      expect(perms.canReadSponsors).toBe(false);
      expect(perms.canManageFeedback).toBe(false);
      expect(perms.canReviewLPJ).toBe(false);
      expect(perms.assignedSpecialServices).toEqual([]);

      let caught: unknown;
      try {
        assertActiveAccount(perms);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(403);
      expect((caught as ApiError).code).toBe("ACCOUNT_INACTIVE");
    },
  );
});

describe("computeServerPermissions — Pure All-in-One 7 Special Services", () => {
  it("grants canReviewMedpart & canPublishMedpart to Staff in compartment owning medpart and denies Staff in another compartment", () => {
    const medkomStaff = computeServerPermissions(
      makeContext({
        userId: "staff-medkom",
        assignments: [
          {
            cabinet_id: "cab-1",
            base_role: "staff",
            compartment_id: "comp-medkom",
          },
        ],
      }),
    );

    expect(medkomStaff.assignedSpecialServices).toEqual([
      "achievements",
      "medpart",
      "articles",
    ]);
    expect(medkomStaff.canReviewMedpart).toBe(true);
    expect(medkomStaff.canPublishMedpart).toBe(true);
    expect(medkomStaff.canCreateContent).toBe(true);
    expect(medkomStaff.canPublishContent).toBe(true);
    expect(medkomStaff.canManageBusinesses).toBe(false);
    expect(medkomStaff.canManageFeedback).toBe(false);

    const bisnisStaff = computeServerPermissions(
      makeContext({
        userId: "staff-bisnis",
        assignments: [
          {
            cabinet_id: "cab-1",
            base_role: "staff",
            compartment_id: "comp-bisnis",
          },
        ],
      }),
    );

    expect(bisnisStaff.assignedSpecialServices).toEqual(["businesses"]);
    expect(bisnisStaff.canReviewMedpart).toBe(false);
    expect(bisnisStaff.canPublishMedpart).toBe(false);
    expect(bisnisStaff.canManageBusinesses).toBe(true);
  });

  it("maps each of the 7 Special Services strictly via active kakom/staff compartment ownership in active cabinet", () => {
    const serviceFlagCheck: Array<{
      key: SpecialServiceKey;
      comp: string;
      assertFn: (p: ReturnType<typeof computeServerPermissions>) => boolean;
    }> = [
      { key: "cadres", comp: "comp-psdm", assertFn: (p) => p.canManageCadres && p.canVerifyCadres },
      { key: "feedback", comp: "comp-psdm", assertFn: (p) => p.canManageFeedback },
      { key: "achievements", comp: "comp-medkom", assertFn: (p) => p.canCreateContent && p.canPublishContent },
      { key: "medpart", comp: "comp-medkom", assertFn: (p) => p.canReviewMedpart && p.canPublishMedpart },
      { key: "articles", comp: "comp-medkom", assertFn: (p) => p.canCreateContent && p.canPublishContent },
      { key: "businesses", comp: "comp-bisnis", assertFn: (p) => p.canManageBusinesses },
      { key: "companies", comp: "comp-mitra", assertFn: (p) => p.canManagePartnerships },
    ];

    for (const item of serviceFlagCheck) {
      const kakomPerms = computeServerPermissions(
        makeContext({
          assignments: [
            {
              cabinet_id: "cab-1",
              base_role: "kakom",
              compartment_id: item.comp,
            },
          ],
        }),
      );
      expect(kakomPerms.assignedSpecialServices).toContain(item.key);
      expect(item.assertFn(kakomPerms)).toBe(true);
    }

    // Ended assignment or archived cabinet assignment grants zero special services
    const stalePerms = computeServerPermissions(
      makeContext({
        assignments: [
          {
            cabinet_id: "cab-1",
            base_role: "kakom",
            compartment_id: "comp-medkom",
            status: "ended",
          },
          {
            cabinet_id: "cab-archived",
            base_role: "staff",
            compartment_id: "comp-medkom",
            status: "active",
          },
        ],
      }),
    );
    expect(stalePerms.assignedSpecialServices).toEqual([]);
    expect(stalePerms.canReviewMedpart).toBe(false);
    expect(stalePerms.canPublishMedpart).toBe(false);

    // Non-kakom/non-staff role (e.g. kabid) never receives special services directly
    const kabidWithStrayComp = computeServerPermissions(
      makeContext({
        assignments: [
          {
            cabinet_id: "cab-1",
            base_role: "kabid",
            field_id: "field-1",
            compartment_id: "comp-medkom",
          },
        ],
      }),
    );
    expect(kabidWithStrayComp.assignedSpecialServices).toEqual([]);
    expect(kabidWithStrayComp.canReviewMedpart).toBe(false);
  });

  it("grants kabid special services assigned to compartments under their managed fields", () => {
    const kabidWithFieldServices = computeServerPermissions(
      makeContext({
        assignments: [
          {
            cabinet_id: "cab-1",
            base_role: "kabid",
            field_id: "field-1",
            compartment_id: null,
          },
        ],
        compartments: [
          { id: "comp-psdm", cabinet_id: "cab-1", field_id: "field-1" },
          { id: "comp-bisnis", cabinet_id: "cab-1", field_id: "field-2" },
        ],
        serviceAssignments: [
          { cabinet_id: "cab-1", service_key: "cadres", compartment_id: "comp-psdm" },
          { cabinet_id: "cab-1", service_key: "feedback", compartment_id: "comp-psdm" },
          {
            cabinet_id: "cab-1",
            service_key: "medpart",
            compartment_id: "comp-medkom",
            field_id: "field-1",
          },
          { cabinet_id: "cab-1", service_key: "businesses", compartment_id: "comp-bisnis" },
        ],
      }),
    );

    expect(kabidWithFieldServices.assignedSpecialServices).toEqual(
      expect.arrayContaining(["cadres", "feedback", "medpart"]),
    );
    expect(kabidWithFieldServices.assignedSpecialServices).not.toContain("businesses");
    expect(kabidWithFieldServices.canManageCadres).toBe(true);
    expect(kabidWithFieldServices.canVerifyCadres).toBe(true);
    expect(kabidWithFieldServices.canReadFeedback).toBe(true);
    expect(kabidWithFieldServices.canReviewMedpart).toBe(true);
    expect(kabidWithFieldServices.canManageBusinesses).toBe(false);
  });
});

describe("computeServerPermissions — System Admin Segregation of Duties & 7 Special Services", () => {
  it("grants admin capabilities + full 7 special services to pure isSystemAdmin while blocking operational/financial approvals", () => {
    const adminPerms = computeServerPermissions(
      makeContext({
        userId: "admin-1",
        isSystemAdmin: true,
        assignments: [],
        projectManagers: [],
      }),
    );

    expect(adminPerms.isSystemAdmin).toBe(true);
    expect(adminPerms.canAccessPersonal).toBe(true);
    expect(adminPerms.canAccessAdmin).toBe(true);
    expect(adminPerms.canManageCabinets).toBe(true);
    expect(adminPerms.canAssignLeadership).toBe(true);
    expect(adminPerms.canManageMasterPositions).toBe(true);
    expect(adminPerms.canViewAuditLogs).toBe(false);
    expect(adminPerms.canManageUsers).toBe(true);

    // Full CRUD across all 7 special services (Opsi B)
    expect(adminPerms.canManageCadres).toBe(true);
    expect(adminPerms.canVerifyCadres).toBe(true);
    expect(adminPerms.canManageArticles).toBe(true);
    expect(adminPerms.canManageAchievements).toBe(true);
    expect(adminPerms.canCreateContent).toBe(true);
    expect(adminPerms.canPublishContent).toBe(true);
    expect(adminPerms.canReviewMedpart).toBe(true);
    expect(adminPerms.canPublishMedpart).toBe(true);
    expect(adminPerms.canManageBusinesses).toBe(true);
    expect(adminPerms.canManagePartnerships).toBe(true);
    expect(adminPerms.canReadSponsors).toBe(true);
    expect(adminPerms.canReadPrivatePartnerPic).toBe(true);
    expect(adminPerms.canManageFeedback).toBe(true);
    expect(adminPerms.canReadFeedback).toBe(true);

    // Must STILL NEVER grant operational/financial approvals or non-admin proker access
    expect(adminPerms.canAccessOrganization).toBe(false);
    expect(adminPerms.canAccessWorkspace).toBe(false);
    expect(adminPerms.canReviewLetter).toBe(false);
    expect(adminPerms.canManageLetters).toBe(false);
    expect(adminPerms.canApproveFundRequest).toBe(false);
    expect(adminPerms.canDisburseFund).toBe(false);
    expect(adminPerms.canManageFinance).toBe(false);
    expect(adminPerms.canReviewLPJ).toBe(false);
    expect(adminPerms.canVerifyTicketPayment).toBe(false);
    expect(adminPerms.canManageEvents).toBe(false);

    expect(() => assertCanReviewLetter(adminPerms, "other-user")).toThrow(ApiError);
    expect(() => assertCanApproveFund(adminPerms, "other-user")).toThrow(ApiError);
    expect(() => assertCanReviewLpj(adminPerms, "other-user")).toThrow(ApiError);
  });
});

describe("SoD Guards — Self-Approval, Bendum Restrictions & LPJ Reviewer Scope", () => {
  it("assertNotSelfApproval throws ApiError(403, SELF_APPROVAL_FORBIDDEN) when actorId === submitterId", () => {
    let caught: unknown;
    try {
      assertNotSelfApproval("user-1", "user-1", "fund request");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(403);
    expect((caught as ApiError).code).toBe("SELF_APPROVAL_FORBIDDEN");
    expect(() => assertNotSelfApproval("user-1", "user-2", "fund request")).not.toThrow();
  });

  it("assertCanReviewLetter allows Sekum for other submitter and denies self-approval (403)", () => {
    const sekum = computeServerPermissions(
      makeContext({
        userId: "sekum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "sekum" }],
      }),
    );

    expect(() => assertCanReviewLetter(sekum, "staff-1")).not.toThrow();
    expect(() => assertCanReviewLetter(sekum, "sekum-1")).toThrowError(ApiError);

    try {
      assertCanReviewLetter(sekum, "sekum-1");
    } catch (err) {
      expect((err as ApiError).status).toBe(403);
      expect((err as ApiError).code).toBe("SELF_APPROVAL_FORBIDDEN");
    }
  });

  it("assertCanApproveFund allows Bendum for other submitter and denies self-approval (403)", () => {
    const bendum = computeServerPermissions(
      makeContext({
        userId: "bendum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "bendum" }],
      }),
    );

    expect(bendum.canVerifyTicketPayment).toBe(false);
    expect(bendum.canReviewLPJ).toBe(false);
    expect(() => assertCanApproveFund(bendum, "kakom-1")).not.toThrow();

    let caught: unknown;
    try {
      assertCanApproveFund(bendum, "bendum-1");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(403);
    expect((caught as ApiError).code).toBe("SELF_APPROVAL_FORBIDDEN");
  });

  it("denies Bendum on LPJ approval even if also holding ketum/sekum, and enforces lpj_reviewer_scope", () => {
    const pureBendum = computeServerPermissions(
      makeContext({
        userId: "bendum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "bendum" }],
        lpjReviewerScope: "both",
      }),
    );
    expect(pureBendum.canReviewLPJ).toBe(false);
    expect(() => assertCanReviewLpj(pureBendum, "pm-1")).toThrow(ApiError);

    const bendumPlusKetum = computeServerPermissions(
      makeContext({
        userId: "bendum-ketum",
        assignments: [
          { cabinet_id: "cab-1", base_role: "bendum" },
          { cabinet_id: "cab-1", base_role: "ketum" },
        ],
        lpjReviewerScope: "both",
      }),
    );
    expect(bendumPlusKetum.canReviewLPJ).toBe(false);
    expect(() => assertCanReviewLpj(bendumPlusKetum, "pm-1")).toThrow(ApiError);

    // Scope = top_management
    const ketumTopOnly = computeServerPermissions(
      makeContext({
        userId: "ketum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "ketum" }],
        lpjReviewerScope: "top_management",
      }),
    );
    const sekumTopOnly = computeServerPermissions(
      makeContext({
        userId: "sekum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "sekum" }],
        lpjReviewerScope: "top_management",
      }),
    );
    expect(ketumTopOnly.canReviewLPJ).toBe(true);
    expect(sekumTopOnly.canReviewLPJ).toBe(false);
    expect(() => assertCanReviewLpj(ketumTopOnly, "pm-1")).not.toThrow();
    expect(() => assertCanReviewLpj(ketumTopOnly, "ketum-1")).toThrow(ApiError);
    expect(() => assertCanReviewLpj(sekumTopOnly, "pm-1")).toThrow(ApiError);

    // Scope = sekum
    const ketumSekumOnly = computeServerPermissions(
      makeContext({
        userId: "ketum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "ketum" }],
        lpjReviewerScope: "sekum",
      }),
    );
    const sekumSekumOnly = computeServerPermissions(
      makeContext({
        userId: "sekum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "sekum" }],
        lpjReviewerScope: "sekum",
      }),
    );
    expect(ketumSekumOnly.canReviewLPJ).toBe(false);
    expect(sekumSekumOnly.canReviewLPJ).toBe(true);
    expect(() => assertCanReviewLpj(ketumSekumOnly, "pm-1")).toThrow(ApiError);
    expect(() => assertCanReviewLpj(sekumSekumOnly, "pm-1")).not.toThrow();

    // Scope = both
    const ketumBoth = computeServerPermissions(
      makeContext({
        userId: "ketum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "ketum" }],
        lpjReviewerScope: "both",
      }),
    );
    const sekumBoth = computeServerPermissions(
      makeContext({
        userId: "sekum-1",
        assignments: [{ cabinet_id: "cab-1", base_role: "sekum" }],
        lpjReviewerScope: "both",
      }),
    );
    expect(ketumBoth.canReviewLPJ).toBe(true);
    expect(sekumBoth.canReviewLPJ).toBe(true);
    expect(() => assertCanReviewLpj(ketumBoth, "pm-1")).not.toThrow();
    expect(() => assertCanReviewLpj(sekumBoth, "pm-1")).not.toThrow();
  });
});

describe("assertCanAssignStructuralRole — Tiered Appointment & Bendum/Sekum Mutual Exclusion", () => {
  const adminPerms = computeServerPermissions(
    makeContext({
      userId: "admin-1",
      isSystemAdmin: true,
    }),
  );

  const kakomPerms = computeServerPermissions(
    makeContext({
      userId: "kakom-1",
      assignments: [
        {
          cabinet_id: "cab-1",
          base_role: "kakom",
          compartment_id: "comp-1",
        },
      ],
    }),
  );

  const leadershipRoles: BaseRole[] = [
    "ketum",
    "waketum",
    "sekjen",
    "sekum",
    "bendum",
    "kabid",
    "kakom",
  ];

  it.each(leadershipRoles)(
    "allows active System Admin to assign leadership role %s",
    (role) => {
      expect(() =>
        assertCanAssignStructuralRole(adminPerms, role, null, []),
      ).not.toThrow();
    },
  );

  it("denies System Admin from assigning staff (403) and denies non-Admin from assigning leadership roles (403)", () => {
    expect(() =>
      assertCanAssignStructuralRole(adminPerms, "staff", "comp-1", []),
    ).toThrow(ApiError);

    try {
      assertCanAssignStructuralRole(adminPerms, "staff", "comp-1", []);
    } catch (err) {
      expect((err as ApiError).status).toBe(403);
    }

    for (const role of leadershipRoles) {
      expect(() =>
        assertCanAssignStructuralRole(kakomPerms, role, "comp-1", []),
      ).toThrow(ApiError);
    }
  });

  it("allows Kakom to assign staff ONLY in their own compartment and rejects missing or other compartments (403)", () => {
    expect(() =>
      assertCanAssignStructuralRole(kakomPerms, "staff", "comp-1", []),
    ).not.toThrow();

    for (const badCompartment of ["comp-2", null, undefined, ""]) {
      let caught: unknown;
      try {
        assertCanAssignStructuralRole(kakomPerms, "staff", badCompartment, []);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(403);
    }

    // Kakom in comp-1 who is only Staff in comp-2 cannot assign Staff to comp-2
    const multiCompKakom = computeServerPermissions(
      makeContext({
        userId: "kakom-multi",
        assignments: [
          {
            cabinet_id: "cab-1",
            base_role: "kakom",
            compartment_id: "comp-1",
          },
          {
            cabinet_id: "cab-1",
            base_role: "staff",
            compartment_id: "comp-2",
          },
        ],
      }),
    );
    expect(() =>
      assertCanAssignStructuralRole(multiCompKakom, "staff", "comp-2", []),
    ).toThrow(ApiError);
  });

  it("throws ApiError(409, ROLE_CONFLICT) on Bendum / Sekum mutual exclusion in both directions", () => {
    let err1: unknown;
    try {
      assertCanAssignStructuralRole(adminPerms, "sekum", null, ["bendum"]);
    } catch (err) {
      err1 = err;
    }
    expect(err1).toBeInstanceOf(ApiError);
    expect((err1 as ApiError).status).toBe(409);
    expect((err1 as ApiError).code).toBe("ROLE_CONFLICT");

    let err2: unknown;
    try {
      assertCanAssignStructuralRole(adminPerms, "bendum", null, ["sekum"]);
    } catch (err) {
      err2 = err;
    }
    expect(err2).toBeInstanceOf(ApiError);
    expect((err2 as ApiError).status).toBe(409);
    expect((err2 as ApiError).code).toBe("ROLE_CONFLICT");
  });

  it("rejects suspended actors (403 ACCOUNT_INACTIVE) and non-structural roles (400)", () => {
    const suspendedAdmin = computeServerPermissions(
      makeContext({
        userId: "admin-susp",
        accountStatus: "suspended",
        isSystemAdmin: true,
      }),
    );
    expect(() =>
      assertCanAssignStructuralRole(suspendedAdmin, "ketum", null, []),
    ).toThrow(ApiError);

    let badRoleErr: unknown;
    try {
      assertCanAssignStructuralRole(adminPerms, "mahasiswa", null, []);
    } catch (err) {
      badRoleErr = err;
    }
    expect(badRoleErr).toBeInstanceOf(ApiError);
    expect((badRoleErr as ApiError).status).toBe(400);
  });
});

describe("resolveServerPermissions — Parallel Supabase Loader", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    };
    vi.clearAllMocks();
    resetTableResponders();
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Function not found" },
    });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("loads all context tables in parallel and resolves active cabinet, services, non-archived projects, and policy", async () => {
    setTableResponder("cabinets", () => ({
      data: { id: "cab-active", status: "active" },
      error: null,
    }));
    setTableResponder("profiles", () => ({
      data: {
        id: "user-42",
        email: "kader42@hipmi.test",
        account_status: "active",
        cadre_status: "verified",
        is_system_admin: false,
      },
      error: null,
    }));
    setTableResponder("cabinet_assignments", () => ({
      data: [
        {
          id: "asg-1",
          user_id: "user-42",
          cabinet_id: "cab-active",
          master_position_id: "pos-1",
          base_role: "staff",
          position_title: "Staff Medkom",
          field_id: null,
          compartment_id: "comp-medkom",
          status: "active",
        },
        {
          id: "asg-old",
          user_id: "user-42",
          cabinet_id: "cab-old",
          master_position_id: "pos-old",
          base_role: "sekum",
          position_title: "Sekum Lama",
          field_id: null,
          compartment_id: null,
          status: "active",
        },
      ],
      error: null,
    }));
    setTableResponder("project_managers", () => ({
      data: [
        {
          project_id: "proj-live",
          status: "active",
          projects: {
            id: "proj-live",
            cabinet_id: "cab-active",
            compartment_id: "comp-bisnis",
            operational_status: "ongoing",
          },
        },
        {
          project_id: "proj-archived",
          status: "active",
          projects: {
            id: "proj-archived",
            cabinet_id: "cab-active",
            compartment_id: "comp-bisnis",
            operational_status: "archived",
          },
        },
      ],
      error: null,
    }));
    setTableResponder("cabinet_service_assignments", () => ({
      data: [
        {
          cabinet_id: "cab-active",
          service_key: "medpart",
          compartment_id: "comp-medkom",
        },
      ],
      error: null,
    }));
    setTableResponder("cabinet_policies", () => ({
      data: {
        cabinet_id: "cab-active",
        lpj_reviewer_scope: "sekum",
      },
      error: null,
    }));

    const perms = await resolveServerPermissions("user-42");

    expect(perms.userId).toBe("user-42");
    expect(perms.email).toBe("kader42@hipmi.test");
    expect(perms.activeCabinetId).toBe("cab-active");
    expect(perms.lpjReviewerScope).toBe("sekum");
    expect(perms.managedCompartmentIds).toEqual(["comp-medkom"]);
    expect(perms.managedProjectIds).toEqual(["proj-live"]);
    expect(perms.assignedSpecialServices).toEqual(["medpart"]);
    expect(perms.canReviewMedpart).toBe(true);
    expect(perms.canReviewLetter).toBe(false); // old cabinet assignment ignored

    // Ensure all 6 queries were issued
    const queriedTables = queryCalls.map((q) => q.table);
    expect(queriedTables).toEqual(
      expect.arrayContaining([
        "cabinets",
        "profiles",
        "cabinet_assignments",
        "project_managers",
        "cabinet_service_assignments",
        "cabinet_policies",
      ]),
    );
  });

  it("resolves permissions through one RPC call when the migration is present", async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        cabinet: { id: "cab-active" },
        profile: {
          email: "kader42@hipmi.test",
          account_status: "active",
          cadre_status: "verified",
          is_system_admin: false,
        },
        assignments: [{
          id: "asg-1",
          user_id: "user-42",
          cabinet_id: "cab-active",
          master_position_id: "pos-1",
          base_role: "staff",
          position_title: "Staff Medkom",
          field_id: null,
          compartment_id: "comp-medkom",
          status: "active",
        }],
        project_managers: [],
        service_assignments: [{
          cabinet_id: "cab-active",
          service_key: "medpart",
          compartment_id: "comp-medkom",
        }],
        policy: { lpj_reviewer_scope: "sekum" },
      },
      error: null,
    });

    const perms = await resolveServerPermissions("user-42");

    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith(
      "get_permission_context",
      { p_user_id: "user-42" },
    );
    expect(mockFrom).not.toHaveBeenCalled();
    expect(perms.activeCabinetId).toBe("cab-active");
    expect(perms.managedCompartmentIds).toEqual(["comp-medkom"]);
    expect(perms.assignedSpecialServices).toEqual(["medpart"]);
    expect(perms.lpjReviewerScope).toBe("sekum");
  });

  it("does not hide an RPC failure behind legacy reads", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "57014", message: "statement timeout" },
    });

    await expect(resolveServerPermissions("user-42")).rejects.toThrow(
      "Failed to resolve permissions: statement timeout",
    );
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("fails closed with inactive permissions when profile row is missing", async () => {
    setTableResponder("cabinets", () => ({
      data: { id: "cab-active", status: "active" },
      error: null,
    }));
    setTableResponder("profiles", () => ({
      data: null,
      error: null,
    }));

    const perms = await resolveServerPermissions("missing-user");
    expect(perms.accountStatus).toBe("inactive");
    expect(perms.canAccessPersonal).toBe(false);
    expect(() => assertActiveAccount(perms)).toThrow(ApiError);
  });

  it("handles missing active cabinet (null) and defaults lpjReviewerScope to both", async () => {
    setTableResponder("cabinets", () => ({ data: null, error: null }));
    setTableResponder("profiles", () => ({
      data: {
        id: "admin-no-cab",
        email: "admin@hipmi.test",
        account_status: "active",
        cadre_status: "verified",
        is_system_admin: true,
      },
      error: null,
    }));
    setTableResponder("cabinet_assignments", () => ({
      data: [
        {
          id: "asg-1",
          user_id: "admin-no-cab",
          cabinet_id: "cab-archived",
          base_role: "sekum",
          status: "active",
        },
      ],
      error: null,
    }));
    setTableResponder("cabinet_policies", () => ({ data: null, error: null }));

    const perms = await resolveServerPermissions("admin-no-cab");
    expect(perms.activeCabinetId).toBeNull();
    expect(perms.lpjReviewerScope).toBe("both");
    expect(perms.activeAssignments).toEqual([]);
    expect(perms.canAccessAdmin).toBe(true);
    expect(perms.canReviewLetter).toBe(false);
  });

  it("throws when a Supabase query returns an error and apiError hides internal message", async () => {
    setTableResponder("profiles", () => ({
      data: null,
      error: { message: "relation profiles timeout on host 10.0.0.5" },
    }));

    let caught: unknown;
    try {
      await resolveServerPermissions("user-1");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    const res = apiError(caught);
    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).not.toContain("10.0.0.5");
    expect(body).not.toContain("relation profiles timeout");
  });

  it("propagates ConfigError when SUPABASE_SERVICE_ROLE_KEY is missing", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    await expect(resolveServerPermissions("user-1")).rejects.toThrow(ConfigError);
  });
});

describe("computeServerPermissions — Pure Project Manager & Kabid Scopes", () => {
  it("grants scoped project workspace and operational capabilities to pure project manager without special services", () => {
    const pmPerms = computeServerPermissions(
      makeContext({
        userId: "pm-1",
        assignments: [],
        projectManagers: [
          {
            project_id: "proj-own",
            cabinet_id: "cab-1",
            operational_status: "ongoing",
            status: "active",
          },
          {
            project_id: "proj-ended",
            cabinet_id: "cab-1",
            operational_status: "ongoing",
            status: "ended",
          },
          {
            project_id: "proj-arch",
            cabinet_id: "cab-1",
            operational_status: "archived",
            status: "active",
          },
        ],
      }),
    );

    expect(pmPerms.isPureProjectManager).toBe(true);
    expect(pmPerms.orgRoleProfile).toBe("project_manager");
    expect(pmPerms.managedProjectIds).toEqual(["proj-own"]);
    expect(pmPerms.canAccessOrganization).toBe(true);
    expect(pmPerms.canAccessWorkspace).toBe(true);
    expect(pmPerms.canManageEvents).toBe(true);
    expect(pmPerms.canVerifyTicketPayment).toBe(true);
    expect(pmPerms.canScanAttendance).toBe(true);
    expect(pmPerms.canCreateLetter).toBe(true);
    expect(pmPerms.canCreateFundRequest).toBe(true);
    expect(pmPerms.canReadSponsors).toBe(true);
    expect(pmPerms.assignedSpecialServices).toEqual([]);
    expect(pmPerms.canReviewLetter).toBe(false);
    expect(pmPerms.canApproveFundRequest).toBe(false);
    expect(pmPerms.canReviewLPJ).toBe(false);
  });

  it("resolves managedFieldId and read-only field monitoring for Kabid", () => {
    const kabidPerms = computeServerPermissions(
      makeContext({
        userId: "kabid-1",
        assignments: [
          {
            cabinet_id: "cab-1",
            base_role: "kabid",
            field_id: "field-internal",
          },
        ],
      }),
    );

    expect(kabidPerms.isKabid).toBe(true);
    expect(kabidPerms.orgRoleProfile).toBe("kabid");
    expect(kabidPerms.managedFieldId).toBe("field-internal");
    expect(kabidPerms.managedFieldIds).toEqual(["field-internal"]);
    expect(kabidPerms.canAccessOrganization).toBe(true);
    expect(kabidPerms.canAccessWorkspace).toBe(true);
    expect(kabidPerms.canCreateLetter).toBe(true);
    expect(kabidPerms.canReviewLetter).toBe(false);
    expect(kabidPerms.canApproveFundRequest).toBe(false);
    expect(kabidPerms.assignedSpecialServices).toEqual([]);
  });
});

describe("http helpers — apiOk, apiError & requireAuth", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    };
    vi.clearAllMocks();
    resetTableResponders();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("apiOk wraps payload in { ok: true, data } with configurable status", async () => {
    const res200 = apiOk({ hello: "world" });
    expect(res200.status).toBe(200);
    await expect(res200.json()).resolves.toEqual({
      ok: true,
      data: { hello: "world" },
    });

    const res201 = apiOk({ id: "item-1" }, 201);
    expect(res201.status).toBe(201);
    await expect(res201.json()).resolves.toEqual({
      ok: true,
      data: { id: "item-1" },
    });
  });

  it("apiError maps ApiError, ZodError (400), ConfigError (503), and unknown Error (500 without stack leak)", async () => {
    // ApiError
    const resApi = apiError(
      new ApiError(403, "Forbidden action", "FORBIDDEN", { unit: "sekum" }),
    );
    expect(resApi.status).toBe(403);
    await expect(resApi.json()).resolves.toEqual({
      ok: false,
      error: {
        code: "FORBIDDEN",
        message: "Forbidden action",
        details: { unit: "sekum" },
      },
    });

    // ZodError
    const parsed = z.object({ nim: z.string().min(5) }).safeParse({ nim: "12" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const resZod = apiError(parsed.error);
      expect(resZod.status).toBe(400);
      const body = await resZod.json();
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(Array.isArray(body.error.details)).toBe(true);
    }

    // ConfigError
    const resCfg = apiError(new ConfigError("Missing env: R2_PRIVATE_BUCKET"));
    expect(resCfg.status).toBe(503);
    await expect(resCfg.json()).resolves.toEqual({
      ok: false,
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Missing env: R2_PRIVATE_BUCKET",
      },
    });

    // Unknown Error — must NOT leak raw message or stack trace
    const secretErr = new Error("postgres://user:supersecret@db.internal:5432/prod");
    const resUnknown = apiError(secretErr);
    expect(resUnknown.status).toBe(500);
    const unknownText = await resUnknown.text();
    const unknownJson = JSON.parse(unknownText);
    expect(unknownJson.ok).toBe(false);
    expect(unknownJson.error.code).toBe("INTERNAL_ERROR");
    expect(unknownText).not.toContain("supersecret");
    expect(unknownText).not.toContain("postgres://");
    expect(unknownText).not.toContain("permissions.test.ts");

    // ApiError non-JSON-error status clamping (e.g. 204/304/200/999 -> 500)
    for (const invalidStatus of [200, 204, 304, 999, NaN]) {
      const clampedRes = apiError(
        new ApiError(invalidStatus, "Clamped error", "CLAMPED_ERROR"),
      );
      expect(clampedRes.status).toBe(500);
      await expect(clampedRes.json()).resolves.toEqual({
        ok: false,
        error: {
          code: "CLAMPED_ERROR",
          message: "Clamped error",
        },
      });
    }
  });

  it("requireAuth throws ApiError(401, UNAUTHORIZED) when unauthenticated or auth returns error", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    let caught: unknown;
    try {
      await requireAuth();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(401);
    expect((caught as ApiError).code).toBe("UNAUTHORIZED");

    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid JWT" },
    });
    await expect(requireAuth(new Request("http://localhost/api/v1/me"))).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("requireAuth throws ApiError(403, ACCOUNT_INACTIVE) for suspended accounts", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-susp", email: "susp@hipmi.test" } },
      error: null,
    });
    setTableResponder("cabinets", () => ({
      data: { id: "cab-active", status: "active" },
      error: null,
    }));
    setTableResponder("profiles", () => ({
      data: {
        id: "user-susp",
        email: "susp@hipmi.test",
        account_status: "suspended",
        cadre_status: "verified",
        is_system_admin: false,
      },
      error: null,
    }));

    let caught: unknown;
    try {
      await requireAuth();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(403);
    expect((caught as ApiError).code).toBe("ACCOUNT_INACTIVE");
  });

  it("requireAuth returns { userId, email, perms } for active authenticated user", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-ok", email: "ok@hipmi.test" } },
      error: null,
    });
    setTableResponder("cabinets", () => ({
      data: { id: "cab-active", status: "active" },
      error: null,
    }));
    setTableResponder("profiles", () => ({
      data: {
        id: "user-ok",
        email: "ok@hipmi.test",
        account_status: "active",
        cadre_status: "verified",
        is_system_admin: false,
      },
      error: null,
    }));
    setTableResponder("cabinet_assignments", () => ({
      data: [
        {
          id: "asg-sekum",
          user_id: "user-ok",
          cabinet_id: "cab-active",
          base_role: "sekum",
          position_title: "Sekretaris Umum",
          status: "active",
        },
      ],
      error: null,
    }));

    const ctx = await requireAuth();
    expect(ctx.userId).toBe("user-ok");
    expect(ctx.email).toBe("ok@hipmi.test");
    expect(ctx.perms.canAccessPersonal).toBe(true);
    expect(ctx.perms.canReviewLetter).toBe(true);
  });
});
