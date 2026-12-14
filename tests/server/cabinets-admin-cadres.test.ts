import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type TableDataMap = Record<string, unknown[] | unknown | null>;

interface RecordedMutation {
  op: "insert" | "update" | "upsert" | "delete";
  table: string;
  payload: unknown;
  filters: Array<{ op: string; col: string; val: unknown }>;
}

const {
  mockGetUser,
  mockCookies,
  mockAdminFrom,
  mockAdminRpc,
  mockAdminCreateUser,
  setTableData,
  setTableError,
  getTableRows,
  resetMockDb,
  recordedMutations,
  recordedRpcs,
} = vi.hoisted(() => {
  let tableData: TableDataMap = {};
  let tableErrors: Record<string, { message: string; code?: string } | null> = {};
  let autoIdSeq = 1;
  const recordedMutations: RecordedMutation[] = [];
  const recordedRpcs: Array<{ fn: string; args: unknown }> = [];

  const setTableData = (data: TableDataMap) => {
    tableData = {};
    for (const [k, v] of Object.entries(data)) {
      tableData[k] = Array.isArray(v)
        ? v.map((row) =>
            row && typeof row === "object"
              ? { ...(row as Record<string, unknown>) }
              : row,
          )
        : v;
    }
  };

  const setTableError = (
    table: string,
    err: { message: string; code?: string } | null,
  ) => {
    tableErrors[table] = err;
  };

  const getTableRows = (table: string): Record<string, unknown>[] => {
    const raw = tableData[table];
    if (Array.isArray(raw)) return raw as Record<string, unknown>[];
    return raw ? [raw as Record<string, unknown>] : [];
  };

  const resetMockDb = () => {
    tableData = {};
    tableErrors = {};
    autoIdSeq = 1;
    recordedMutations.length = 0;
    recordedRpcs.length = 0;
  };

  const mockGetUser = vi.fn();
  const mockCookies = vi.fn(async () => ({
    getAll: () => [],
    set: vi.fn(),
  }));

  const resolveColumnValue = (
    rec: Record<string, unknown>,
    col: string,
  ): unknown => {
    if (!col.includes(".")) {
      return rec[col];
    }
    const [rel, field] = col.split(".", 2);
    if (rel === "cabinets" && typeof rec.cabinet_id === "string") {
      const cab = getTableRows("cabinets").find((c) => c.id === rec.cabinet_id);
      return cab?.[field];
    }
    if (rel === "projects" && typeof rec.project_id === "string") {
      const proj = getTableRows("projects").find((p) => p.id === rec.project_id);
      return proj?.[field];
    }
    return rec[col];
  };

  const applyFilters = (
    rows: unknown[],
    filters: Array<{ op: string; col: string; val: unknown }>,
  ): unknown[] => {
    return rows.filter((row) => {
      if (!row || typeof row !== "object") return false;
      const rec = row as Record<string, unknown>;
      return filters.every((f) => {
        const val = resolveColumnValue(rec, f.col);
        switch (f.op) {
          case "eq":
            return val === f.val;
          case "neq":
            return val !== f.val;
          case "in":
            return Array.isArray(f.val) && f.val.includes(val);
          case "not_in":
            return Array.isArray(f.val) && !f.val.includes(val);
          case "ilike": {
            const pattern = String(f.val ?? "")
              .replace(/\\%/g, "%")
              .replace(/\\_/g, "_")
              .toLowerCase();
            return typeof val === "string" && val.toLowerCase() === pattern;
          }
          case "is":
            return val === f.val;
          default:
            return true;
        }
      });
    });
  };

  const mockAdminFrom = vi.fn((table: string) => {
    const filters: Array<{ op: string; col: string; val: unknown }> = [];
    let isSingle = false;
    let isMaybeSingle = false;
    let mutationOp: "insert" | "update" | "upsert" | "delete" | null = null;
    let mutationPayload: unknown = null;
    let upsertOnConflict: string | undefined;
    let limitCount: number | null = null;
    let orderCol: string | null = null;
    let orderAsc = true;

    const ensureRowDefaults = (item: Record<string, unknown>) => {
      const copy = { ...item };
      if (!copy.id && table !== "cabinet_policies") {
        copy.id = `${table}-gen-${autoIdSeq++}`;
      }
      if (!copy.created_at) {
        copy.created_at = new Date().toISOString();
      }
      if (!copy.updated_at) {
        copy.updated_at = new Date().toISOString();
      }
      return copy;
    };

    const execute = (): Promise<{
      data: unknown;
      error: { message: string; code?: string } | null;
    }> => {
      if (mutationOp) {
        recordedMutations.push({
          op: mutationOp,
          table,
          payload: mutationPayload,
          filters: [...filters],
        });
      }

      const err = tableErrors[table] ?? null;
      if (err) {
        return Promise.resolve({ data: null, error: err });
      }

      const rows = getTableRows(table);
      if (!Array.isArray(tableData[table])) {
        tableData[table] = rows;
      }

      if (mutationOp === "update") {
        const matched = applyFilters(rows, filters);
        const updatedRows = matched.map((row) => {
          Object.assign(
            row as Record<string, unknown>,
            mutationPayload as Record<string, unknown>,
          );
          return row;
        });
        const first = updatedRows[0] ?? null;
        return Promise.resolve({
          data: isSingle || isMaybeSingle ? first : updatedRows,
          error: null,
        });
      }

      if (mutationOp === "insert") {
        const items = Array.isArray(mutationPayload)
          ? mutationPayload
          : [mutationPayload];
        const inserted = items.map((it) =>
          ensureRowDefaults(it as Record<string, unknown>),
        );
        rows.push(...inserted);
        return Promise.resolve({
          data: isSingle || isMaybeSingle ? inserted[0] : inserted,
          error: null,
        });
      }

      if (mutationOp === "upsert") {
        const items = Array.isArray(mutationPayload)
          ? mutationPayload
          : [mutationPayload];
        const conflictCols = upsertOnConflict
          ? upsertOnConflict.split(",").map((c) => c.trim())
          : ["id"];
        const saved: Record<string, unknown>[] = [];
        for (const rawItem of items) {
          const item = rawItem as Record<string, unknown>;
          const existing = rows.find((r) =>
            conflictCols.every((c) => r[c] === item[c]),
          );
          if (existing) {
            Object.assign(existing, item, {
              updated_at: new Date().toISOString(),
            });
            saved.push(existing);
          } else {
            const created = ensureRowDefaults(item);
            rows.push(created);
            saved.push(created);
          }
        }
        return Promise.resolve({
          data: isSingle || isMaybeSingle ? saved[0] : saved,
          error: null,
        });
      }

      if (mutationOp === "delete") {
        const matched = applyFilters(rows, filters);
        const matchedSet = new Set(matched);
        tableData[table] = rows.filter((r) => !matchedSet.has(r));
        return Promise.resolve({
          data: isSingle || isMaybeSingle ? (matched[0] ?? null) : matched,
          error: null,
        });
      }

      let filtered = applyFilters(rows, filters);
      if (orderCol) {
        const col = orderCol;
        filtered = [...filtered].sort((a, b) => {
          const av = String((a as Record<string, unknown>)[col] ?? "");
          const bv = String((b as Record<string, unknown>)[col] ?? "");
          return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      if (limitCount !== null) {
        filtered = filtered.slice(0, limitCount);
      }
      if (isSingle || isMaybeSingle) {
        return Promise.resolve({ data: filtered[0] ?? null, error: null });
      }
      return Promise.resolve({ data: filtered, error: null });
    };

    const builder = {
      select: vi.fn((_cols?: string) => builder),
      insert: vi.fn((payload: unknown) => {
        mutationOp = "insert";
        mutationPayload = payload;
        return builder;
      }),
      update: vi.fn((payload: unknown) => {
        mutationOp = "update";
        mutationPayload = payload;
        return builder;
      }),
      upsert: vi.fn((payload: unknown, opts?: { onConflict?: string }) => {
        mutationOp = "upsert";
        mutationPayload = payload;
        upsertOnConflict = opts?.onConflict;
        return builder;
      }),
      delete: vi.fn(() => {
        mutationOp = "delete";
        return builder;
      }),
      eq: vi.fn((col: string, val: unknown) => {
        filters.push({ op: "eq", col, val });
        return builder;
      }),
      neq: vi.fn((col: string, val: unknown) => {
        filters.push({ op: "neq", col, val });
        return builder;
      }),
      in: vi.fn((col: string, val: unknown[]) => {
        filters.push({ op: "in", col, val });
        return builder;
      }),
      not: vi.fn((col: string, op: string, val: string) => {
        if (op === "in") {
          const items = val
            .replace(/^\(/, "")
            .replace(/\)$/, "")
            .split(",")
            .map((s) => s.trim().replace(/^"|"$/g, ""));
          filters.push({ op: "not_in", col, val: items });
        }
        return builder;
      }),
      ilike: vi.fn((col: string, val: string) => {
        filters.push({ op: "ilike", col, val });
        return builder;
      }),
      is: vi.fn((col: string, val: unknown) => {
        filters.push({ op: "is", col, val });
        return builder;
      }),
      order: vi.fn((col: string, opts?: { ascending?: boolean }) => {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return builder;
      }),
      limit: vi.fn((n: number) => {
        limitCount = n;
        return builder;
      }),
      single: vi.fn(() => {
        isSingle = true;
        return execute();
      }),
      maybeSingle: vi.fn(() => {
        isMaybeSingle = true;
        return execute();
      }),
      then: (
        onfulfilled?: ((value: { data: unknown; error: { message: string; code?: string } | null }) => unknown) | null,
        onrejected?: ((reason: unknown) => unknown) | null,
      ) => execute().then(onfulfilled, onrejected),
    };

    return builder;
  });

  const mockAdminRpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    if (fn === "get_permission_context") {
      return { data: null, error: { message: "Function not installed", code: "PGRST202" } };
    }
    recordedRpcs.push({ fn, args });
    if (fn === "archive_cabinet_cascade") {
      const cabId = String(args.p_cabinet_id);
      const actorId = String(args.p_actor_id);
      const cabinets = getTableRows("cabinets");
      const cab = cabinets.find((c) => c.id === cabId);
      if (!cab) {
        return { data: null, error: { message: "Cabinet not found", code: "P0002" } };
      }
      if (cab.status === "archived") {
        return { data: null, error: { message: "Cabinet is already archived", code: "23514" } };
      }
      const now = new Date().toISOString();
      cab.status = "archived";
      cab.archived_at = now;
      const assignments = getTableRows("cabinet_assignments");
      let endedCount = 0;
      for (const a of assignments) {
        if (a.cabinet_id === cabId && a.status === "active") {
          a.status = "ended";
          a.ended_at = now;
          endedCount += 1;
        }
      }
      return {
        data: {
          cabinet_id: cabId,
          status: "archived",
          archived_by: actorId,
          archived_at: now,
          ended_assignments_count: endedCount,
        },
        error: null,
      };
    }
    return { data: null, error: { message: `Unknown RPC: ${fn}` } };
  });

  const mockAdminCreateUser = vi.fn(async (opts: { email: string; user_metadata?: Record<string, unknown> }) => {
    const newId = `user-created-${autoIdSeq++}`;
    const profiles = getTableRows("profiles");
    if (!Array.isArray(tableData.profiles)) {
      tableData.profiles = profiles;
    }
    profiles.push({
      id: newId,
      name: String(opts.user_metadata?.name ?? "Pengguna"),
      email: opts.email,
      nim: opts.user_metadata?.nim ?? null,
      phone: opts.user_metadata?.phone ?? null,
      faculty_id: opts.user_metadata?.faculty_id ?? null,
      study_program_id: opts.user_metadata?.study_program_id ?? null,
      batch_year: opts.user_metadata?.batch_year ?? null,
      avatar_key: null,
      account_status: "active",
      cadre_status: "not_verified",
      cadre_level: null,
      member_id: null,
      is_system_admin: false,
      notif_in_app: true,
      notif_email: true,
      notif_event: true,
      two_factor_enabled: false,
      created_at: new Date().toISOString(),
    });
    return { data: { user: { id: newId, email: opts.email } }, error: null };
  });

  return {
    mockGetUser,
    mockCookies,
    mockAdminFrom,
    mockAdminRpc,
    mockAdminCreateUser,
    setTableData,
    setTableError,
    getTableRows,
    resetMockDb,
    recordedMutations,
    recordedRpcs,
  };
});

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
  })),
  createBrowserClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
  })),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    from: mockAdminFrom,
    rpc: mockAdminRpc,
    auth: {
      admin: {
        createUser: mockAdminCreateUser,
      },
    },
  })),
}));

vi.mock("next/headers", () => ({
  cookies: mockCookies,
}));

import { GET as listCabinetsHandler, POST as createCabinetHandler } from "@/app/api/v1/cabinets/route";
import { GET as getCabinetHandler, PATCH as patchCabinetHandler } from "@/app/api/v1/cabinets/[id]/route";
import { GET as getLeadershipHandler, PUT as putLeadershipHandler } from "@/app/api/v1/cabinets/[id]/leadership/route";
import { GET as listFieldsHandler, POST as createFieldHandler } from "@/app/api/v1/cabinets/[id]/fields/route";
import { PATCH as patchFieldHandler, DELETE as deleteFieldHandler } from "@/app/api/v1/cabinets/[id]/fields/[fieldId]/route";
import { GET as listCompartmentsHandler, POST as createCompartmentHandler } from "@/app/api/v1/cabinets/[id]/compartments/route";
import { PATCH as patchCompartmentHandler, DELETE as deleteCompartmentHandler } from "@/app/api/v1/cabinets/[id]/compartments/[compId]/route";
import { GET as listMasterPositionsHandler, POST as createMasterPositionHandler } from "@/app/api/v1/cabinets/[id]/master-positions/route";
import { PATCH as patchMasterPositionHandler, DELETE as deleteMasterPositionHandler } from "@/app/api/v1/cabinets/[id]/master-positions/[posId]/route";
import { GET as getServicesHandler, PUT as putServicesHandler } from "@/app/api/v1/cabinets/[id]/services/route";
import { GET as archiveReadinessHandler } from "@/app/api/v1/cabinets/[id]/archive-readiness/route";
import { POST as archiveCabinetHandler } from "@/app/api/v1/cabinets/[id]/archive/route";
import { GET as listAssignmentsHandler } from "@/app/api/v1/assignments/route";
import { POST as assignLeadershipHandler } from "@/app/api/v1/assignments/leadership/route";
import { POST as assignStaffHandler } from "@/app/api/v1/assignments/staff/route";
import { POST as endAssignmentHandler } from "@/app/api/v1/assignments/[id]/end/route";
import {
  GET as listSystemAdminsHandler,
  POST as grantSystemAdminHandler,
  DELETE as revokeSystemAdminHandler,
} from "@/app/api/v1/admin/system-admins/route";
import { PATCH as adminUpdateUserHandler } from "@/app/api/v1/admin/users/[id]/route";
import { GET as adminAuditHandler } from "@/app/api/v1/admin/audit/route";
import { GET as listCadresHandler, POST as createCadreHandler } from "@/app/api/v1/cadres/route";
import { GET as getCadreHandler, PATCH as patchCadreHandler } from "@/app/api/v1/cadres/[id]/route";
import { GET as cadreTrackRecordHandler } from "@/app/api/v1/cadres/[id]/track-record/route";
import { GET as listRegistryHandler, POST as importRegistryHandler } from "@/app/api/v1/cadres/registry/route";
import { POST as verifyCadreHandler } from "@/app/api/v1/cadres/[id]/verify/route";
import { POST as rejectCadreHandler } from "@/app/api/v1/cadres/[id]/reject/route";

function setAuthUser(userId: string, email = "user@hipmitelkom.org") {
  mockGetUser.mockResolvedValue({
    data: { user: { id: userId, email } },
    error: null,
  });
}

function seedBaseFixtures() {
  setTableData({
    faculties: [{ id: "fac-1", code: "FEB", name: "Fakultas Ekonomi dan Bisnis" }],
    study_programs: [{ id: "sp-1", faculty_id: "fac-1", code: "S1-MBTI", name: "S1 MBTI" }],
    cabinets: [
      {
        id: "cab-1",
        name: "ARTHAKARSA 2026/2027",
        period_label: "2026/2027",
        logo_key: "branding/cabinets/cab-1/logo.png",
        philosophy: "Filosofi awal",
        vision: "Visi awal",
        mission: ["Misi 1"],
        logo_mindmap_items: [],
        period_start: "2026-07-01",
        period_end: "2027-06-30",
        status: "active",
        archived_at: null,
      },
    ],
    cabinet_leadership_profiles: [
      {
        id: "lead-ketum",
        cabinet_id: "cab-1",
        profile_id: "user-ketum",
        leader_role: "ketum",
        display_name: "Reysa",
        role_title: "Ketua Umum",
        sub_role: "Mandataris Utama Muscab",
        tag: "KETUA UMUM",
        faculty_name: "FIT",
        study_program_name: "D4 SIKC",
        photo_key: "branding/leadership/ketum.png",
        is_full_body_photo: true,
        quote: "Berdaya",
        duties: ["Memimpin"],
        achievements: ["Juara"],
        official_email: "ketum@hipmitelkom.org",
        linkedin_url: "https://linkedin.com/in/ketum",
      },
    ],
    fields: [
      {
        id: "field-1",
        cabinet_id: "cab-1",
        code: "B-01",
        name: "Bidang 1 Kaderisasi",
        description: "Desc 1",
        mandate: "Mandate 1",
        focus_areas: ["Kaderisasi"],
        theme_color: "#5A1722",
        icon_key: null,
        sort_order: 1,
      },
      {
        id: "field-2",
        cabinet_id: "cab-1",
        code: "B-02",
        name: "Bidang 2 Ekonomi",
        description: "Desc 2",
        mandate: "Mandate 2",
        focus_areas: ["Ekonomi"],
        theme_color: "#7E2331",
        icon_key: null,
        sort_order: 2,
      },
    ],
    compartments: [
      {
        id: "comp-psdm",
        cabinet_id: "cab-1",
        field_id: "field-1",
        code: "K-01",
        name: "Kompartemen PSDM",
        description: "Kaderisasi",
        sort_order: 1,
      },
      {
        id: "comp-bisnis",
        cabinet_id: "cab-1",
        field_id: "field-2",
        code: "K-02",
        name: "Kompartemen Bisnis",
        description: "Bisnis",
        sort_order: 2,
      },
    ],
    master_positions: [
      { id: "pos-ketum", cabinet_id: "cab-1", title: "Ketua Umum", base_role: "ketum", level: "BPH", description: "" },
      { id: "pos-sekum", cabinet_id: "cab-1", title: "Sekretaris Umum", base_role: "sekum", level: "BPH", description: "" },
      { id: "pos-bendum", cabinet_id: "cab-1", title: "Bendahara Umum", base_role: "bendum", level: "BPH", description: "" },
      { id: "pos-kabid", cabinet_id: "cab-1", title: "Kepala Bidang", base_role: "kabid", level: "Bidang", description: "" },
      { id: "pos-kakom", cabinet_id: "cab-1", title: "Kepala Kompartemen", base_role: "kakom", level: "Kompartemen", description: "" },
      { id: "pos-staff", cabinet_id: "cab-1", title: "Staff Kompartemen", base_role: "staff", level: "Staff", description: "" },
    ],
    cabinet_service_assignments: [
      { id: "csa-1", cabinet_id: "cab-1", service_key: "cadres", compartment_id: "comp-psdm", updated_at: "2026-07-01T00:00:00Z" },
      { id: "csa-2", cabinet_id: "cab-1", service_key: "businesses", compartment_id: "comp-bisnis", updated_at: "2026-07-01T00:00:00Z" },
    ],
    cabinet_policies: [
      {
        cabinet_id: "cab-1",
        lpj_reviewer_scope: "both",
        ticket_reservation_ttl_sec: 180,
        updated_at: "2026-07-01T00:00:00Z",
      },
    ],
    profiles: [
      {
        id: "user-admin",
        name: "System Admin",
        email: "admin@hipmitelkom.org",
        nim: "1301200001",
        phone: "0811111111",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2022",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 3,
        member_id: "HIPMI-ADM-01",
        is_system_admin: true,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-admin-2",
        name: "System Admin 2",
        email: "admin2@hipmitelkom.org",
        nim: "1301200002",
        phone: "0811111112",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2022",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 3,
        member_id: "HIPMI-ADM-02",
        is_system_admin: true,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-ketum",
        name: "Reysa Ketum",
        email: "ketum@hipmitelkom.org",
        nim: "1301200010",
        phone: "0819999999",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2022",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 3,
        member_id: "HIPMI-KTM-10",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-bendum",
        name: "Bendum User",
        email: "bendum@hipmitelkom.org",
        nim: "1301200020",
        phone: "0812222222",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2023",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 2,
        member_id: "HIPMI-BND-20",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-kabid",
        name: "Kabid Satu",
        email: "kabid1@hipmitelkom.org",
        nim: "1301200030",
        phone: "0813333333",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2022",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 2,
        member_id: "HIPMI-KBD-30",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-kakom-psdm",
        name: "Kakom PSDM",
        email: "kakom.psdm@hipmitelkom.org",
        nim: "1301200040",
        phone: "0814444444",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2023",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 2,
        member_id: "HIPMI-KKM-40",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-kader",
        name: "Kader Verified",
        email: "kader@gmail.com",
        nim: "1301240050",
        phone: "0815555555",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2024",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 1,
        member_id: "HIPMI-KDR-50",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-maba",
        name: "Calon Kader",
        email: "maba@gmail.com",
        nim: "1301250099",
        phone: "0816666666",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2025",
        avatar_key: null,
        account_status: "active",
        cadre_status: "not_verified",
        cadre_level: null,
        member_id: null,
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-pending",
        name: "Pending Kader",
        email: "pending@gmail.com",
        nim: "1301250088",
        phone: "0817777777",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2025",
        avatar_key: null,
        account_status: "active",
        cadre_status: "pending_verification",
        cadre_level: null,
        member_id: null,
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-pm",
        name: "Pure Project Manager",
        email: "pm@gmail.com",
        nim: "1301240077",
        phone: "0818888888",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2024",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 1,
        member_id: "HIPMI-PM-77",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
    ],
    cabinet_assignments: [
      {
        id: "asg-ketum",
        user_id: "user-ketum",
        cabinet_id: "cab-1",
        master_position_id: "pos-ketum",
        base_role: "ketum",
        position_title: "Ketua Umum",
        field_id: null,
        compartment_id: null,
        assigned_by: "user-admin",
        sk_number: "SK-01",
        status: "active",
        started_at: "2026-07-01T00:00:00Z",
        ended_at: null,
      },
      {
        id: "asg-bendum",
        user_id: "user-bendum",
        cabinet_id: "cab-1",
        master_position_id: "pos-bendum",
        base_role: "bendum",
        position_title: "Bendahara Umum",
        field_id: null,
        compartment_id: null,
        assigned_by: "user-admin",
        sk_number: "SK-02",
        status: "active",
        started_at: "2026-07-01T00:00:00Z",
        ended_at: null,
      },
      {
        id: "asg-kabid",
        user_id: "user-kabid",
        cabinet_id: "cab-1",
        master_position_id: "pos-kabid",
        base_role: "kabid",
        position_title: "Kepala Bidang 1",
        field_id: "field-1",
        compartment_id: null,
        assigned_by: "user-admin",
        sk_number: "SK-03",
        status: "active",
        started_at: "2026-07-01T00:00:00Z",
        ended_at: null,
      },
      {
        id: "asg-kakom-psdm",
        user_id: "user-kakom-psdm",
        cabinet_id: "cab-1",
        master_position_id: "pos-kakom",
        base_role: "kakom",
        position_title: "Kepala Kompartemen PSDM",
        field_id: "field-1",
        compartment_id: "comp-psdm",
        assigned_by: "user-admin",
        sk_number: "SK-04",
        status: "active",
        started_at: "2026-07-01T00:00:00Z",
        ended_at: null,
      },
      {
        id: "asg-staff-bisnis",
        user_id: "user-kader",
        cabinet_id: "cab-1",
        master_position_id: "pos-staff",
        base_role: "staff",
        position_title: "Staff Kompartemen Bisnis",
        field_id: "field-2",
        compartment_id: "comp-bisnis",
        assigned_by: "user-admin",
        sk_number: null,
        status: "active",
        started_at: "2026-07-02T00:00:00Z",
        ended_at: null,
      },
    ],
    cadre_registry: [
      {
        id: "reg-1",
        nim: "1301250088",
        name: "Pending Kader",
        study_program: "S1 MBTI",
        batch_year: "2025",
        cohort_label: "DPO 2026",
        preset_member_id: "HIPMI-DPO-2026-0088",
        matched_profile_id: "user-pending",
        imported_by: "user-admin",
        imported_at: "2026-07-01T00:00:00Z",
      },
    ],
    projects: [
      {
        id: "proj-open",
        cabinet_id: "cab-1",
        field_id: "field-1",
        compartment_id: "comp-psdm",
        name: "DPO 2026",
        operational_status: "ongoing",
        publication_status: "published",
      },
    ],
    project_managers: [
      {
        id: "pm-1",
        project_id: "proj-open",
        user_id: "user-pm",
        assigned_by: "user-kakom-psdm",
        status: "active",
        assigned_at: "2026-07-05T00:00:00Z",
        ended_at: null,
      },
    ],
    project_roster: [
      {
        id: "ros-1",
        project_id: "proj-open",
        user_id: "user-kader",
        name: "Kader Verified",
        nim: "1301240050",
        role_title: "Panitia",
        access_level: "Member",
        is_cadre: true,
        status: "active",
        joined_at: "2026-07-10T00:00:00Z",
      },
    ],
    correspondence_requests: [
      {
        id: "corr-pending",
        cabinet_id: "cab-1",
        submitter_user_id: "user-kader",
        status: "submitted",
      },
    ],
    fund_requests: [
      {
        id: "fund-open",
        cabinet_id: "cab-1",
        submitter_user_id: "user-kader",
        status: "approved",
      },
    ],
    lpj_reports: [
      {
        id: "lpj-draft",
        cabinet_id: "cab-1",
        project_id: "proj-open",
        status: "draft",
      },
    ],
    issued_tickets: [
      {
        id: "tkt-1",
        reservation_id: "res-1",
        event_id: "evt-1",
        ticket_type_id: "tt-1",
        ticket_token: "TKT-001",
        participant_name: "Kader Verified",
        participant_nim: "1301240050",
        participant_email: "kader@gmail.com",
        is_checked_in: true,
      },
      {
        id: "tkt-guest-same-pii",
        reservation_id: "res-guest",
        event_id: "evt-1",
        ticket_type_id: "tt-1",
        ticket_token: "TKT-GUEST",
        participant_name: "Kader Verified",
        participant_nim: "1301240050",
        participant_email: "kader@gmail.com",
        is_checked_in: false,
      },
    ],
    ticket_reservations: [
      { id: "res-1", user_id: "user-kader" },
      {
        id: "res-guest",
        user_id: null,
        participant_nim: "1301240050",
        participant_email: "kader@gmail.com",
      },
    ],
    cadre_businesses: [
      {
        id: "biz-1",
        owner_user_id: "user-kader",
        name: "Kopi Kader",
        category: "FnB",
        review_status: "approved",
        publication_status: "published",
      },
    ],
    achievements: [
      {
        id: "ach-1",
        title: "Juara Bisnis",
        category: "Wirausaha",
        level: "Nasional",
        year: "2026",
        status: "published",
      },
    ],
    achievement_cadres: [
      {
        id: "ac-1",
        achievement_id: "ach-1",
        profile_id: "user-kader",
        cadre_name_snapshot: "Kader Verified",
      },
    ],
    activity_logs: [],
    notifications: [],
    audit_logs: [
      {
        id: "aud-1",
        actor_id: "user-admin",
        actor_name: "System Admin",
        action: "CREATE_CABINET",
        resource_type: "Cabinet",
        resource_id: "cab-1",
        before_state: null,
        after_state: { name: "ARTHAKARSA" },
        created_at: "2026-07-01T00:00:00Z",
      },
      {
        id: "aud-2",
        actor_id: "user-admin",
        actor_name: '=CMD("calc")',
        action: "+INJECT",
        resource_type: "User",
        resource_id: "@user-1",
        before_state: "-1+1",
        after_state: 'He said "hi"',
        created_at: "2026-07-02T00:00:00Z",
      },
    ],
  });
}

describe("Task 2 — Cabinets, Structure, Tiered Assignments, Admin & Cadres APIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMockDb();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    process.env.R2_ACCOUNT_ID = "acc";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_PUBLIC_BUCKET = "pub";
    process.env.R2_PRIVATE_BUCKET = "priv";
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://cdn.hipmitelkom.org";
    seedBaseFixtures();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Cabinets, Leadership (Ketum/Waketum), Structure, Services & Archive", () => {
    it("GET/POST /api/v1/cabinets returns list for auth users and enforces System Admin on create + default cabinet_policies", async () => {
      setAuthUser("user-ketum");
      const listRes = await listCabinetsHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets"),
      );
      expect(listRes.status).toBe(200);
      const listBody = await listRes.json();
      expect(listBody.data.cabinets).toHaveLength(1);

      const nonAdminCreate = await createCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets", {
          method: "POST",
          body: JSON.stringify({
            name: "KABINET BARU",
            period_label: "2027/2028",
            period_start: "2027-07-01",
            period_end: "2028-06-30",
            status: "archived",
          }),
        }),
      );
      expect(nonAdminCreate.status).toBe(403);

      setAuthUser("user-admin");
      const activeConflictRes = await createCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets", {
          method: "POST",
          body: JSON.stringify({
            name: "DOUBLE ACTIVE",
            period_label: "2027/2028",
            period_start: "2027-07-01",
            period_end: "2028-06-30",
            status: "active",
          }),
        }),
      );
      expect(activeConflictRes.status).toBe(409);

      const createRes = await createCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets", {
          method: "POST",
          body: JSON.stringify({
            name: "KABINET LAMA",
            period_label: "2025/2026",
            period_start: "2025-07-01",
            period_end: "2026-06-30",
            status: "archived",
            vision: "Visi lama",
            mission: ["Misi A"],
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const createdBody = await createRes.json();
      expect(createdBody.data.cabinet.name).toBe("KABINET LAMA");

      expect(
        recordedMutations.some(
          (m) => m.table === "cabinet_policies" && (m.op === "insert" || m.op === "upsert"),
        ),
      ).toBe(true);
      expect(
        recordedMutations.some((m) => m.table === "audit_logs" && m.op === "insert"),
      ).toBe(true);
    });

    it("GET/PATCH /api/v1/cabinets/[id] updates allowed cabinet metadata for Admin and rejects non-Admin", async () => {
      setAuthUser("user-kader");
      const denied = await patchCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1", {
          method: "PATCH",
          body: JSON.stringify({ name: "Hacked" }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(denied.status).toBe(403);

      setAuthUser("user-admin");
      const res = await patchCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1", {
          method: "PATCH",
          body: JSON.stringify({
            philosophy: "Filosofi diperbarui",
            mission: ["Misi Baru 1", "Misi Baru 2"],
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.cabinet.philosophy).toBe("Filosofi diperbarui");
      expect(body.data.cabinet.mission).toEqual(["Misi Baru 1", "Misi Baru 2"]);

      const getRes = await getCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(getRes.status).toBe(200);
    });

    it("PUT /api/v1/cabinets/[id]/leadership allows Admin (both), allows active Ketum for own role with instagram_url, and denies cross-role / non-leadership (403)", async () => {
      // Non-leadership (bendum) cannot update leadership -> 403
      setAuthUser("user-bendum");
      const bendumDeniedRes = await putLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership", {
          method: "PUT",
          body: JSON.stringify({
            leader_role: "ketum",
            display_name: "Budi",
            role_title: "Ketua Umum",
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(bendumDeniedRes.status).toBe(403);

      // Active Ketum CANNOT edit waketum -> 403
      setAuthUser("user-ketum");
      const deniedRes = await putLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership", {
          method: "PUT",
          body: JSON.stringify({
            leader_role: "waketum",
            display_name: "Budi",
            role_title: "Wakil Ketua Umum",
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(deniedRes.status).toBe(403);

      // Active Ketum CAN edit own ketum profile including Instagram link -> 200
      const selfKetumRes = await putLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership", {
          method: "PUT",
          body: JSON.stringify({
            leader_role: "ketum",
            display_name: "Reysa Self Updated",
            role_title: "Ketua Umum",
            instagram_url: "https://instagram.com/reysa.hipmi",
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(selfKetumRes.status).toBe(200);
      const selfKetumBody = await selfKetumRes.json();
      expect(selfKetumBody.data.profile.display_name).toBe("Reysa Self Updated");
      expect(selfKetumBody.data.profile.instagram_url).toBe("https://instagram.com/reysa.hipmi");

      setAuthUser("user-admin");
      const putRes = await putLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership", {
          method: "PUT",
          body: JSON.stringify({
            leader_role: "waketum",
            display_name: "Andi Waketum",
            role_title: "Wakil Ketua Umum",
            sub_role: "Operasional Internal",
            tag: "WAKETUM",
            faculty_name: "FEB",
            study_program_name: "S1 MBTI",
            photo_key: "branding/leadership/waketum.png",
            is_full_body_photo: true,
            quote: "Kolaborasi",
            duties: ["Koordinasi bidang"],
            achievements: ["Best Leader"],
            official_email: "waketum@hipmitelkom.org",
            linkedin_url: "https://linkedin.com/in/waketum",
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(putRes.status).toBe(200);
      const putBody = await putRes.json();
      expect(putBody.data.profile.leader_role).toBe("waketum");
      expect(putBody.data.profile.photo_url).toBe(
        "https://cdn.hipmitelkom.org/branding/leadership/waketum.png",
      );

      // Update existing ketum via upsert
      const updateKetumRes = await putLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership", {
          method: "PUT",
          body: JSON.stringify({
            leader_role: "ketum",
            display_name: "Reysa Updated",
            role_title: "Ketua Umum",
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(updateKetumRes.status).toBe(200);

      // Invalid role in leadership upsert -> 400
      const invalidRoleRes = await putLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership", {
          method: "PUT",
          body: JSON.stringify({
            leader_role: "sekum",
            display_name: "Nope",
            role_title: "Sekum",
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(invalidRoleRes.status).toBe(400);

      const getRes = await getLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(getRes.status).toBe(200);
      const getBody = await getRes.json();
      expect(getBody.data.ketum.display_name).toBe("Reysa Updated");
      expect(getBody.data.waketum.display_name).toBe("Andi Waketum");
    });

    it("Fields PATCH allows Admin full edit and Kabid ONLY description/mandate/focus_areas on own fieldId", async () => {
      // Kabid of field-1 updating description/mandate/focus_areas on field-1 -> 200
      setAuthUser("user-kabid");
      const ownOk = await patchFieldHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields/field-1", {
          method: "PATCH",
          body: JSON.stringify({
            description: "Updated by Kabid",
            mandate: "Mandat baru",
            focus_areas: ["Fokus A", "Fokus B"],
          }),
        }),
        { params: Promise.resolve({ id: "cab-1", fieldId: "field-1" }) },
      );
      expect(ownOk.status).toBe(200);
      const ownBody = await ownOk.json();
      expect(ownBody.data.field.description).toBe("Updated by Kabid");

      // Kabid trying to edit code/name on own field -> 403
      const kabidTamper = await patchFieldHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields/field-1", {
          method: "PATCH",
          body: JSON.stringify({ name: "Renamed Field" }),
        }),
        { params: Promise.resolve({ id: "cab-1", fieldId: "field-1" }) },
      );
      expect(kabidTamper.status).toBe(403);

      // Kabid trying to edit field-2 -> 403
      const otherField = await patchFieldHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields/field-2", {
          method: "PATCH",
          body: JSON.stringify({ description: "Cross-field tamper" }),
        }),
        { params: Promise.resolve({ id: "cab-1", fieldId: "field-2" }) },
      );
      expect(otherField.status).toBe(403);

      // Admin CRUD for fields, compartments, master-positions
      setAuthUser("user-admin");
      const createFieldRes = await createFieldHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields", {
          method: "POST",
          body: JSON.stringify({ code: "B-03", name: "Bidang 3", sort_order: 3 }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(createFieldRes.status).toBe(201);
      const newFieldId = (await createFieldRes.json()).data.field.id;

      const listFieldsRes = await listFieldsHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect((await listFieldsRes.json()).data.fields).toHaveLength(3);

      const createCompRes = await createCompartmentHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/compartments", {
          method: "POST",
          body: JSON.stringify({ field_id: newFieldId, code: "K-03", name: "Komp 3" }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(createCompRes.status).toBe(201);
      const newCompId = (await createCompRes.json()).data.compartment.id;

      const listCompRes = await listCompartmentsHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/compartments"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect((await listCompRes.json()).data.compartments).toHaveLength(3);

      const patchCompRes = await patchCompartmentHandler(
        new NextRequest(`http://localhost:3000/api/v1/cabinets/cab-1/compartments/${newCompId}`, {
          method: "PATCH",
          body: JSON.stringify({ name: "Komp 3 Edited" }),
        }),
        { params: Promise.resolve({ id: "cab-1", compId: newCompId }) },
      );
      expect(patchCompRes.status).toBe(200);

      const delCompRes = await deleteCompartmentHandler(
        new NextRequest(`http://localhost:3000/api/v1/cabinets/cab-1/compartments/${newCompId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: "cab-1", compId: newCompId }) },
      );
      expect(delCompRes.status).toBe(200);

      const delFieldRes = await deleteFieldHandler(
        new NextRequest(`http://localhost:3000/api/v1/cabinets/cab-1/fields/${newFieldId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: "cab-1", fieldId: newFieldId }) },
      );
      expect(delFieldRes.status).toBe(200);

      const createPosRes = await createMasterPositionHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/master-positions", {
          method: "POST",
          body: JSON.stringify({
            title: "Sekretaris Jenderal",
            base_role: "sekjen",
            level: "BPH",
            description: "Koordinator",
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(createPosRes.status).toBe(201);
      const newPosId = (await createPosRes.json()).data.position.id;

      const listPosRes = await listMasterPositionsHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/master-positions"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect((await listPosRes.json()).data.positions.length).toBeGreaterThanOrEqual(7);

      const patchPosRes = await patchMasterPositionHandler(
        new NextRequest(`http://localhost:3000/api/v1/cabinets/cab-1/master-positions/${newPosId}`, {
          method: "PATCH",
          body: JSON.stringify({ description: "Updated Sekjen" }),
        }),
        { params: Promise.resolve({ id: "cab-1", posId: newPosId }) },
      );
      expect(patchPosRes.status).toBe(200);

      const delPosRes = await deleteMasterPositionHandler(
        new NextRequest(`http://localhost:3000/api/v1/cabinets/cab-1/master-positions/${newPosId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: "cab-1", posId: newPosId }) },
      );
      expect(delPosRes.status).toBe(200);
    });

    it("Services & Archive: upserts 7 services + policy, reports archive-readiness counts, and calls archive_cabinet_cascade RPC", async () => {
      setAuthUser("user-admin");
      const putSvcRes = await putServicesHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/services", {
          method: "PUT",
          body: JSON.stringify({
            service_owners: {
              cadres: "comp-psdm",
              feedback: "comp-psdm",
              businesses: "comp-bisnis",
            },
            lpj_reviewer_scope: "sekum",
            ticket_reservation_ttl_sec: 240,
          }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(putSvcRes.status).toBe(200);
      const putSvcBody = await putSvcRes.json();
      expect(putSvcBody.data.lpj_reviewer_scope).toBe("sekum");
      expect(putSvcBody.data.ticket_reservation_ttl_sec).toBe(240);

      const getSvcRes = await getServicesHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/services"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect((await getSvcRes.json()).data.service_owners.feedback).toBe("comp-psdm");

      const readinessBlocked = await archiveReadinessHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/archive-readiness"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(readinessBlocked.status).toBe(200);
      const rBody = await readinessBlocked.json();
      expect(rBody.data).toMatchObject({
        open_projects_count: 1,
        pending_letters_count: 1,
        unsettled_funds_count: 1,
        pending_lpjs_count: 1,
        active_assignments_count: 5,
        canArchive: false,
      });

      // Missing / wrong confirmation -> 400 and RPC not invoked
      const missingConfirm = await archiveCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/archive", {
          method: "POST",
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(missingConfirm.status).toBe(400);
      expect(recordedRpcs).toHaveLength(0);

      // Confirmation provided while blockers remain -> 409 CABINET_ARCHIVE_BLOCKED and RPC not invoked
      const blockedArchive = await archiveCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/archive", {
          method: "POST",
          body: JSON.stringify({ confirmation: "ARSIPKAN" }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(blockedArchive.status).toBe(409);
      const blockedBody = await blockedArchive.json();
      expect(blockedBody.error.code).toBe("CABINET_ARCHIVE_BLOCKED");
      expect(recordedRpcs).toHaveLength(0);

      // Clear blockers and confirm canArchive becomes true
      setTableData({
        ...Object.fromEntries(
          [
            "faculties",
            "study_programs",
            "cabinets",
            "cabinet_leadership_profiles",
            "fields",
            "compartments",
            "master_positions",
            "cabinet_service_assignments",
            "cabinet_policies",
            "profiles",
            "cabinet_assignments",
            "audit_logs",
          ].map((k) => [k, getTableRows(k)]),
        ),
        projects: [{ id: "proj-open", cabinet_id: "cab-1", operational_status: "archived" }],
        correspondence_requests: [{ id: "corr-1", cabinet_id: "cab-1", status: "completed" }],
        fund_requests: [{ id: "fund-1", cabinet_id: "cab-1", status: "settled" }],
        lpj_reports: [{ id: "lpj-1", cabinet_id: "cab-1", status: "approved" }],
      });
      const readinessClear = await archiveReadinessHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/archive-readiness"),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect((await readinessClear.json()).data.canArchive).toBe(true);

      const archiveRes = await archiveCabinetHandler(
        new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/archive", {
          method: "POST",
          body: JSON.stringify({ confirmation: "ARSIPKAN" }),
        }),
        { params: Promise.resolve({ id: "cab-1" }) },
      );
      expect(archiveRes.status).toBe(200);
      expect(recordedRpcs).toContainEqual({
        fn: "archive_cabinet_cascade",
        args: { p_cabinet_id: "cab-1", p_actor_id: "user-admin" },
      });
      expect(getTableRows("cabinets")[0]?.status).toBe("archived");
      expect(
        getTableRows("cabinet_assignments").every((a) => a.status === "ended"),
      ).toBe(true);

      // Archived cabinet is strictly read-only across all cabinet/structure/services write routes -> 409 CABINET_ARCHIVED
      const archivedWriteChecks = await Promise.all([
        patchCabinetHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1", {
            method: "PATCH",
            body: JSON.stringify({ vision: "Edit after archive" }),
          }),
          { params: Promise.resolve({ id: "cab-1" }) },
        ),
        putLeadershipHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/leadership", {
            method: "PUT",
            body: JSON.stringify({
              leader_role: "ketum",
              display_name: "Edited",
              role_title: "Ketua Umum",
            }),
          }),
          { params: Promise.resolve({ id: "cab-1" }) },
        ),
        createFieldHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields", {
            method: "POST",
            body: JSON.stringify({ code: "B-99", name: "Blocked Field" }),
          }),
          { params: Promise.resolve({ id: "cab-1" }) },
        ),
        patchFieldHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields/field-1", {
            method: "PATCH",
            body: JSON.stringify({ description: "Blocked" }),
          }),
          { params: Promise.resolve({ id: "cab-1", fieldId: "field-1" }) },
        ),
        deleteFieldHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/fields/field-1", {
            method: "DELETE",
          }),
          { params: Promise.resolve({ id: "cab-1", fieldId: "field-1" }) },
        ),
        createCompartmentHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/compartments", {
            method: "POST",
            body: JSON.stringify({ field_id: "field-1", code: "K-99", name: "Blocked" }),
          }),
          { params: Promise.resolve({ id: "cab-1" }) },
        ),
        patchCompartmentHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/compartments/comp-psdm", {
            method: "PATCH",
            body: JSON.stringify({ name: "Blocked" }),
          }),
          { params: Promise.resolve({ id: "cab-1", compId: "comp-psdm" }) },
        ),
        deleteCompartmentHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/compartments/comp-psdm", {
            method: "DELETE",
          }),
          { params: Promise.resolve({ id: "cab-1", compId: "comp-psdm" }) },
        ),
        createMasterPositionHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/master-positions", {
            method: "POST",
            body: JSON.stringify({ title: "Blocked Pos", base_role: "staff", level: "Staff" }),
          }),
          { params: Promise.resolve({ id: "cab-1" }) },
        ),
        patchMasterPositionHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/master-positions/pos-ketum", {
            method: "PATCH",
            body: JSON.stringify({ description: "Blocked" }),
          }),
          { params: Promise.resolve({ id: "cab-1", posId: "pos-ketum" }) },
        ),
        deleteMasterPositionHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/master-positions/pos-ketum", {
            method: "DELETE",
          }),
          { params: Promise.resolve({ id: "cab-1", posId: "pos-ketum" }) },
        ),
        putServicesHandler(
          new NextRequest("http://localhost:3000/api/v1/cabinets/cab-1/services", {
            method: "PUT",
            body: JSON.stringify({ lpj_reviewer_scope: "both" }),
          }),
          { params: Promise.resolve({ id: "cab-1" }) },
        ),
      ]);

      for (const writeRes of archivedWriteChecks) {
        expect(writeRes.status).toBe(409);
        const wBody = await writeRes.json();
        expect(wBody.error.code).toBe("CABINET_ARCHIVED");
      }
    });
  });

  describe("Tiered Structural Assignments (/api/v1/assignments/*)", () => {
    it("POST /api/v1/assignments/leadership succeeds for Admin, returns 403 for Kakom, and enforces 409 ROLE_CONFLICT for Bendum/Sekum", async () => {
      // Kakom cannot assign leadership -> 403
      setAuthUser("user-kakom-psdm");
      const kakomAttempt = await assignLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/leadership", {
          method: "POST",
          body: JSON.stringify({
            cabinet_id: "cab-1",
            user_id: "user-kader",
            base_role: "sekum",
          }),
        }),
      );
      expect(kakomAttempt.status).toBe(403);

      // Admin assigning sekum to active bendum -> 409 ROLE_CONFLICT
      setAuthUser("user-admin");
      const conflictAttempt = await assignLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/leadership", {
          method: "POST",
          body: JSON.stringify({
            cabinet_id: "cab-1",
            user_id: "user-bendum",
            base_role: "sekum",
          }),
        }),
      );
      expect(conflictAttempt.status).toBe(409);
      const conflictBody = await conflictAttempt.json();
      expect(conflictBody.error.code).toBe("ROLE_CONFLICT");

      // Admin assigning sekum to verified kader -> 201 + audit + notification
      const okAttempt = await assignLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/leadership", {
          method: "POST",
          body: JSON.stringify({
            cabinet_id: "cab-1",
            user_id: "user-kader",
            base_role: "sekum",
            sk_number: "SK-999",
          }),
        }),
      );
      expect(okAttempt.status).toBe(201);
      const okBody = await okAttempt.json();
      expect(okBody.data.assignment.base_role).toBe("sekum");
      expect(
        recordedMutations.some((m) => m.table === "notifications" && m.op === "insert"),
      ).toBe(true);
      expect(
        recordedMutations.some((m) => m.table === "audit_logs" && m.op === "insert"),
      ).toBe(true);

      // Reverse Bendum/Sekum conflict: assigning bendum to user-kader (now active sekum) -> 409 ROLE_CONFLICT
      const reverseConflict = await assignLeadershipHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/leadership", {
          method: "POST",
          body: JSON.stringify({
            cabinet_id: "cab-1",
            user_id: "user-kader",
            base_role: "bendum",
          }),
        }),
      );
      expect(reverseConflict.status).toBe(409);
      expect((await reverseConflict.json()).error.code).toBe("ROLE_CONFLICT");
    });

    it("POST /api/v1/assignments/staff allows active Kakom in own compartment, denies other compartment (403) & unverified cadre (400)", async () => {
      setAuthUser("user-kakom-psdm");

      // Assigning to comp-bisnis (not owned by user-kakom-psdm) -> 403
      const wrongComp = await assignStaffHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/staff", {
          method: "POST",
          body: JSON.stringify({
            compartment_id: "comp-bisnis",
            user_id: "user-kader",
          }),
        }),
      );
      expect(wrongComp.status).toBe(403);

      // Admin (not Kakom of comp-psdm) -> 403
      setAuthUser("user-admin");
      const adminDenied = await assignStaffHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/staff", {
          method: "POST",
          body: JSON.stringify({
            compartment_id: "comp-psdm",
            user_id: "user-kader",
          }),
        }),
      );
      expect(adminDenied.status).toBe(403);

      // Kakom assigning unverified user -> 400
      setAuthUser("user-kakom-psdm");
      const unverifiedAttempt = await assignStaffHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/staff", {
          method: "POST",
          body: JSON.stringify({
            compartment_id: "comp-psdm",
            nim: "1301250099",
          }),
        }),
      );
      expect(unverifiedAttempt.status).toBe(400);

      // Kakom assigning verified cadre by NIM in own compartment -> 201
      const validStaffRes = await assignStaffHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/staff", {
          method: "POST",
          body: JSON.stringify({
            compartment_id: "comp-psdm",
            nim: "1301240050",
          }),
        }),
      );
      expect(validStaffRes.status).toBe(201);
      const staffBody = await validStaffRes.json();
      expect(staffBody.data.assignment.base_role).toBe("staff");
      expect(staffBody.data.assignment.compartment_id).toBe("comp-psdm");
      expect(
        recordedMutations.some((m) => m.table === "activity_logs" && m.op === "insert"),
      ).toBe(true);
    });

    it("POST /api/v1/assignments/[id]/end & GET /api/v1/assignments enforce tiered ownership", async () => {
      // Kakom cannot end staff in comp-bisnis -> 403
      setAuthUser("user-kakom-psdm");
      const kakomWrongComp = await endAssignmentHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/asg-staff-bisnis/end", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "asg-staff-bisnis" }) },
      );
      expect(kakomWrongComp.status).toBe(403);

      // Admin cannot end staff directly -> 403
      setAuthUser("user-admin");
      const adminEndStaff = await endAssignmentHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/asg-staff-bisnis/end", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "asg-staff-bisnis" }) },
      );
      expect(adminEndStaff.status).toBe(403);

      // Admin CAN end leadership (asg-bendum) -> 200
      const adminEndLead = await endAssignmentHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/asg-bendum/end", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "asg-bendum" }) },
      );
      expect(adminEndLead.status).toBe(200);
      expect((await adminEndLead.json()).data.assignment.status).toBe("ended");

      // Kakom creates staff in comp-psdm and ends it -> 200
      setAuthUser("user-kakom-psdm");
      const createStaffRes = await assignStaffHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments/staff", {
          method: "POST",
          body: JSON.stringify({ compartment_id: "comp-psdm", user_id: "user-kader" }),
        }),
      );
      const createdId = (await createStaffRes.json()).data.assignment.id;

      const kakomEndOwnStaff = await endAssignmentHandler(
        new NextRequest(`http://localhost:3000/api/v1/assignments/${createdId}/end`, {
          method: "POST",
        }),
        { params: Promise.resolve({ id: createdId }) },
      );
      expect(kakomEndOwnStaff.status).toBe(200);
      expect((await kakomEndOwnStaff.json()).data.assignment.status).toBe("ended");

      // GET /api/v1/assignments scoped by cabinet_id & status
      const listRes = await listAssignmentsHandler(
        new NextRequest("http://localhost:3000/api/v1/assignments?cabinet_id=cab-1&status=active"),
      );
      expect(listRes.status).toBe(200);
      expect(
        (await listRes.json()).data.assignments.every(
          (a: { status: string }) => a.status === "active",
        ),
      ).toBe(true);
    });
  });

  describe("System Admins, Users & Audit (/api/v1/admin/*)", () => {
    it("DELETE /api/v1/admin/system-admins enforces anti-self-revoke (400) & revokes other admin", async () => {
      setAuthUser("user-ketum");
      const deniedGet = await listSystemAdminsHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/system-admins"),
      );
      expect(deniedGet.status).toBe(403);

      setAuthUser("user-admin");
      const selfRevokeRes = await revokeSystemAdminHandler(
        new NextRequest(
          "http://localhost:3000/api/v1/admin/system-admins?user_id=user-admin",
          { method: "DELETE" },
        ),
      );
      expect(selfRevokeRes.status).toBe(400);
      expect((await selfRevokeRes.json()).error.code).toBe("SELF_REVOKE_FORBIDDEN");

      // Grant admin to user-ketum
      const grantRes = await grantSystemAdminHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/system-admins", {
          method: "POST",
          body: JSON.stringify({ user_id: "user-ketum" }),
        }),
      );
      expect(grantRes.status).toBe(200);
      expect((await grantRes.json()).data.user.is_system_admin).toBe(true);

      // Revoke user-admin-2 via JSON body
      const revokeOther = await revokeSystemAdminHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/system-admins", {
          method: "DELETE",
          body: JSON.stringify({ user_id: "user-admin-2" }),
        }),
      );
      expect(revokeOther.status).toBe(200);
      expect((await revokeOther.json()).data.revoked).toBe(true);
    });

    it("PATCH /api/v1/admin/users/[id] enforces anti-self-suspend and Admin NIM uniqueness check (409)", async () => {
      setAuthUser("user-admin");
      const selfSuspend = await adminUpdateUserHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/users/user-admin", {
          method: "PATCH",
          body: JSON.stringify({ account_status: "suspended" }),
        }),
        { params: Promise.resolve({ id: "user-admin" }) },
      );
      expect(selfSuspend.status).toBe(400);
      expect((await selfSuspend.json()).error.code).toBe("SELF_SUSPEND_FORBIDDEN");

      const dupNim = await adminUpdateUserHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/users/user-maba", {
          method: "PATCH",
          body: JSON.stringify({ nim: "1301240050" }),
        }),
        { params: Promise.resolve({ id: "user-maba" }) },
      );
      expect(dupNim.status).toBe(409);
      expect((await dupNim.json()).error.code).toBe("NIM_ALREADY_EXISTS");

      const validPatch = await adminUpdateUserHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/users/user-maba", {
          method: "PATCH",
          body: JSON.stringify({ nim: "1301259999", account_status: "inactive" }),
        }),
        { params: Promise.resolve({ id: "user-maba" }) },
      );
      expect(validPatch.status).toBe(200);
      expect((await validPatch.json()).data.user.nim).toBe("1301259999");
    });

    it("GET /api/v1/admin/audit?format=csv denies non-Admin (403) and returns escaped + formula-neutralized CSV for Admin", async () => {
      setAuthUser("user-ketum");
      const deniedRes = await adminAuditHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/audit?format=csv"),
      );
      expect(deniedRes.status).toBe(403);

      setAuthUser("user-admin");
      const jsonRes = await adminAuditHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/audit?resource_type=Cabinet"),
      );
      expect(jsonRes.status).toBe(200);
      expect((await jsonRes.json()).data.logs).toHaveLength(1);

      const csvRes = await adminAuditHandler(
        new NextRequest("http://localhost:3000/api/v1/admin/audit?format=csv"),
      );
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers.get("content-type")).toBe("text/csv; charset=utf-8");
      const csvText = await csvRes.text();
      expect(csvText).toContain('"\'=CMD(""calc"")"');
      expect(csvText).toContain('"\'+INJECT"');
      expect(csvText).toContain('"\'@user-1"');
      expect(csvText).toContain('"\'-1+1"');
      expect(csvText).toContain('"He said ""hi"""');
    });
  });

  describe("Cadre Directory, NIM Registry & Verification (/api/v1/cadres/*)", () => {
    it("POST /api/v1/cadres/registry imports NIMs, auto-verifies active matching profiles with e-KTA (Option B), and validates strict duplicates", async () => {
      // Plain kader cannot access registry -> 403
      setAuthUser("user-maba");
      const denied = await listRegistryHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/registry"),
      );
      expect(denied.status).toBe(403);

      // Kakom PSDM owns 'cadres' special service -> allowed!
      setAuthUser("user-kakom-psdm");
      const importRes = await importRegistryHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/registry", {
          method: "POST",
          body: JSON.stringify({
            entries: [
              {
                nim: "1301250099",
                name: "Calon Kader",
                study_program: "S1 MBTI",
                batch_year: "2025",
                cohort_label: "DPO 2026",
                preset_member_id: "HIPMI-DPO-2026-0099",
              },
            ],
          }),
        }),
      );
      expect(importRes.status).toBe(201);
      const importBody = await importRes.json();
      expect(importBody.data.autoVerifiedCount).toBe(1);

      const mabaProfile = getTableRows("profiles").find((p) => p.id === "user-maba");
      expect(mabaProfile?.cadre_status).toBe("verified");
      expect(mabaProfile?.member_id).toBe("HIPMI-DPO-2026-0099");

      const regRow = getTableRows("cadre_registry").find((r) => r.nim === "1301250099");
      expect(regRow?.matched_profile_id).toBe("user-maba");

      // NIM-only strict duplicate check catches DB duplicate + in-batch duplicate
      const dupRes = await importRegistryHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/registry", {
          method: "POST",
          body: JSON.stringify({
            nims: ["1301250099", "1301260001", "1301260001"],
            strictDuplicateCheck: true,
          }),
        }),
      );
      expect(dupRes.status).toBe(200);
      const dupBody = await dupRes.json();
      expect(dupBody.data.saved).toBe(false);
      expect(dupBody.data.validation.issueCount).toBe(2);
      expect(dupBody.data.validation.issues.map((i: { reason: string }) => i.reason)).toEqual([
        "already_in_database",
        "in_batch_duplicate",
      ]);

      // After removing duplicates, NIM-only batch saves cleanly
      const cleanRes = await importRegistryHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/registry", {
          method: "POST",
          body: JSON.stringify({
            nims: ["1301260001", "1301260002"],
            strictDuplicateCheck: true,
          }),
        }),
      );
      expect(cleanRes.status).toBe(201);
      const cleanBody = await cleanRes.json();
      expect(cleanBody.data.saved).toBe(true);
      expect(cleanBody.data.entries).toHaveLength(2);

      // Matching a verification_pending user also auto-verifies cadre_status directly (no pending_verification staging)
      const profiles = getTableRows("profiles");
      profiles.push({
        id: "user-email-pending",
        name: "Email Pending User",
        email: "email-pending@gmail.com",
        nim: "1301260099",
        phone: "0819999999",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2026",
        avatar_key: null,
        account_status: "verification_pending",
        cadre_status: "not_verified",
        cadre_level: null,
        member_id: null,
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      });
      const directVerifyRes = await importRegistryHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/registry", {
          method: "POST",
          body: JSON.stringify({
            nims: ["1301260099"],
            strictDuplicateCheck: true,
          }),
        }),
      );
      expect(directVerifyRes.status).toBe(201);
      const directBody = await directVerifyRes.json();
      expect(directBody.data.autoVerifiedCount).toBe(1);
      expect(directBody.data.flaggedPendingCount).toBe(0);
      const syncedEmailPending = getTableRows("profiles").find((p) => p.id === "user-email-pending");
      expect(syncedEmailPending?.cadre_status).toBe("verified");
      expect(syncedEmailPending?.member_id).toBeTruthy();
    });

    it("POST /api/v1/cadres/[id]/verify generates unique e-KTA member_id & sets verified; reject keeps profiles.nim intact", async () => {
      setAuthUser("user-kakom-psdm");

      // Verify user-pending (has preset_member_id in cadre_registry)
      const verifyPresetRes = await verifyCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-pending/verify", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "user-pending" }) },
      );
      expect(verifyPresetRes.status).toBe(200);
      const presetBody = await verifyPresetRes.json();
      expect(presetBody.data.cadre.cadre_status).toBe("verified");
      expect(presetBody.data.cadre.cadre_level).toBe("1");
      expect(presetBody.data.member_id).toBe("HIPMI-DPO-2026-0088");

      // Verify user-maba without preset_member_id -> generates HIPMI-TU-<YYYY>-<NIM>
      setTableData({
        ...Object.fromEntries(
          [
            "faculties",
            "study_programs",
            "cabinets",
            "fields",
            "compartments",
            "cabinet_service_assignments",
            "cabinet_policies",
            "cabinet_assignments",
            "profiles",
          ].map((k) => [k, getTableRows(k)]),
        ),
        cadre_registry: [],
        notifications: [],
        activity_logs: [],
        audit_logs: [],
      });

      const verifyGeneratedRes = await verifyCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-maba/verify", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "user-maba" }) },
      );
      expect(verifyGeneratedRes.status).toBe(200);
      const genBody = await verifyGeneratedRes.json();
      const year = new Date().getUTCFullYear();
      expect(genBody.data.member_id).toBe(`HIPMI-TU-${year}-1301250099`);

      // Reject preserves profiles.nim intact!
      const rejectRes = await rejectCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-maba/reject", {
          method: "POST",
          body: JSON.stringify({ reason: "Data DPO tidak cocok" }),
        }),
        { params: Promise.resolve({ id: "user-maba" }) },
      );
      expect(rejectRes.status).toBe(200);
      const rejectBody = await rejectRes.json();
      expect(rejectBody.data.cadre.cadre_status).toBe("rejected");
      expect(rejectBody.data.cadre.nim).toBe("1301250099");
    });

    it("Cadres CRUD, PATCH field guard for non-SystemAdmin, and 7-tab track-record work cleanly", async () => {
      setAuthUser("user-kakom-psdm");

      const listRes = await listCadresHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres"),
      );
      expect(listRes.status).toBe(200);
      expect((await listRes.json()).data.cadres.length).toBeGreaterThan(0);

      // PSDM Kakom cannot mutate nim / account_status / is_system_admin via PATCH /cadres/[id]
      const tamperNim = await patchCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader", {
          method: "PATCH",
          body: JSON.stringify({ nim: "9999999999" }),
        }),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(tamperNim.status).toBe(403);

      const tamperAdminFlag = await patchCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader", {
          method: "PATCH",
          body: JSON.stringify({ is_system_admin: true }),
        }),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(tamperAdminFlag.status).toBe(403);

      // Single-entry registry upsert (case-insensitive NIM update)
      const singleRegRes = await importRegistryHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/registry", {
          method: "POST",
          body: JSON.stringify({
            nim: "1301250088",
            name: "Pending Kader Updated",
            cohort_label: "DPO 2026 Batch 2",
          }),
        }),
      );
      expect(singleRegRes.status).toBe(201);
      expect((await singleRegRes.json()).data.entries[0]?.name).toBe(
        "Pending Kader Updated",
      );

      const okLevelPatch = await patchCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader", {
          method: "PATCH",
          body: JSON.stringify({ cadre_level: 2, notes: "Lulus Diklat" }),
        }),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(okLevelPatch.status).toBe(200);
      expect((await okLevelPatch.json()).data.cadre.cadre_level).toBe("2");

      const getRes = await getCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(getRes.status).toBe(200);

      const trackRes = await cadreTrackRecordHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader/track-record"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(trackRes.status).toBe(200);
      const trackBody = await trackRes.json();
      expect(trackBody.data.profile.id).toBe("user-kader");
      expect(trackBody.data.cabinet_assignments).toHaveLength(1);
      expect(trackBody.data.project_roster).toHaveLength(1);
      expect(trackBody.data.issued_tickets).toHaveLength(1);
      expect(trackBody.data.issued_tickets[0]).not.toHaveProperty("ticket_token");
      expect(trackBody.data.issued_tickets[0]).not.toHaveProperty("participant_email");
      expect(trackBody.data.cadre_businesses).toHaveLength(1);
      expect(trackBody.data.achievements).toHaveLength(1);
      expect(trackBody.data.summary).toMatchObject({
        correspondence_submitted_count: 1,
        fund_requests_submitted_count: 1,
      });

      const createCadreRes = await createCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres", {
          method: "POST",
          body: JSON.stringify({
            name: "Kader Baru",
            email: "kader.baru@gmail.com",
            nim: "1301250777",
            cadre_status: "verified",
          }),
        }),
      );
      expect(createCadreRes.status).toBe(201);
      const createdCadre = (await createCadreRes.json()).data.cadre;
      expect(createdCadre.cadre_status).toBe("verified");
      expect(createdCadre.member_id).toContain("1301250777");
    });

    it("blocks Pure Project Manager from reading cadre directory & cross-user PII and propagates track-record DB errors", async () => {
      setAuthUser("user-pm");

      const pmListRes = await listCadresHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres"),
      );
      expect(pmListRes.status).toBe(403);

      const pmDetailRes = await getCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(pmDetailRes.status).toBe(403);

      const pmOtherTrackRes = await cadreTrackRecordHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader/track-record"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(pmOtherTrackRes.status).toBe(403);

      // Own track-record remains accessible to self
      const pmOwnTrackRes = await cadreTrackRecordHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-pm/track-record"),
        { params: Promise.resolve({ id: "user-pm" }) },
      );
      expect(pmOwnTrackRes.status).toBe(200);

      // Track-record surfaces DB errors on parallel queries instead of swallowing them
      setAuthUser("user-kakom-psdm");
      setTableError("correspondence_requests", { message: "correspondence lookup failed" });
      const parallelErrRes = await cadreTrackRecordHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader/track-record"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(parallelErrRes.status).toBe(500);

      // General structural roles cannot read another person's full profile or history.
      setTableError("correspondence_requests", null);
      setAuthUser("user-bendum");
      const bendumProfileRes = await getCadreHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(bendumProfileRes.status).toBe(403);
      const bendumTrackRes = await cadreTrackRecordHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader/track-record"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(bendumTrackRes.status).toBe(403);

      // Track-record surfaces DB errors on follow-up achievements query
      setTableError("achievements", { message: "achievements lookup failed" });
      setAuthUser("user-kakom-psdm");
      const followUpErrRes = await cadreTrackRecordHandler(
        new NextRequest("http://localhost:3000/api/v1/cadres/user-kader/track-record"),
        { params: Promise.resolve({ id: "user-kader" }) },
      );
      expect(followUpErrRes.status).toBe(500);
    });
  });
});
