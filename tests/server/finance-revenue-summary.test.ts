import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeServerPermissions, type ServerPermissions } from "@/lib/server/permissions";

const {
  mockAuth,
  mockEventsRows,
  mockTicketReservationRows,
  mockMedpartRows,
  mockTxRows,
  mockAdminFrom,
} = vi.hoisted(() => {
  const mockAuth = {
    value: null as { userId: string; email: string; perms: ServerPermissions } | null,
  };
  const mockEventsRows = { value: [] as Array<Record<string, unknown>> };
  const mockTicketReservationRows = { value: [] as Array<Record<string, unknown>> };
  const mockMedpartRows = { value: [] as Array<Record<string, unknown>> };
  const mockTxRows = { value: [] as Array<Record<string, unknown>> };

  const mockAdminFrom = vi.fn((table: string) => {
    const resultForTable = () => {
      if (table === "events") return { data: mockEventsRows.value, error: null };
      if (table === "ticket_reservations") return { data: mockTicketReservationRows.value, error: null };
      if (table === "medpart_submissions") return { data: mockMedpartRows.value, error: null };
      if (table === "finance_transactions") return { data: mockTxRows.value, error: null };
      return { data: [], error: null };
    };

    const builder: Record<string, unknown> = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      in: vi.fn(() => builder),
      neq: vi.fn(() => builder),
      order: vi.fn(async () => resultForTable()),
      then: (
        onFulfilled: (v: { data: Array<Record<string, unknown>>; error: null }) => unknown,
      ) => Promise.resolve(resultForTable()).then(onFulfilled),
    };
    return builder;
  });

  return {
    mockAuth,
    mockEventsRows,
    mockTicketReservationRows,
    mockMedpartRows,
    mockTxRows,
    mockAdminFrom,
  };
});

vi.mock("@/lib/server/http", async () => {
  const actual = await vi.importActual<typeof import("@/lib/server/http")>("@/lib/server/http");
  return {
    ...actual,
    requireAuth: vi.fn(async () => {
      if (!mockAuth.value) throw new actual.ApiError(401, "Unauthorized", "UNAUTHORIZED");
      return mockAuth.value;
    }),
  };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}));

import { GET as getRevenueSummary } from "@/app/api/v1/finance/revenue-summary/route";

describe("GET /api/v1/finance/revenue-summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEventsRows.value = [];
    mockTicketReservationRows.value = [];
    mockMedpartRows.value = [];
    mockTxRows.value = [];
  });

  it("returns separated event level totals, medpart ACC proof/applicant fields, and non-medpart cabinet balance", async () => {
    mockAuth.value = {
      userId: "bendum-1",
      email: "bendum@telkom.ac.id",
      perms: computeServerPermissions({
        userId: "bendum-1",
        email: "bendum@telkom.ac.id",
        accountStatus: "active",
        cadreStatus: "verified",
        isSystemAdmin: false,
        activeCabinetId: "cab-1",
        assignments: [{ base_role: "bendum", cabinet_id: "cab-1", status: "active" }],
        projectManagers: [],
        serviceAssignments: [],
      }),
    };

    mockEventsRows.value = [
      {
        id: "ev-proker-1",
        title: "Open Mind 2026",
        category: "berbayar",
        project_id: "proj-1",
        compartment_id: "comp-1",
        field_id: "fld-1",
        projects: { id: "proj-1", name: "Open Mind", compartment_id: "comp-1", field_id: "fld-1" },
        compartments: { id: "comp-1", name: "PSDM" },
        fields: { id: "fld-1", name: "Bidang 1" },
        event_ticket_types: [{ id: "tt-1", name: "Early Bird", price: 50000, quota_sold: 0, quota_total: 100 }],
      },
      {
        id: "ev-comp-1",
        title: "Talkshow PSDM",
        category: "berbayar",
        project_id: null,
        compartment_id: "comp-1",
        field_id: "fld-1",
        projects: null,
        compartments: { id: "comp-1", name: "PSDM" },
        fields: { id: "fld-1", name: "Bidang 1" },
        event_ticket_types: [{ id: "tt-2", name: "Reguler", price: 25000, quota_sold: 0, quota_total: 50 }],
      },
    ];

    mockTicketReservationRows.value = [
      { event_id: "ev-proker-1", amount: 50000, payment_status: "paid", sale_channel: "online" },
      { event_id: "ev-proker-1", amount: 50000, payment_status: "paid", sale_channel: "walk_in" },
      { event_id: "ev-comp-1", amount: 25000, payment_status: "paid", sale_channel: "online" },
    ];

    mockMedpartRows.value = [
      {
        id: "mp-1",
        package_id: "pkg-gold",
        tracking_code: "MP-2026-001",
        applicant_name: "Raka Pratama",
        event_name: "Telkom Startup Expo",
        organization: "HIMA Bisnis Digital",
        package_name_snapshot: "Paket Gold",
        amount: 250000,
        requested_publish_date: "2026-12-22",
        payment_proof_key: "medpart/mp-1/bukti.webp",
        payment_status: "approved",
        document_status: "approved",
        status: "approved",
        package_type: "Berbayar",
        created_at: "2026-12-10T09:15:00Z",
      },
    ];

    mockTxRows.value = [
      { type: "income", amount: 1000000, status: "posted", wallet_scope: "cabinet" },
      { type: "expense", amount: 200000, status: "posted", wallet_scope: "cabinet" },
      { type: "income", amount: 900000, status: "posted", wallet_scope: "unit" },
    ];

    const res = await getRevenueSummary(new NextRequest("http://localhost:3000/api/v1/finance/revenue-summary"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    const body = json.data;

    expect(body.ticket_revenue_aggregate).toBe(125000);
    expect(body.ticket_sold_aggregate).toBe(3);
    expect(body.event_audit_level_totals.proker.revenue).toBe(100000);
    expect(body.event_audit_level_totals.kompartemen.revenue).toBe(25000);

    expect(body.medpart_revenue_aggregate).toBe(250000);
    expect(body.medpart_audit_items).toHaveLength(1);
    expect(body.medpart_audit_items[0].applicant_name).toBe("Raka Pratama");
    expect(body.medpart_audit_items[0].payment_proof_key).toBe("medpart/mp-1/bukti.webp");
    expect(body.medpart_audit_items[0].created_at).toBe("2026-12-10T09:15:00Z");

    // Cabinet balance strictly excludes unit wallet & medpart revenue
    expect(body.posted_cash_balance).toBe(800000);
  });

  it("rejects unauthorized regular staff with 403", async () => {
    mockAuth.value = {
      userId: "staff-1",
      email: "staff@telkom.ac.id",
      perms: computeServerPermissions({
        userId: "staff-1",
        email: "staff@telkom.ac.id",
        accountStatus: "active",
        cadreStatus: "verified",
        isSystemAdmin: false,
        activeCabinetId: "cab-1",
        assignments: [{ base_role: "staff", cabinet_id: "cab-1", compartment_id: "comp-1", status: "active" }],
        projectManagers: [],
        serviceAssignments: [],
      }),
    };

    const res = await getRevenueSummary(new NextRequest("http://localhost:3000/api/v1/finance/revenue-summary"));
    expect(res.status).toBe(403);
  });
});
