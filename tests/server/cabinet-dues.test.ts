import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeServerPermissions, type ServerPermissions } from "@/lib/server/permissions";

const {
  mockAuth,
  mockDeletePrivateObject,
  mockCabinetRow,
  mockConfigRow,
  mockTermRows,
  mockOfficerAssignments,
  mockOfficerProfiles,
  mockPaymentRows,
  mockInsertedTxRows,
  mockAdminFrom,
} = vi.hoisted(() => {
  const mockAuth = {
    value: null as { userId: string; email: string; perms: ServerPermissions } | null,
  };
  const mockDeletePrivateObject = vi.fn(async () => {});
  const mockCabinetRow = {
    value: { id: "cab-1", name: "Arthakarsa", status: "active" } as Record<string, unknown>,
  };
  const mockConfigRow = {
    value: null as Record<string, unknown> | null,
  };
  const mockTermRows = {
    value: [] as Array<Record<string, unknown>>,
  };
  const mockOfficerAssignments = {
    value: [] as Array<Record<string, unknown>>,
  };
  const mockOfficerProfiles = {
    value: [] as Array<Record<string, unknown>>,
  };
  const mockPaymentRows = {
    value: [] as Array<Record<string, unknown>>,
  };
  const mockInsertedTxRows: Array<Record<string, unknown>> = [];

  let seq = 1;

  const mockAdminFrom = vi.fn((table: string) => {
    const filters: Array<{ op: string; col: string; val: unknown }> = [];
    let op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
    let payload: Record<string, unknown> | null = null;
    let isSingle = false;

    const matchList = (rows: Array<Record<string, unknown>>) =>
      rows.filter((r) =>
        filters.every((f) => {
          if (f.op === "eq") return r[f.col] === f.val;
          if (f.op === "in" && Array.isArray(f.val)) return f.val.includes(r[f.col]);
          return true;
        }),
      );

    const exec = async (): Promise<{ data: unknown; error: null; count?: number }> => {
      if (table === "cabinets") {
        return { data: mockCabinetRow.value, error: null };
      }
      if (table === "cabinet_dues_configs") {
        if (op === "upsert" && payload) {
          const saved = {
            id: "cfg-1",
            ...(mockConfigRow.value ?? {}),
            ...payload,
            updated_at: new Date().toISOString(),
          };
          mockConfigRow.value = saved;
          return { data: saved, error: null };
        }
        return { data: mockConfigRow.value, error: null };
      }
      if (table === "cabinet_dues_terms") {
        if (op === "upsert" && payload) {
          const existingIdx = mockTermRows.value.findIndex(
            (t) =>
              t.cabinet_id === payload!.cabinet_id &&
              t.term_number === payload!.term_number,
          );
          const row = {
            id: existingIdx >= 0 ? mockTermRows.value[existingIdx].id : `term-${++seq}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...payload,
          };
          if (existingIdx >= 0) mockTermRows.value[existingIdx] = row;
          else mockTermRows.value.push(row);
          return { data: row, error: null };
        }
        const matched = matchList(mockTermRows.value);
        return { data: isSingle ? matched[0] ?? null : matched, error: null };
      }
      if (table === "cabinet_assignments") {
        return { data: matchList(mockOfficerAssignments.value), error: null };
      }
      if (table === "profiles") {
        const matched = matchList(mockOfficerProfiles.value);
        return { data: isSingle ? matched[0] ?? null : matched, error: null };
      }
      if (table === "cabinet_dues_payments") {
        if (op === "upsert" && payload) {
          const idx = mockPaymentRows.value.findIndex(
            (p) =>
              p.cabinet_id === payload!.cabinet_id &&
              p.term_id === payload!.term_id &&
              p.user_id === payload!.user_id,
          );
          const row = {
            id: idx >= 0 ? mockPaymentRows.value[idx].id : `pay-${++seq}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            finance_transaction_id: null,
            ...payload,
          };
          if (idx >= 0) mockPaymentRows.value[idx] = row;
          else mockPaymentRows.value.push(row);
          return { data: row, error: null };
        }
        if (op === "update" && payload) {
          const matched = matchList(mockPaymentRows.value);
          for (const m of matched) Object.assign(m, payload);
          return { data: isSingle ? matched[0] ?? null : matched, error: null };
        }
        const matched = matchList(mockPaymentRows.value);
        return { data: isSingle ? matched[0] ?? null : matched, error: null };
      }
      if (table === "finance_transactions" && op === "insert" && payload) {
        const tx = {
          id: `tx-${++seq}`,
          created_at: new Date().toISOString(),
          ...payload,
        };
        mockInsertedTxRows.push(tx);
        return { data: tx, error: null };
      }
      return { data: isSingle ? null : [], error: null };
    };

    const builder: Record<string, unknown> = {
      select: vi.fn(() => builder),
      upsert: vi.fn((p: Record<string, unknown>) => {
        op = "upsert";
        payload = p;
        return builder;
      }),
      insert: vi.fn((p: Record<string, unknown>) => {
        op = "insert";
        payload = p;
        return builder;
      }),
      update: vi.fn((p: Record<string, unknown>) => {
        op = "update";
        payload = p;
        return builder;
      }),
      delete: vi.fn(() => {
        op = "delete";
        return builder;
      }),
      eq: vi.fn((col: string, val: unknown) => {
        filters.push({ op: "eq", col, val });
        return builder;
      }),
      in: vi.fn((col: string, val: unknown[]) => {
        filters.push({ op: "in", col, val });
        return builder;
      }),
      order: vi.fn(() => builder),
      single: vi.fn(() => {
        isSingle = true;
        return exec();
      }),
      maybeSingle: vi.fn(() => {
        isSingle = true;
        return exec();
      }),
      then: (onFulfilled: (v: { data: unknown; error: null }) => unknown) =>
        exec().then(onFulfilled),
    };
    return builder;
  });

  return {
    mockAuth,
    mockDeletePrivateObject,
    mockCabinetRow,
    mockConfigRow,
    mockTermRows,
    mockOfficerAssignments,
    mockOfficerProfiles,
    mockPaymentRows,
    mockInsertedTxRows,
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

vi.mock("@/lib/server/r2", async () => {
  const actual = await vi.importActual<typeof import("@/lib/server/r2")>("@/lib/server/r2");
  return {
    ...actual,
    deletePrivateObject: mockDeletePrivateObject,
  };
});

vi.mock("@/lib/server/logging", () => ({
  recordAuditLog: vi.fn(async () => {}),
  recordActivityLog: vi.fn(async () => {}),
}));

import { GET as getDues, PUT as putDues } from "@/app/api/v1/finance/dues/route";
import { POST as upsertTerms } from "@/app/api/v1/finance/dues/terms/route";
import { POST as submitPayment } from "@/app/api/v1/finance/dues/payments/route";
import { PATCH as reviewPayment } from "@/app/api/v1/finance/dues/payments/[id]/route";

describe("Cabinet Dues (Kas Pengurus) API Flow", () => {
  const bendumAuth = {
    userId: "u-bendum",
    email: "bendum@telkom.ac.id",
    perms: computeServerPermissions({
      userId: "u-bendum",
      email: "bendum@telkom.ac.id",
      accountStatus: "active",
      cadreStatus: "verified",
      isSystemAdmin: false,
      activeCabinetId: "cab-1",
      assignments: [
        {
          base_role: "bendum",
          cabinet_id: "cab-1",
          position_title: "Bendahara Umum",
          status: "active",
        },
      ],
      projectManagers: [],
      serviceAssignments: [],
    }),
  };

  const staffAuth = {
    userId: "u-staff",
    email: "staff@telkom.ac.id",
    perms: computeServerPermissions({
      userId: "u-staff",
      email: "staff@telkom.ac.id",
      accountStatus: "active",
      cadreStatus: "verified",
      isSystemAdmin: false,
      activeCabinetId: "cab-1",
      assignments: [
        {
          base_role: "staff",
          cabinet_id: "cab-1",
          compartment_id: "comp-1",
          position_title: "Staff PSDM",
          status: "active",
        },
      ],
      projectManagers: [],
      serviceAssignments: [],
    }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockConfigRow.value = null;
    mockTermRows.value = [];
    mockPaymentRows.value = [];
    mockInsertedTxRows.length = 0;

    mockOfficerAssignments.value = [
      {
        cabinet_id: "cab-1",
        user_id: "u-staff",
        base_role: "staff",
        position_title: "Staff PSDM",
        status: "active",
      },
      {
        cabinet_id: "cab-1",
        user_id: "u-ketum",
        base_role: "ketum",
        position_title: "Ketua Umum",
        status: "active",
      },
      {
        cabinet_id: "cab-1",
        user_id: "u-bendum",
        base_role: "bendum",
        position_title: "Bendahara Umum",
        status: "active",
      },
    ];
    mockOfficerProfiles.value = [
      {
        id: "u-staff",
        name: "Budi Staff",
        email: "staff@telkom.ac.id",
        phone: "0811111111",
        account_status: "active",
      },
      {
        id: "u-ketum",
        name: "Andi Ketum",
        email: "ketum@telkom.ac.id",
        phone: "0822222222",
        account_status: "active",
      },
      {
        id: "u-bendum",
        name: "Siti Bendum",
        email: "bendum@telkom.ac.id",
        phone: "0833333333",
        account_status: "active",
      },
    ];
  });

  it("shows ALL cabinet officers sorted Ketum -> Staff immediately even before uploads, and enforces Bendum RBAC", async () => {
    mockAuth.value = staffAuth;
    const forbiddenPut = await putDues(
      new NextRequest("http://localhost:3000/api/v1/finance/dues", {
        method: "PUT",
        body: JSON.stringify({ payment_note: "Hacked" }),
      }),
    );
    expect(forbiddenPut.status).toBe(403);

    mockAuth.value = bendumAuth;
    const termsRes = await upsertTerms(
      new NextRequest("http://localhost:3000/api/v1/finance/dues/terms", {
        method: "POST",
        body: JSON.stringify({
          annual_amounts: {
            ketum: 600000,
            waketum: 600000,
            sekjen: 500000,
            sekum: 500000,
            bendum: 500000,
            kabid: 400000,
            kakom: 350000,
            staff: 300000,
          },
          terms: [
            {
              term_number: 1,
              title: "Termin 1",
              due_at: "2027-02-28T23:59:00+07:00",
              role_amounts: {
                ketum: 200000,
                waketum: 200000,
                sekjen: 200000,
                sekum: 200000,
                bendum: 200000,
                kabid: 150000,
                kakom: 120000,
                staff: 100000,
              },
            },
          ],
        }),
      }),
    );
    expect(termsRes.status).toBe(200);
    const termJson = (await termsRes.json()).data;
    const term1Id = termJson.terms[0].id;

    const listRes = await getDues(
      new NextRequest("http://localhost:3000/api/v1/finance/dues?mode=admin"),
    );
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()).data;
    const rows = listData.rows_by_term_id[term1Id];

    // ALL 3 officers present even with zero uploads, ranked Ketum -> Bendum -> Staff
    expect(rows).toHaveLength(3);
    expect(rows.map((r: { base_role: string }) => r.base_role)).toEqual([
      "ketum",
      "bendum",
      "staff",
    ]);
    expect(rows[0].effective_status).toBe("unpaid");
    expect(rows[0].payment).toBeNull();
  });

  it("handles overdue upload, reject with R2 proof cleanup + re-upload, and ACC auto-posting to Cabinet Cash Ledger", async () => {
    mockConfigRow.value = {
      id: "cfg-1",
      cabinet_id: "cab-1",
      annual_amounts: { ketum: 600000, staff: 300000 },
      qris_image_key: "finance/dues-qris/cab-1/qris.webp",
      payment_note: "BCA 1234",
      updated_at: new Date().toISOString(),
    };
    mockTermRows.value = [
      {
        id: "term-overdue",
        cabinet_id: "cab-1",
        term_number: 1,
        title: "Termin 1",
        due_at: "2020-01-01T23:59:00+07:00", // Past deadline
        role_amounts: { ketum: 200000, bendum: 200000, staff: 100000 },
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ];

    // 1. Staff uploads proof past deadline (still allowed, marked is_late: true)
    mockAuth.value = staffAuth;
    const submitRes = await submitPayment(
      new NextRequest("http://localhost:3000/api/v1/finance/dues/payments", {
        method: "POST",
        body: JSON.stringify({
          term_id: "term-overdue",
          proof_object_key: "dues/u-staff/bukti-1.webp",
          proof_file_name: "bukti-1.webp",
        }),
      }),
    );
    expect(submitRes.status).toBe(201);
    const submitData = (await submitRes.json()).data;
    expect(submitData.payment.status).toBe("pending_review");
    expect(submitData.payment.is_late).toBe(true);
    const paymentId = submitData.payment.id;

    // 2. Bendum rejects with reason -> proof key cleared & deletePrivateObject called
    mockAuth.value = bendumAuth;
    const rejectRes = await reviewPayment(
      new NextRequest(`http://localhost:3000/api/v1/finance/dues/payments/${paymentId}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "reject",
          rejection_reason: "Foto buram, silakan upload ulang bukti yang jelas.",
        }),
      }),
      { params: Promise.resolve({ id: paymentId }) },
    );
    expect(rejectRes.status).toBe(200);
    const rejData = (await rejectRes.json()).data;
    expect(rejData.payment.status).toBe("rejected");
    expect(rejData.payment.proof_object_key).toBeNull();
    expect(mockDeletePrivateObject).toHaveBeenCalledWith("dues/u-staff/bukti-1.webp");

    // 3. Staff re-uploads clear proof
    mockAuth.value = staffAuth;
    const resubmitRes = await submitPayment(
      new NextRequest("http://localhost:3000/api/v1/finance/dues/payments", {
        method: "POST",
        body: JSON.stringify({
          term_id: "term-overdue",
          proof_object_key: "dues/u-staff/bukti-2.webp",
          proof_file_name: "bukti-2.webp",
        }),
      }),
    );
    expect(resubmitRes.status).toBe(201);

    // 4. Bendum approves (ACC) -> posts Cabinet income in finance_transactions & updates summary
    mockAuth.value = bendumAuth;
    const approveRes = await reviewPayment(
      new NextRequest(`http://localhost:3000/api/v1/finance/dues/payments/${paymentId}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "approve" }),
      }),
      { params: Promise.resolve({ id: paymentId }) },
    );
    expect(approveRes.status).toBe(200);
    const appData = (await approveRes.json()).data;
    expect(appData.payment.status).toBe("approved");
    expect(mockInsertedTxRows).toHaveLength(1);
    expect(mockInsertedTxRows[0].wallet_scope).toBe("cabinet");
    expect(mockInsertedTxRows[0].type).toBe("income");
    expect(mockInsertedTxRows[0].amount).toBe(100000);
    expect(mockInsertedTxRows[0].proof_object_key).toBe("dues/u-staff/bukti-2.webp");
  });
});
