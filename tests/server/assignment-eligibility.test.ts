import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildProjectManagerBlockedMap,
  buildStaffAppointmentBlockedMap,
} from "@/lib/assignment-eligibility";
import { computeServerPermissions, type ServerPermissions } from "@/lib/server/permissions";
import type { CabinetAssignment } from "@/types/domain";

const {
  mockAuth,
  mockAdminFrom,
  mockExistingAssignments,
  mockTargetProfile,
} = vi.hoisted(() => {
  const mockAuth = {
    value: null as { userId: string; email: string; perms: ServerPermissions } | null,
  };
  const mockExistingAssignments = {
    value: [] as Array<Record<string, unknown>>,
  };
  const mockTargetProfile = {
    value: {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Target Kader",
      email: "target@telkom.ac.id",
      nim: "707012400060",
      account_status: "active",
      cadre_status: "verified",
    } as Record<string, unknown>,
  };

  const mockAdminFrom = vi.fn((table: string) => {
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      ilike: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      insert: vi.fn((payload: Record<string, unknown>) => ({
        select: vi.fn(() => ({
          single: vi.fn(async () => ({
            data: { id: "new-row-1", ...payload },
            error: null,
          })),
        })),
      })),
      maybeSingle: vi.fn(async () => {
        if (table === "compartments") {
          return {
            data: {
              id: "22222222-2222-4222-8222-222222222222",
              cabinet_id: "33333333-3333-4333-8333-333333333333",
              field_id: "44444444-4444-4444-8444-444444444444",
              name: "Kompartemen PSDM",
            },
            error: null,
          };
        }
        if (table === "cabinets") {
          return {
            data: {
              id: "33333333-3333-4333-8333-333333333333",
              name: "Kabinet ARTHAKARSA",
              status: "active",
            },
            error: null,
          };
        }
        if (table === "projects") {
          return {
            data: {
              id: "55555555-5555-4555-8555-555555555555",
              cabinet_id: "33333333-3333-4333-8333-333333333333",
              compartment_id: "22222222-2222-4222-8222-222222222222",
              field_id: "44444444-4444-4444-8444-444444444444",
              name: "Proker Expo",
              operational_status: "ongoing",
            },
            error: null,
          };
        }
        if (table === "profiles") {
          return { data: mockTargetProfile.value, error: null };
        }
        if (table === "master_positions") {
          return { data: { id: "pos-staff", base_role: "staff" }, error: null };
        }
        return { data: null, error: null };
      }),
      then: (resolve: (val: { data: unknown; error: null }) => unknown) => {
        if (table === "cabinet_assignments") {
          return Promise.resolve({
            data: mockExistingAssignments.value,
            error: null,
          }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return builder;
  });

  return { mockAuth, mockAdminFrom, mockExistingAssignments, mockTargetProfile };
});

vi.mock("@/lib/server/logging", () => ({
  createUserNotification: vi.fn(async () => {}),
  recordActivityLog: vi.fn(async () => {}),
  recordAuditLog: vi.fn(async () => {}),
}));

vi.mock("@/lib/server/http", async () => {
  const actual = await vi.importActual<typeof import("@/lib/server/http")>(
    "@/lib/server/http",
  );
  return {
    ...actual,
    requireAuth: vi.fn(async () => mockAuth.value),
  };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({ from: mockAdminFrom })),
}));

import { POST as assignStaffHandler } from "@/app/api/v1/assignments/staff/route";
import { POST as assignManagerHandler } from "@/app/api/v1/projects/[id]/managers/route";

const COMP_PSDM = "22222222-2222-4222-8222-222222222222";
const COMP_OTHER = "99999999-9999-4999-8999-999999999999";
const CAB_ID = "33333333-3333-4333-8333-333333333333";
const PROJ_ID = "55555555-5555-4555-8555-555555555555";
const TARGET_USER_ID = "11111111-1111-4111-8111-111111111111";

function makeAsg(overrides: Partial<CabinetAssignment>): CabinetAssignment {
  return {
    id: "asg-1",
    user_id: "u-1",
    cabinet_id: CAB_ID,
    master_position_id: "pos-1",
    base_role: "staff",
    position_title: "Staff",
    field_id: null,
    compartment_id: null,
    assigned_by: "u-admin",
    status: "active",
    started_at: "2026-01-01",
    ended_at: null,
    ...overrides,
  };
}

describe("Appointment Eligibility Helpers & API Enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExistingAssignments.value = [];
    mockAuth.value = {
      userId: "kakom-user",
      email: "kakom@telkom.ac.id",
      perms: computeServerPermissions({
        userId: "kakom-user",
        email: "kakom@telkom.ac.id",
        accountStatus: "active",
        cadreStatus: "verified",
        isSystemAdmin: false,
        activeCabinetId: CAB_ID,
        assignments: [
          {
            cabinet_id: CAB_ID,
            base_role: "kakom",
            compartment_id: COMP_PSDM,
            status: "active",
          },
        ],
        projectManagers: [],
        serviceAssignments: [],
      }),
    };
  });

  it("buildStaffAppointmentBlockedMap blocks Topmen, Kabid, Kakom, and other-compartment Staff, while leaving pure Proker Managers eligible", () => {
    const assignments: CabinetAssignment[] = [
      makeAsg({ user_id: "u-bendum", base_role: "bendum", position_title: "Bendahara Umum" }),
      makeAsg({ user_id: "u-kabid", base_role: "kabid", position_title: "Kepala Bidang OKK" }),
      makeAsg({ user_id: "u-kakom", base_role: "kakom", position_title: "Ketua Kompartemen PSDM" }),
      makeAsg({ user_id: "u-staff-other", base_role: "staff", compartment_id: COMP_OTHER, position_title: "Staff Medkom" }),
      makeAsg({ user_id: "u-staff-same", base_role: "staff", compartment_id: COMP_PSDM, position_title: "Staff PSDM" }),
    ];

    const map = buildStaffAppointmentBlockedMap(assignments, CAB_ID, COMP_PSDM);
    expect(map["u-bendum"]).toContain("Bendahara Umum");
    expect(map["u-kabid"]).toContain("Kepala Bidang OKK");
    expect(map["u-kakom"]).toContain("Ketua Kompartemen PSDM");
    expect(map["u-staff-other"]).toContain("Staff Medkom");
    expect(map["u-staff-same"]).toBeUndefined();
    expect(map["u-proker-only"]).toBeUndefined();
  });

  it("buildProjectManagerBlockedMap blocks ONLY Top Management and Kabid, allowing Kakom & Staff", () => {
    const assignments: CabinetAssignment[] = [
      makeAsg({ user_id: "u-ketum", base_role: "ketum", position_title: "Ketua Umum" }),
      makeAsg({ user_id: "u-sekum", base_role: "sekum", position_title: "Sekretaris Umum" }),
      makeAsg({ user_id: "u-kabid", base_role: "kabid", position_title: "Kepala Bidang Ekraf" }),
      makeAsg({ user_id: "u-kakom", base_role: "kakom", position_title: "Ketua Kompartemen PSDM" }),
      makeAsg({ user_id: "u-staff", base_role: "staff", compartment_id: COMP_PSDM, position_title: "Staff PSDM" }),
    ];

    const map = buildProjectManagerBlockedMap(assignments, CAB_ID);
    expect(map["u-ketum"]).toContain("Tidak dapat ditunjuk");
    expect(map["u-sekum"]).toContain("Tidak dapat ditunjuk");
    expect(map["u-kabid"]).toContain("Tidak dapat ditunjuk");
    expect(map["u-kakom"]).toBeUndefined();
    expect(map["u-staff"]).toBeUndefined();
  });

  it("POST /api/v1/assignments/staff rejects user who already holds bendum/kabid/other-staff with 409 ROLE_CONFLICT", async () => {
    for (const existingRole of [
      { id: "a1", base_role: "bendum", compartment_id: null },
      { id: "a2", base_role: "kabid", compartment_id: null },
      { id: "a3", base_role: "kakom", compartment_id: COMP_OTHER },
      { id: "a4", base_role: "staff", compartment_id: COMP_OTHER },
    ]) {
      mockExistingAssignments.value = [existingRole];
      const req = new NextRequest("http://localhost:3000/api/v1/assignments/staff", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          compartment_id: COMP_PSDM,
          user_id: TARGET_USER_ID,
        }),
      });
      const res = await assignStaffHandler(req);
      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.error.code).toBe("ROLE_CONFLICT");
    }
  });

  it("POST /api/v1/projects/[id]/managers blocks Top Management & Kabid (409) while allowing Staff & Kakom (201)", async () => {
    mockExistingAssignments.value = [{ base_role: "bendum" }];
    const bendumRes = await assignManagerHandler(
      new NextRequest(`http://localhost:3000/api/v1/projects/${PROJ_ID}/managers`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user_id: TARGET_USER_ID }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) },
    );
    expect(bendumRes.status).toBe(409);
    expect((await bendumRes.json()).error.code).toBe("ROLE_CONFLICT");

    mockExistingAssignments.value = [{ base_role: "kabid" }];
    const kabidRes = await assignManagerHandler(
      new NextRequest(`http://localhost:3000/api/v1/projects/${PROJ_ID}/managers`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user_id: TARGET_USER_ID }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) },
    );
    expect(kabidRes.status).toBe(409);

    mockExistingAssignments.value = [{ base_role: "staff" }];
    const staffRes = await assignManagerHandler(
      new NextRequest(`http://localhost:3000/api/v1/projects/${PROJ_ID}/managers`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user_id: TARGET_USER_ID }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) },
    );
    expect(staffRes.status).toBe(201);
  });
});

