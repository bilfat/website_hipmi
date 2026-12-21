import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeServerPermissions, type ServerPermissions } from "@/lib/server/permissions";

const {
  mockAuth,
  mockAdminFrom,
  mockCabinetRow,
  mockDuplicateRows,
  mockExistingTxRow,
  mockInsertedRows,
  mockUpdatedRows,
} = vi.hoisted(() => {
  const mockCabinetRow = {
    value: { id: "cab-1", name: "Arthakarsa", status: "active" } as Record<string, unknown> | null,
  };
  const mockDuplicateRows = {
    value: [] as Array<Record<string, unknown>>,
  };
  const mockExistingTxRow = {
    value: null as Record<string, unknown> | null,
  };
  const mockInsertedRows: Array<Record<string, unknown>> = [];
  const mockUpdatedRows: Array<{ id: string | null; payload: Record<string, unknown> }> = [];
  const mockAuth = {
    value: null as { userId: string; email: string; perms: ServerPermissions } | null,
  };

  let txSeq = 100;

  const mockAdminFrom = vi.fn((table: string) => {
    let lastEqId: string | null = null;
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn((col: string, val: string) => {
        if (col === "id") lastEqId = val;
        return builder;
      }),
      in: vi.fn(() => builder),
      neq: vi.fn(() => builder),
      gte: vi.fn(() => builder),
      lte: vi.fn(() => builder),
      order: vi.fn(() => builder),
      limit: vi.fn(async () => {
        if (table === "finance_transactions") {
          return { data: mockDuplicateRows.value, error: null };
        }
        return { data: [], error: null };
      }),
      insert: vi.fn((payload: Record<string, unknown>) => {
        const created = { id: `tx-${++txSeq}`, ...payload };
        mockInsertedRows.push(created);
        return {
          select: vi.fn(() => ({
            single: vi.fn(async () => ({ data: created, error: null })),
          })),
        };
      }),
      update: vi.fn((payload: Record<string, unknown>) => {
        return {
          eq: vi.fn((_col: string, targetId: string) => {
            mockUpdatedRows.push({ id: targetId, payload });
            return {
              select: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: { ...(mockExistingTxRow.value ?? {}), id: targetId, ...payload },
                  error: null,
                })),
              })),
            };
          }),
        };
      }),
      delete: vi.fn(() => ({ eq: vi.fn(async () => ({ error: null })) })),
      maybeSingle: vi.fn(async () => {
        if (table === "cabinets") return { data: mockCabinetRow.value, error: null };
        if (table === "projects") return { data: { id: "proj-1", cabinet_id: "cab-1", name: "Open Mind" }, error: null };
        if (table === "compartments") return { data: { id: "comp-1", name: "Kompartemen PSDM" }, error: null };
        if (table === "finance_transactions") {
          return { data: mockExistingTxRow.value ? { ...mockExistingTxRow.value, id: lastEqId || mockExistingTxRow.value.id } : null, error: null };
        }
        if (table === "profiles") return { data: { name: "Actor" }, error: null };
        return { data: null, error: null };
      }),
    };
    return builder;
  });

  return {
    mockAuth,
    mockAdminFrom,
    mockCabinetRow,
    mockDuplicateRows,
    mockExistingTxRow,
    mockInsertedRows,
    mockUpdatedRows,
  };
});

vi.mock("@/lib/server/logging", () => ({
  recordAuditLog: vi.fn(async () => {}),
  recordActivityLog: vi.fn(async () => {}),
}));

vi.mock("@/lib/server/http", async () => {
  const actual = await vi.importActual<typeof import("@/lib/server/http")>("@/lib/server/http");
  return {
    ...actual,
    requireAuth: vi.fn(async () => mockAuth.value),
  };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({ from: mockAdminFrom })),
  createSupabaseServerClient: vi.fn(async () => ({ from: mockAdminFrom })),
}));

import { POST as createFinanceTx } from "@/app/api/v1/finance/transactions/route";
import { PATCH as patchFinanceTx } from "@/app/api/v1/finance/transactions/[id]/route";

const PROJ_ID = "11111111-1111-4111-8111-111111111111";
const TX_ID = "22222222-2222-4222-8222-222222222222";
const PARTNER_TX_ID = "33333333-3333-4333-8333-333333333333";

describe("Two-Wallet Finance & Anti-Double-Count Transfers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDuplicateRows.value = [];
    mockExistingTxRow.value = null;
    mockInsertedRows.length = 0;
    mockUpdatedRows.length = 0;
  });

  it("allows Kakom/Proker manager to record unit expense without touching cabinet cash", async () => {
    mockAuth.value = {
      userId: "kakom-1",
      email: "kakom@telkom.ac.id",
      perms: computeServerPermissions({
        userId: "kakom-1",
        email: "kakom@telkom.ac.id",
        accountStatus: "active",
        cadreStatus: "verified",
        isSystemAdmin: false,
        activeCabinetId: "cab-1",
        assignments: [{ base_role: "kakom", cabinet_id: "cab-1", compartment_id: "comp-1", status: "active" }],
        projectManagers: [{ project_id: PROJ_ID, cabinet_id: "cab-1", compartment_id: "comp-1", status: "active" }],
        serviceAssignments: [],
      }),
    };

    const req = new NextRequest("http://localhost:3000/api/v1/finance/transactions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        project_id: PROJ_ID,
        wallet_scope: "unit",
        transfer_kind: "standard",
        activity_name: "Seminar Pembuka",
        tx_date: "2026-12-15",
        type: "expense",
        category: "Sewa Sound System",
        amount: 350000,
        description: "Bayar DP",
        source_account: "Proker: Open Mind",
      }),
    });

    const res = await createFinanceTx(req);
    expect(res.status).toBe(201);
    expect(mockInsertedRows).toHaveLength(1);
    expect(mockInsertedRows[0].wallet_scope).toBe("unit");
    expect(mockInsertedRows[0].type).toBe("expense");
    expect(mockInsertedRows[0].activity_name).toBe("Seminar Pembuka");
  });

  it("blocks duplicate unit claim when Bendum already recorded transfer (409 DUPLICATE_BENDUM_TRANSFER)", async () => {
    mockAuth.value = {
      userId: "kakom-1",
      email: "kakom@telkom.ac.id",
      perms: computeServerPermissions({
        userId: "kakom-1",
        email: "kakom@telkom.ac.id",
        accountStatus: "active",
        cadreStatus: "verified",
        isSystemAdmin: false,
        activeCabinetId: "cab-1",
        assignments: [{ base_role: "kakom", cabinet_id: "cab-1", compartment_id: "comp-1", status: "active" }],
        projectManagers: [{ project_id: PROJ_ID, cabinet_id: "cab-1", compartment_id: "comp-1", status: "active" }],
        serviceAssignments: [],
      }),
    };
    mockDuplicateRows.value = [
      { id: "tx-existing", transfer_kind: "bendum_to_unit", tx_date: "2026-12-15", amount: 500000 },
    ];

    const req = new NextRequest("http://localhost:3000/api/v1/finance/transactions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        project_id: PROJ_ID,
        wallet_scope: "unit",
        transfer_kind: "unit_claim_from_bendum",
        activity_name: "Dana Awal",
        tx_date: "2026-12-15",
        type: "income",
        category: "Terima dari Bendum",
        amount: 500000,
        source_account: "Kas Kabinet",
      }),
    });

    const res = await createFinanceTx(req);
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error.code).toBe("DUPLICATE_BENDUM_TRANSFER");
  });

  it("creates linked cabinet expense + unit income on bendum_to_unit transfer", async () => {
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

    const req = new NextRequest("http://localhost:3000/api/v1/finance/transactions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        project_id: PROJ_ID,
        wallet_scope: "cabinet",
        transfer_kind: "bendum_to_unit",
        activity_name: "Pra-Event",
        tx_date: "2026-12-15",
        type: "expense",
        category: "Kirim Dana ke Unit",
        amount: 1000000,
        source_account: "Kas Pusat",
      }),
    });

    const res = await createFinanceTx(req);
    expect(res.status).toBe(201);
    expect(mockInsertedRows).toHaveLength(2);
    expect(mockInsertedRows[0].wallet_scope).toBe("cabinet");
    expect(mockInsertedRows[0].type).toBe("expense");
    expect(mockInsertedRows[1].wallet_scope).toBe("unit");
    expect(mockInsertedRows[1].type).toBe("income");
  });

  it("syncs rejection across both linked rows when Bendum rejects a unit transfer", async () => {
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
    mockExistingTxRow.value = {
      id: TX_ID,
      cabinet_id: "cab-1",
      status: "posted",
      recorded_by: "kakom-1",
      tranche_id: null,
      linked_transaction_id: PARTNER_TX_ID,
    };

    const req = new NextRequest(`http://localhost:3000/api/v1/finance/transactions/${TX_ID}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        status: "rejected",
        rejection_reason: "Nominal salah ketik",
      }),
    });

    const res = await patchFinanceTx(req, { params: Promise.resolve({ id: TX_ID }) });
    expect(res.status).toBe(200);
    expect(mockUpdatedRows.some((u) => u.id === TX_ID && u.payload.status === "rejected")).toBe(true);
    expect(mockUpdatedRows.some((u) => u.id === PARTNER_TX_ID && u.payload.status === "rejected")).toBe(true);
  });

  it("allows Bendum to edit standard manual cabinet transaction", async () => {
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
    mockExistingTxRow.value = {
      id: TX_ID,
      cabinet_id: "cab-1",
      status: "posted",
      recorded_by: "bendum-1",
      tranche_id: null,
      event_id: null,
      linked_transaction_id: null,
      wallet_scope: "cabinet",
      transfer_kind: "standard",
      proof_object_key: null,
    };

    const req = new NextRequest(`http://localhost:3000/api/v1/finance/transactions/${TX_ID}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "DHIMAKAYASA (Revisi)",
        amount: 6500000,
        description: "Setoran awal kas kabinet",
        tx_date: "2026-12-20",
      }),
    });

    const res = await patchFinanceTx(req, { params: Promise.resolve({ id: TX_ID }) });
    expect(res.status).toBe(200);
    expect(
      mockUpdatedRows.some(
        (u) =>
          u.id === TX_ID &&
          u.payload.category === "DHIMAKAYASA (Revisi)" &&
          u.payload.amount === 6500000,
      ),
    ).toBe(true);
  });

  it("allows Bendum to edit bendum_to_unit transfer and syncs linked unit row", async () => {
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
    mockExistingTxRow.value = {
      id: TX_ID,
      cabinet_id: "cab-1",
      status: "posted",
      recorded_by: "bendum-1",
      tranche_id: null,
      event_id: null,
      linked_transaction_id: PARTNER_TX_ID,
      wallet_scope: "cabinet",
      transfer_kind: "bendum_to_unit",
      proof_object_key: null,
    };

    const req = new NextRequest(`http://localhost:3000/api/v1/finance/transactions/${TX_ID}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        amount: 1250000,
        tx_date: "2026-12-21",
        description: "Koreksi nominal kirim dana ke proker",
      }),
    });

    const res = await patchFinanceTx(req, { params: Promise.resolve({ id: TX_ID }) });
    expect(res.status).toBe(200);
    expect(mockUpdatedRows.some((u) => u.id === TX_ID && u.payload.amount === 1250000)).toBe(true);
    expect(mockUpdatedRows.some((u) => u.id === PARTNER_TX_ID && u.payload.amount === 1250000)).toBe(true);
  });
});
