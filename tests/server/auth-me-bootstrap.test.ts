import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeServerPermissions,
  type PermissionContextInput,
  type ServerPermissions,
} from "@/lib/server/permissions";

type TableDataMap = Record<string, unknown[] | unknown | null>;

interface RecordedMutation {
  op: "insert" | "update";
  table: string;
  payload: unknown;
  filters: Array<{ op: string; col: string; val: unknown }>;
}

interface RecordedQuery {
  table: string;
  selectCols: string;
  filters: Array<{ op: string; col: string; val: unknown }>;
}

const {
  mockGetUser,
  mockSignUp,
  mockGenerateLink,
  mockVerifyOtp,
  mockSendAccountVerificationEmail,
  mockSendPasswordResetEmail,
  mockSignInWithPassword,
  mockSignOut,
  mockResetPasswordForEmail,
  mockUpdateUser,
  mockExchangeCodeForSession,
  mockCookies,
  mockAdminFrom,
  setTableData,
  setTableError,
  resetMockDb,
  recordedMutations,
  recordedQueries,
} = vi.hoisted(() => {
  let tableData: TableDataMap = {};
  let tableErrors: Record<string, { message: string; code?: string } | null> = {};
  const recordedMutations: RecordedMutation[] = [];
  const recordedQueries: RecordedQuery[] = [];

  const setTableData = (data: TableDataMap) => {
    tableData = { ...data };
  };

  const setTableError = (
    table: string,
    err: { message: string; code?: string } | null,
  ) => {
    tableErrors[table] = err;
  };

  const resetMockDb = () => {
    tableData = {};
    tableErrors = {};
    recordedMutations.length = 0;
    recordedQueries.length = 0;
  };

  const mockGetUser = vi.fn();
  const mockSignUp = vi.fn();
  const mockGenerateLink = vi.fn();
  const mockVerifyOtp = vi.fn();
  const mockSendAccountVerificationEmail = vi.fn(async () => ({ messageId: "<verify@brevo>" }));
  const mockSendPasswordResetEmail = vi.fn(async () => ({ messageId: "<reset@brevo>" }));
  const mockSignInWithPassword = vi.fn();
  const mockSignOut = vi.fn();
  const mockResetPasswordForEmail = vi.fn();
  const mockUpdateUser = vi.fn();
  const mockExchangeCodeForSession = vi.fn();
  const mockCookies = vi.fn(async () => ({
    getAll: () => [],
    set: vi.fn(),
  }));

  const splitTopLevelOrClauses = (expr: string): string[] => {
    const clauses: string[] = [];
    let current = "";
    let depth = 0;
    for (const ch of expr) {
      if (ch === "(") depth += 1;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) {
        if (current.trim()) clauses.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    if (current.trim()) clauses.push(current.trim());
    return clauses;
  };

  const evalOrExpr = (rec: Record<string, unknown>, expr: string): boolean => {
    return splitTopLevelOrClauses(expr).some((clause) => {
      const firstDot = clause.indexOf(".");
      if (firstDot <= 0) return false;
      const col = clause.slice(0, firstDot);
      const rest = clause.slice(firstDot + 1);
      const secondDot = rest.indexOf(".");
      if (secondDot <= 0) return false;
      const op = rest.slice(0, secondDot);
      const rawVal = rest.slice(secondDot + 1);
      const colVal = rec[col];

      switch (op) {
        case "is":
          return rawVal === "null" ? colVal === null || colVal === undefined : false;
        case "eq":
          return String(colVal) === rawVal;
        case "in": {
          const inner = rawVal.replace(/^\(/, "").replace(/\)$/, "");
          const items = inner.split(",").map((s) => s.trim()).filter(Boolean);
          return items.includes(String(colVal));
        }
        case "ilike": {
          const pattern = rawVal.replace(/\\%/g, "%").replace(/\\_/g, "_").toLowerCase();
          return typeof colVal === "string" && colVal.toLowerCase() === pattern;
        }
        default:
          return false;
      }
    });
  };

  const applyFilters = (
    rows: unknown[],
    filters: Array<{ op: string; col: string; val: unknown }>,
  ): unknown[] => {
    return rows.filter((row) => {
      if (!row || typeof row !== "object") return false;
      const rec = row as Record<string, unknown>;
      return filters.every((f) => {
        if (f.op === "or") {
          return evalOrExpr(rec, String(f.val ?? ""));
        }
        const val = rec[f.col];
        switch (f.op) {
          case "eq":
            return val === f.val;
          case "neq":
            return val !== f.val;
          case "in":
            return Array.isArray(f.val) && f.val.includes(val);
          case "ilike": {
            const pattern = String(f.val ?? "").replace(/\\%/g, "%").replace(/\\_/g, "_").toLowerCase();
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
    let selectCols = "*";
    let isSingle = false;
    let isMaybeSingle = false;
    let mutationOp: "insert" | "update" | null = null;
    let mutationPayload: unknown = null;
    let limitCount: number | null = null;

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
      } else {
        recordedQueries.push({
          table,
          selectCols,
          filters: [...filters],
        });
      }

      const err = tableErrors[table] ?? null;
      if (err) {
        return Promise.resolve({ data: null, error: err });
      }

      const raw = tableData[table];
      if (mutationOp === "update") {
        const rows = Array.isArray(raw) ? raw : raw ? [raw] : [];
        const matched = applyFilters(rows, filters);
        const updatedRows = matched.map((row) => {
          if (typeof row === "object" && row !== null) {
            Object.assign(
              row as Record<string, unknown>,
              mutationPayload as Record<string, unknown>,
            );
          }
          return row;
        });
        const updated =
          updatedRows.length > 0 ? updatedRows[0] : mutationPayload;
        return Promise.resolve({
          data: isSingle || isMaybeSingle ? updated : updatedRows,
          error: null,
        });
      }

      if (mutationOp === "insert") {
        return Promise.resolve({
          data: isSingle || isMaybeSingle ? mutationPayload : [mutationPayload],
          error: null,
        });
      }

      if (Array.isArray(raw)) {
        let filtered = applyFilters(raw, filters);
        if (limitCount !== null) {
          filtered = filtered.slice(0, limitCount);
        }
        if (isSingle || isMaybeSingle) {
          return Promise.resolve({ data: filtered[0] ?? null, error: null });
        }
        return Promise.resolve({ data: filtered, error: null });
      }

      if (isSingle || isMaybeSingle) {
        return Promise.resolve({ data: raw ?? null, error: null });
      }
      return Promise.resolve({ data: raw ? [raw] : [], error: null });
    };

    const builder = {
      select: vi.fn((cols?: string) => {
        if (typeof cols === "string") selectCols = cols;
        return builder;
      }),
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
      ilike: vi.fn((col: string, val: string) => {
        filters.push({ op: "ilike", col, val });
        return builder;
      }),
      is: vi.fn((col: string, val: unknown) => {
        filters.push({ op: "is", col, val });
        return builder;
      }),
      or: vi.fn((expr: string) => {
        filters.push({ op: "or", col: "or", val: expr });
        return builder;
      }),
      order: vi.fn((_col: string, _opts?: Record<string, unknown>) => builder),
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

  return {
    mockGetUser,
    mockSignUp,
    mockGenerateLink,
    mockVerifyOtp,
    mockSendAccountVerificationEmail,
    mockSendPasswordResetEmail,
    mockSignInWithPassword,
    mockSignOut,
    mockResetPasswordForEmail,
    mockUpdateUser,
    mockExchangeCodeForSession,
    mockCookies,
    mockAdminFrom,
    setTableData,
    setTableError,
    resetMockDb,
    recordedMutations,
    recordedQueries,
  };
});

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
      signUp: mockSignUp,
      verifyOtp: mockVerifyOtp,
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
      resetPasswordForEmail: mockResetPasswordForEmail,
      updateUser: mockUpdateUser,
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
  })),
  createBrowserClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
  })),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    from: mockAdminFrom,
    rpc: vi.fn(() => Promise.resolve({ data: true, error: null })),
    auth: {
      admin: {
        generateLink: mockGenerateLink,
      },
    },
  })),
}));

vi.mock("@/lib/server/brevo", () => ({
  sendAccountVerificationEmail: mockSendAccountVerificationEmail,
  sendPasswordResetEmail: mockSendPasswordResetEmail,
}));

vi.mock("next/headers", () => ({
  cookies: mockCookies,
}));

import {
  createUserNotification,
  recordActivityLog,
  recordAuditLog,
} from "@/lib/server/logging";
import {
  buildAuthenticatedBootstrapPayload,
  buildPublicBootstrapPayload,
} from "@/lib/server/bootstrap";
import { POST as registerHandler } from "@/app/api/v1/auth/register/route";
import { POST as loginHandler } from "@/app/api/v1/auth/login/route";
import { POST as logoutHandler } from "@/app/api/v1/auth/logout/route";
import { POST as forgotPasswordHandler } from "@/app/api/v1/auth/forgot-password/route";
import { POST as resetPasswordHandler } from "@/app/api/v1/auth/reset-password/route";
import { GET as callbackHandler } from "@/app/api/v1/auth/callback/route";
import { GET as meHandler } from "@/app/api/v1/me/route";
import { PATCH as meProfileHandler } from "@/app/api/v1/me/profile/route";
import { PATCH as mePreferencesHandler } from "@/app/api/v1/me/preferences/route";
import { GET as meMembershipHandler } from "@/app/api/v1/me/membership/route";
import { GET as meBootstrapHandler } from "@/app/api/v1/me/bootstrap/route";
import { GET as publicBootstrapHandler } from "@/app/api/v1/public/bootstrap/route";

const SERVICE_ASSIGNMENTS: PermissionContextInput["serviceAssignments"] = [
  { cabinet_id: "cab-1", service_key: "cadres", compartment_id: "comp-psdm" },
  { cabinet_id: "cab-1", service_key: "feedback", compartment_id: "comp-psdm" },
  { cabinet_id: "cab-1", service_key: "achievements", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "medpart", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "articles", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "businesses", compartment_id: "comp-bisnis" },
  { cabinet_id: "cab-1", service_key: "companies", compartment_id: "comp-mitra" },
];

function makePerms(overrides: Partial<PermissionContextInput> = {}): ServerPermissions {
  return computeServerPermissions({
    userId: "user-kader",
    email: "kader@gmail.com",
    accountStatus: "active",
    cadreStatus: "verified",
    isSystemAdmin: false,
    activeCabinetId: "cab-1",
    assignments: [],
    projectManagers: [],
    serviceAssignments: SERVICE_ASSIGNMENTS,
    lpjReviewerScope: "both",
    ...overrides,
  });
}

function seedFixtureTables() {
  setTableData({
    faculties: [
      { id: "fac-1", code: "FEB", name: "Fakultas Ekonomi dan Bisnis", created_at: "2026-01-01T00:00:00Z" },
    ],
    study_programs: [
      { id: "sp-1", faculty_id: "fac-1", code: "S1-MBTI", name: "S1 MBTI", created_at: "2026-01-01T00:00:00Z" },
    ],
    cabinets: [
      {
        id: "cab-1",
        name: "ARTHAKARSA 2026/2027",
        period_label: "2026/2027",
        logo_key: "branding/cabinets/cab-1/logo.png",
        philosophy: "Artha Karsa",
        vision: "Visi",
        mission: ["Misi 1"],
        logo_mindmap_items: [{ id: "api", name: "Api", asset: "branding/cabinets/cab-1/api.png" }],
        period_start: "2026-07-01",
        period_end: "2027-06-30",
        status: "active",
        archived_at: null,
      },
    ],
    cabinet_leadership_profiles: [
      {
        id: "lead-1",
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
        quote: "Quote",
        duties: ["Tugas 1"],
        achievements: ["Prestasi 1"],
        official_email: "ketum@hipmitelkom.org",
        linkedin_url: "https://linkedin.com",
      },
    ],
    fields: [
      {
        id: "field-1",
        cabinet_id: "cab-1",
        code: "B-01",
        name: "Bidang 1",
        description: "Desc",
        mandate: "Mandate",
        focus_areas: ["Fokus 1"],
        theme_color: "#5A1722",
        icon_key: "branding/fields/b01.png",
        sort_order: 1,
      },
    ],
    compartments: [
      {
        id: "comp-psdm",
        cabinet_id: "cab-1",
        field_id: "field-1",
        code: "K-01",
        name: "Kompartemen Kaderisasi",
        description: "PSDM",
        sort_order: 1,
      },
      {
        id: "comp-mitra",
        cabinet_id: "cab-1",
        field_id: "field-1",
        code: "K-06",
        name: "Kompartemen Kemitraan",
        description: "Mitra",
        sort_order: 2,
      },
    ],
    master_positions: [
      {
        id: "pos-1",
        cabinet_id: "cab-1",
        title: "Bendahara Umum",
        base_role: "bendum",
        level: "BPH",
        description: "Keuangan",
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
        sk_number: "SK-001",
        status: "active",
        started_at: "2026-07-01T00:00:00Z",
        ended_at: null,
      },
      {
        id: "asg-bendum",
        user_id: "user-bendum",
        cabinet_id: "cab-1",
        master_position_id: "pos-1",
        base_role: "bendum",
        position_title: "Bendahara Umum",
        field_id: null,
        compartment_id: null,
        assigned_by: "user-admin",
        sk_number: "SK-002",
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
        sk_number: "SK-003",
        status: "active",
        started_at: "2026-07-01T00:00:00Z",
        ended_at: null,
      },
      {
        id: "asg-kakom",
        user_id: "user-kakom",
        cabinet_id: "cab-1",
        master_position_id: "pos-kakom",
        base_role: "kakom",
        position_title: "Kepala Kompartemen Kaderisasi",
        field_id: "field-1",
        compartment_id: "comp-psdm",
        assigned_by: "user-admin",
        sk_number: "SK-004",
        status: "active",
        started_at: "2026-07-01T00:00:00Z",
        ended_at: null,
      },
      {
        id: "asg-kader-old",
        user_id: "user-kader",
        cabinet_id: "cab-0",
        master_position_id: "pos-staff",
        base_role: "staff",
        position_title: "Staff Lama",
        field_id: "field-0",
        compartment_id: "comp-0",
        assigned_by: "user-admin",
        sk_number: "SK-OLD",
        status: "ended",
        started_at: "2025-07-01T00:00:00Z",
        ended_at: "2026-06-30T00:00:00Z",
      },
    ],
    cabinet_service_assignments: SERVICE_ASSIGNMENTS,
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
        phone: "081111111111",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2022",
        avatar_key: "avatars/user-admin/adm.webp",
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
        id: "user-bendum",
        name: "Bendum User",
        email: "bendum@hipmitelkom.org",
        nim: "1301200002",
        phone: "081222222222",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2023",
        avatar_key: "avatars/user-bendum/bnd.webp",
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 3,
        member_id: "HIPMI-BND-02",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-kader",
        name: "Kader Biasa",
        email: "kader@gmail.com",
        nim: "1301230003",
        phone: "081333333333",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2024",
        avatar_key: "avatars/user-kader/kdr.webp",
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 1,
        member_id: "HIPMI-KDR-03",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-ketum",
        name: "Reysa Ketum",
        email: "ketum.private@gmail.com",
        nim: "1301200010",
        phone: "081999999999",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2022",
        avatar_key: "avatars/user-ketum/ketum.webp",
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
        id: "user-kabid",
        name: "Kabid Satu",
        email: "kabid1@gmail.com",
        nim: "1301200020",
        phone: "081888888881",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2022",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 3,
        member_id: "HIPMI-KBD-20",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-kakom",
        name: "Kakom Satu",
        email: "kakom1@gmail.com",
        nim: "1301200021",
        phone: "081888888882",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2023",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 2,
        member_id: "HIPMI-KKM-21",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-pm",
        name: "PM Proker",
        email: "pm@gmail.com",
        nim: "1301230030",
        phone: "081777777771",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2024",
        avatar_key: null,
        account_status: "active",
        cadre_status: "verified",
        cadre_level: 1,
        member_id: "HIPMI-PM-30",
        is_system_admin: false,
        notif_in_app: true,
        notif_email: true,
        notif_event: true,
        two_factor_enabled: false,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-no-nim",
        name: "Mahasiswa Baru",
        email: "maba@gmail.com",
        nim: null,
        phone: "081666666661",
        faculty_id: "fac-1",
        study_program_id: "sp-1",
        batch_year: "2026",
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
    ],
    projects: [
      {
        id: "proj-pub",
        cabinet_id: "cab-1",
        field_id: "field-1",
        compartment_id: "comp-psdm",
        name: "HIPMI Expo",
        purpose: "Expo",
        description: "Public expo",
        start_date: "2026-08-01",
        main_event_date: "2026-10-10",
        target_date: "2026-10-15",
        hide_main_event_date_public: true,
        location: "Tel-U",
        logo_key: "projects/proj-pub/logo.webp",
        cover_key: "projects/covers/proj-pub/cover.webp",
        tag: "Flagship",
        operational_status: "ongoing",
        publication_status: "published",
        created_by: "user-ketum",
        closed_by: null,
        closed_at: null,
      },
      {
        id: "proj-secret",
        cabinet_id: "cab-1",
        field_id: "field-1",
        compartment_id: "comp-psdm",
        name: "Rapat Rahasia",
        purpose: "Internal",
        description: "Draft only",
        start_date: "2026-08-01",
        main_event_date: "2026-09-01",
        target_date: "2026-09-02",
        hide_main_event_date_public: false,
        location: "Ruang Rapat",
        logo_key: null,
        cover_key: null,
        tag: null,
        operational_status: "draft",
        publication_status: "unpublished",
        created_by: "user-ketum",
        closed_by: null,
        closed_at: null,
      },
    ],
    project_managers: [
      {
        id: "pm-1",
        project_id: "proj-pub",
        user_id: "user-pm",
        assigned_by: "user-ketum",
        status: "active",
        assigned_at: "2026-08-01T00:00:00Z",
        ended_at: null,
      },
    ],
    project_roster: [
      {
        id: "ros-kader",
        project_id: "proj-pub",
        user_id: "user-kader",
        name: "Kader Biasa",
        nim: "1301230003",
        role_title: "Staff Acara",
        access_level: "Member",
        is_cadre: true,
        status: "active",
        joined_at: "2026-08-02T00:00:00Z",
        ended_at: null,
      },
      {
        id: "ros-other",
        project_id: "proj-secret",
        user_id: "user-other",
        name: "Orang Lain",
        nim: "1301239999",
        role_title: "Bendahara Acara",
        access_level: "Member",
        is_cadre: true,
        status: "active",
        joined_at: "2026-08-02T00:00:00Z",
        ended_at: null,
      },
    ],
    project_progress_notes: [
      {
        id: "note-1",
        project_id: "proj-pub",
        author_id: "user-pm",
        stage: "Persiapan",
        achievements: "Venue booked",
        obstacles: "None",
        plans: "Promotion",
        created_at: "2026-08-05T00:00:00Z",
      },
      {
        id: "note-2",
        project_id: "proj-secret",
        author_id: "user-ketum",
        stage: "Internal",
        achievements: "Secret note",
        obstacles: "",
        plans: "",
        created_at: "2026-08-05T00:00:00Z",
      },
    ],
    project_tasks: [
      {
        id: "task-1",
        project_id: "proj-pub",
        title: "Book Hall",
        description: "Reserve",
        status: "Done",
        created_by: "user-pm",
        created_at: "2026-08-03T00:00:00Z",
        updated_at: "2026-08-04T00:00:00Z",
      },
    ],
    pleno_notes: [
      {
        id: "pleno-1",
        cabinet_id: "cab-1",
        compartment_id: "comp-psdm",
        calendar_event_id: null,
        title: "Pleno 1",
        meeting_date: "2026-08-10",
        leader_name: "Kakom PSDM",
        summary: "Rahasia pleno",
        decisions: ["Putusan 1"],
        follow_ups: ["TL 1"],
        deadline: "2026-08-20",
        created_by: "user-ketum",
        created_at: "2026-08-10T00:00:00Z",
      },
    ],
    calendar_events: [
      {
        id: "cal-pub",
        cabinet_id: "cab-1",
        title: "Grand Opening",
        category: "Event Formal",
        start_time: "2026-09-01T09:00:00Z",
        end_time: "2026-09-01T12:00:00Z",
        location: "GKU",
        description: "Public",
        visibility: "public",
        field_id: null,
        compartment_id: null,
        project_id: "proj-pub",
        owner_user_id: "user-ketum",
        created_at: "2026-08-01T00:00:00Z",
      },
      {
        id: "cal-priv",
        cabinet_id: "cab-1",
        title: "Rapat Internal BPH",
        category: "Rapat",
        start_time: "2026-09-02T09:00:00Z",
        end_time: "2026-09-02T12:00:00Z",
        location: "Sekretariat",
        description: "Internal",
        visibility: "internal",
        field_id: null,
        compartment_id: null,
        project_id: null,
        owner_user_id: "user-ketum",
        created_at: "2026-08-01T00:00:00Z",
      },
    ],
    events: [
      {
        id: "evt-pub",
        cabinet_id: "cab-1",
        project_id: "proj-pub",
        title: "HIPMI Summit",
        description: "Public event",
        organizer_unit: "PSDM",
        lead_organizer_user_id: "user-pm",
        poster_key: "events/evt-pub/poster.webp",
        qris_image_key: "events/evt-pub/qris.webp",
        category: "berbayar",
        schedule_start: "2026-10-10T08:00:00Z",
        schedule_end: "2026-10-10T16:00:00Z",
        location: "Auditori",
        public_terms: "Terms",
        visibility: "public",
        status: "published",
        has_certificate: true,
      },
      {
        id: "evt-int",
        cabinet_id: "cab-1",
        project_id: "proj-secret",
        title: "Internal Only Event",
        description: "Draft",
        organizer_unit: "BPH",
        lead_organizer_user_id: "user-ketum",
        poster_key: null,
        qris_image_key: null,
        category: "gratis",
        schedule_start: "2026-10-11T08:00:00Z",
        schedule_end: "2026-10-11T16:00:00Z",
        location: "Room",
        public_terms: "",
        visibility: "internal",
        status: "draft",
        has_certificate: false,
      },
    ],
    event_ticket_types: [
      {
        id: "tt-pub",
        event_id: "evt-pub",
        name: "Early Bird",
        description: "Tiket awal",
        price: 50000,
        quota_total: 100,
        quota_reserved: 2,
        quota_sold: 10,
        sales_start: "2026-09-01T00:00:00Z",
        sales_end: "2026-10-09T23:59:59Z",
        status: "open",
      },
      {
        id: "tt-pub-draft",
        event_id: "evt-pub",
        name: "Hidden VIP Draft",
        description: "Draft",
        price: 200000,
        quota_total: 10,
        quota_reserved: 0,
        quota_sold: 0,
        sales_start: "2026-09-01T00:00:00Z",
        sales_end: "2026-10-09T23:59:59Z",
        status: "draft",
      },
    ],
    ticket_reservations: [
      {
        id: "res-bendum",
        event_id: "evt-pub",
        ticket_type_id: "tt-pub",
        user_id: "user-bendum",
        participant_name: "Bendum User",
        participant_nim: "1301200002",
        participant_email: "bendum@hipmitelkom.org",
        participant_phone: "081222222222",
        participant_faculty: "FEB",
        participant_study_program: "S1 MBTI",
        amount: 50000,
        reservation_expires_at: "2026-09-10T00:03:00Z",
        proof_object_key: "tickets/evt-pub/bendum.jpg",
        proof_file_name: "bendum.jpg",
        payment_status: "paid",
        registration_status: "issued",
        created_at: "2026-09-10T00:00:00Z",
      },
      {
        id: "res-other",
        event_id: "evt-pub",
        ticket_type_id: "tt-pub",
        user_id: "user-other",
        participant_name: "Peserta Rahasia",
        participant_nim: "1301248888",
        participant_email: "peserta.rahasia@gmail.com",
        participant_phone: "089988887777",
        participant_faculty: "FIF",
        participant_study_program: "S1 IF",
        amount: 50000,
        reservation_expires_at: "2026-09-10T00:03:00Z",
        proof_object_key: "tickets/evt-pub/other.jpg",
        proof_file_name: "other.jpg",
        payment_status: "pending_verification",
        registration_status: "pending_verification",
        created_at: "2026-09-10T00:00:00Z",
      },
    ],
    issued_tickets: [
      {
        id: "tkt-bendum",
        reservation_id: "res-bendum",
        event_id: "evt-pub",
        ticket_type_id: "tt-pub",
        ticket_token: "EVT-111-AAA",
        participant_name: "Bendum User",
        participant_nim: "1301200002",
        participant_email: "bendum@hipmitelkom.org",
        issued_at: "2026-09-10T00:05:00Z",
        is_checked_in: false,
      },
      {
        id: "tkt-other",
        reservation_id: "res-other",
        event_id: "evt-pub",
        ticket_type_id: "tt-pub",
        ticket_token: "EVT-222-BBB",
        participant_name: "Peserta Rahasia",
        participant_nim: "1301248888",
        participant_email: "peserta.rahasia@gmail.com",
        issued_at: "2026-09-10T00:05:00Z",
        is_checked_in: false,
      },
    ],
    correspondence_requests: [
      {
        id: "corr-1",
        cabinet_id: "cab-1",
        project_id: "proj-pub",
        submitter_user_id: "user-kader",
        unit_name: "Panitia Expo",
        title: "Izin Tempat",
        destination_scope: "external",
        destination_target: "Ditmawa",
        event_name: "HIPMI Expo",
        routing: "Untuk Ditmawa",
        description: "Mohon izin",
        document_external_url: "https://docs.google.com/1",
        document_key: "correspondence/cab-1/surat.pdf",
        status: "submitted",
        ditmawa_status: "pending",
        created_at: "2026-08-10T00:00:00Z",
        updated_at: "2026-08-10T00:00:00Z",
      },
    ],
    correspondence_checklists: [],
    fund_requests: [
      {
        id: "fund-1",
        cabinet_id: "cab-1",
        project_id: "proj-pub",
        submitter_user_id: "user-kader",
        unit_name: "Panitia Expo",
        purpose: "Sewa Booth",
        requested_amount: 5000000,
        approved_amount: null,
        proposal_key: "finance/cab-1/rab.pdf",
        proposal_external_url: null,
        status: "submitted",
        created_at: "2026-08-11T00:00:00Z",
        updated_at: "2026-08-11T00:00:00Z",
      },
    ],
    fund_request_items: [],
    fund_disbursement_tranches: [],
    finance_transactions: [
      {
        id: "tx-1",
        cabinet_id: "cab-1",
        project_id: "proj-pub",
        tx_date: "2026-08-12",
        type: "expense",
        category: "Operasional",
        amount: 1000000,
        description: "DP Venue",
        source_account: "Kas Pusat",
        status: "posted",
        proof_object_key: "finance/cab-1/tx-1.jpg",
        recorded_by: "user-bendum",
      },
    ],
    documents: [
      {
        id: "doc-1",
        cabinet_id: "cab-1",
        project_id: "proj-pub",
        uploader_user_id: "user-pm",
        title: "Proposal Expo",
        category: "Proposal",
        current_version: 1,
        status: "active",
        created_at: "2026-08-12T00:00:00Z",
        updated_at: "2026-08-12T00:00:00Z",
      },
    ],
    document_versions: [
      {
        id: "docv-1",
        document_id: "doc-1",
        version_number: 1,
        file_object_key: "documents/cab-1/v1.pdf",
        external_url: null,
        change_notes: "Initial",
        uploaded_by: "user-pm",
        created_at: "2026-08-12T00:00:00Z",
      },
    ],
    lpj_reports: [
      {
        id: "lpj-1",
        cabinet_id: "cab-1",
        project_id: "proj-pub",
        submitter_user_id: "user-pm",
        title: "LPJ Expo",
        section_1_identity: "1",
        section_2_summary: "2",
        section_3_execution: "3",
        section_4_attendance: "4",
        section_5_finance: "5",
        section_6_documentation: "6",
        section_7_evaluation: "7",
        attachment_key: "lpj/cab-1/lpj.pdf",
        status: "submitted",
        created_at: "2026-10-20T00:00:00Z",
        updated_at: "2026-10-20T00:00:00Z",
      },
    ],
    cadre_businesses: [
      {
        id: "biz-pub",
        owner_user_id: "user-ketum",
        name: "EduTech Synergy",
        category: "Teknologi",
        description: "Publik",
        image_key: "businesses/biz-pub/logo.webp",
        products_services: ["SaaS"],
        contact_public: "0812345",
        social_links: [],
        review_status: "approved",
        publication_status: "published",
        reviewer_notes: "Internal review note",
        created_at: "2026-08-01T00:00:00Z",
      },
      {
        id: "biz-kader-draft",
        owner_user_id: "user-kader",
        name: "Kopi Kader",
        category: "F&B",
        description: "Milik kader",
        image_key: "businesses/biz-kader-draft/logo.webp",
        products_services: ["Kopi"],
        contact_public: "081999",
        social_links: [],
        review_status: "draft",
        publication_status: "unpublished",
        reviewer_notes: "Draft note",
        created_at: "2026-08-02T00:00:00Z",
      },
      {
        id: "biz-other-draft",
        owner_user_id: "user-bendum",
        name: "Rahasia Bendum",
        category: "Jasa",
        description: "Belum publish",
        image_key: null,
        products_services: [],
        contact_public: "",
        social_links: [],
        review_status: "in_review",
        publication_status: "unpublished",
        reviewer_notes: "Confidential",
        created_at: "2026-08-03T00:00:00Z",
      },
    ],
    company_partners: [
      {
        id: "comp-1",
        name: "PT Telkom Sponsor",
        category: "Sponsor",
        industry: "Telekomunikasi",
        official_contact: "corp@telkom.co.id",
        pic_private_name: "Bapak Budi Private",
        pic_private_contact: "081299990000",
        relation_status: "Aktif",
        created_by: "user-ketum",
        created_at: "2026-08-01T00:00:00Z",
      },
    ],
    partnership_histories: [
      {
        id: "ph-1",
        company_id: "comp-1",
        project_id: "proj-pub",
        project_name_snapshot: "HIPMI Expo",
        interaction_date: "2026-08-05",
        notes: "MoU signed",
      },
    ],
    articles: [
      {
        id: "art-pub",
        title: "Berita Publik",
        slug: "berita-publik",
        excerpt: "Ringkasan",
        body: "Isi",
        cover_key: "cms/articles/art-pub/cover.webp",
        category: "Berita",
        read_time_label: "3 menit",
        author_user_id: "user-ketum",
        author_name: "Medkom",
        status: "published",
        published_at: "2026-08-10T00:00:00Z",
        created_at: "2026-08-09T00:00:00Z",
      },
      {
        id: "art-draft",
        title: "Berita Draft",
        slug: "berita-draft",
        excerpt: "Draft",
        body: "Draft",
        cover_key: null,
        category: "Berita",
        read_time_label: "2 menit",
        author_user_id: "user-ketum",
        author_name: "Medkom",
        status: "draft",
        published_at: null,
        created_at: "2026-08-11T00:00:00Z",
      },
    ],
    achievements: [
      {
        id: "ach-pub",
        title: "Juara 1 Nasional",
        category: "Bisnis",
        level: "Nasional",
        year: "2026",
        description: "Menang",
        documentation_key: "achievements/ach-pub/cert.webp",
        status: "published",
        published_at: "2026-08-12T00:00:00Z",
      },
      {
        id: "ach-draft",
        title: "Draft Prestasi",
        category: "Bisnis",
        level: "Regional",
        year: "2026",
        description: "Draft",
        documentation_key: null,
        status: "draft",
        published_at: null,
      },
    ],
    achievement_cadres: [
      {
        id: "ac-1",
        achievement_id: "ach-pub",
        profile_id: "user-kader",
        cadre_name_snapshot: "Kader Biasa",
      },
    ],
    medpart_packages: [
      {
        id: "pkg-active",
        name: "Paket Reguler",
        type: "Berbayar",
        price: 150000,
        benefits: ["IG Story"],
        requirements: "Poster",
        qris_image_key: "cms/medpart/pkg-active/qris.webp",
        qris_note: "QRIS",
        is_active: true,
      },
      {
        id: "pkg-inactive",
        name: "Paket Arsip",
        type: "Gratis",
        price: 0,
        benefits: [],
        requirements: "",
        qris_image_key: null,
        qris_note: null,
        is_active: false,
      },
    ],
    medpart_submissions: [
      {
        id: "mp-1",
        tracking_code: "MP-001",
        applicant_name: "Pemohon",
        organization: "BEM",
        contact_email: "bem@example.com",
        contact_phone: "08123",
        event_name: "Event BEM",
        package_type: "Berbayar",
        package_name_snapshot: "Paket Reguler",
        amount: 150000,
        requested_publish_date: "2026-09-20",
        poster_object_key: "medpart/mp-1/poster.jpg",
        payment_proof_key: "medpart/mp-1/proof.jpg",
        status: "submitted",
        created_at: "2026-09-01T00:00:00Z",
      },
    ],
    feedback_submissions: [
      {
        id: "fb-1",
        receipt_code: "KS-001",
        category: "Aspirasi",
        title: "Masukan Rahasia",
        message: "Pesan sensitif",
        sender_name_optional: "Anonim",
        sender_contact_optional: "08111",
        status: "submitted",
        routed_compartment_id: null,
        routed_unit_label: null,
        followup_notes: null,
        created_at: "2026-09-01T00:00:00Z",
      },
    ],
    cms_site_settings: [
      { key: "homepage", payload: { introTitle: "HIPMI PT TELKOM" } },
    ],
    media_assets: [
      {
        id: "med-1",
        title: "Banner",
        object_key: "cms/library/banner.webp",
        tag: "hero",
        mime_type: "image/webp",
        size_bytes: 12000,
        uploaded_by: "user-ketum",
        created_at: "2026-08-01T00:00:00Z",
      },
    ],
    notifications: [
      {
        id: "notif-kader",
        user_id: "user-kader",
        category: "cadre",
        title: "Kader Aktif",
        message: "Selamat!",
        source_route: "/personal/keanggotaan",
        is_read: false,
        created_at: "2026-08-01T00:00:00Z",
      },
      {
        id: "notif-other",
        user_id: "user-bendum",
        category: "finance",
        title: "Private Bendum",
        message: "Secret",
        source_route: "/organization/finance",
        is_read: false,
        created_at: "2026-08-01T00:00:00Z",
      },
    ],
    activity_logs: [
      {
        id: "act-kader",
        actor_user_id: "user-kader",
        actor_name: "Kader Biasa",
        action: "memperbarui profil",
        target: "Profil",
        module: "Profil Saya",
        project_id: null,
        created_at: "2026-08-01T00:00:00Z",
      },
      {
        id: "act-bendum",
        actor_user_id: "user-bendum",
        actor_name: "Bendum User",
        action: "mencairkan dana",
        target: "RAB Expo",
        module: "Keuangan",
        project_id: "proj-pub",
        created_at: "2026-08-02T00:00:00Z",
      },
    ],
    audit_logs: [
      {
        id: "aud-1",
        actor_id: "user-admin",
        actor_name: "System Admin",
        action: "ASSIGN_ROLE",
        resource_type: "CabinetAssignment",
        resource_id: "asg-bendum",
        before_state: null,
        after_state: { role: "bendum" },
        created_at: "2026-08-01T00:00:00Z",
      },
    ],
    cadre_registry: [
      {
        id: "reg-1",
        nim: "1301230003",
        name: "Kader Biasa",
        study_program: "S1 MBTI",
        batch_year: "2024",
        cohort_label: "DPO 2024",
        preset_member_id: "HIPMI-KDR-03",
        matched_profile_id: "user-kader",
        imported_by: "user-admin",
        imported_at: "2026-07-01T00:00:00Z",
      },
    ],
  });
}

describe("Task 1 — Logging, Bootstrap SoD Isolation, Auth & Me APIs", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
      NEXT_PUBLIC_R2_PUBLIC_URL: "https://cdn.hipmitelkom.org",
      NEXT_PUBLIC_APP_URL: "https://hipmicentral.test",
    };
    vi.clearAllMocks();
    resetMockDb();
    seedFixtureTables();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("logging helpers (src/lib/server/logging.ts)", () => {
    it("recordAuditLog inserts into audit_logs and throws if Supabase returns an error", async () => {
      await recordAuditLog({
        actorId: "user-admin",
        actorName: "Admin",
        action: "UPDATE_PROFILE",
        resourceType: "Profile",
        resourceId: "user-1",
        beforeState: { name: "Old" },
        afterState: { name: "New" },
      });

      expect(recordedMutations).toHaveLength(1);
      expect(recordedMutations[0]).toMatchObject({
        op: "insert",
        table: "audit_logs",
        payload: {
          actor_id: "user-admin",
          actor_name: "Admin",
          action: "UPDATE_PROFILE",
          resource_type: "Profile",
          resource_id: "user-1",
          before_state: { name: "Old" },
          after_state: { name: "New" },
        },
      });

      setTableError("audit_logs", { message: "db write failed" });
      await expect(
        recordAuditLog({
          actorId: "user-admin",
          actorName: "Admin",
          action: "FAIL_TEST",
          resourceType: "Profile",
          resourceId: "user-1",
        }),
      ).rejects.toThrow(/audit log/i);
    });

    it("recordActivityLog and createUserNotification insert cleanly and do not throw on DB error", async () => {
      await recordActivityLog({
        actorUserId: "user-1",
        actorName: "Raka",
        action: "login",
        target: "Akun",
        module: "Auth",
      });
      await createUserNotification({
        userId: "user-1",
        category: "system",
        title: "Welcome",
        message: "Halo",
        sourceRoute: "/personal/dashboard",
      });

      expect(recordedMutations).toHaveLength(2);
      expect(recordedMutations[0]?.table).toBe("activity_logs");
      expect(recordedMutations[1]).toMatchObject({
        op: "insert",
        table: "notifications",
        payload: {
          user_id: "user-1",
          category: "system",
          title: "Welcome",
          message: "Halo",
          source_route: "/personal/dashboard",
          is_read: false,
        },
      });

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      setTableError("activity_logs", { message: "non-critical failure" });
      setTableError("notifications", { message: "non-critical failure" });

      await expect(
        recordActivityLog({
          actorName: "Raka",
          action: "act",
          target: "t",
          module: "m",
        }),
      ).resolves.toBeUndefined();
      await expect(
        createUserNotification({
          userId: "user-1",
          category: "cadre",
          title: "t",
          message: "m",
          sourceRoute: "/",
        }),
      ).resolves.toBeUndefined();

      expect(consoleSpy).toHaveBeenCalledTimes(2);
      consoleSpy.mockRestore();
    });
  });

  describe("bootstrap SoD isolation & R2 asset resolution", () => {
    it("buildPublicBootstrapPayload returns ONLY public records, resolves R2 URLs, masks hidden dates & omits PII", async () => {
      const payload = await buildPublicBootstrapPayload();

      expect(payload.cabinets[0]?.logo).toBe(
        "https://cdn.hipmitelkom.org/branding/cabinets/cab-1/logo.png",
      );
      expect(payload.leadershipProfiles[0]?.photo_url).toBe(
        "https://cdn.hipmitelkom.org/avatars/user-ketum/ketum.webp",
      );
      expect(payload.leadershipProfiles[0]?.profile_id).toBeNull();
      expect(payload.fields[0]?.icon_path).toBe(
        "https://cdn.hipmitelkom.org/branding/fields/b01.png",
      );
      expect(payload.fields[0]?.leader_name).toBe("Kabid Satu");
      expect(payload.compartments[0]?.leader_name).toBe("Kakom Satu");

      expect(payload.projects).toHaveLength(1);
      expect(payload.projects[0]?.id).toBe("proj-pub");
      expect(payload.projects[0]?.main_event_date).toBe("");
      expect(payload.projects[0]?.logo_url).toBe(
        "https://cdn.hipmitelkom.org/projects/proj-pub/logo.webp",
      );

      expect(payload.events).toHaveLength(1);
      expect(payload.events[0]?.id).toBe("evt-pub");
      expect(payload.events[0]?.poster_url).toBe(
        "https://cdn.hipmitelkom.org/events/evt-pub/poster.webp",
      );
      expect(payload.events[0]?.qris_demo_image).toBe(
        "https://cdn.hipmitelkom.org/events/evt-pub/qris.webp",
      );
      expect(payload.ticketTypes).toHaveLength(1);
      expect(payload.ticketTypes[0]?.id).toBe("tt-pub");

      expect(payload.articles).toHaveLength(1);
      expect(payload.articles[0]?.cover_url).toBe(
        "https://cdn.hipmitelkom.org/cms/articles/art-pub/cover.webp",
      );
      expect(payload.businesses).toHaveLength(1);
      expect(payload.businesses[0]?.image_url).toBe(
        "https://cdn.hipmitelkom.org/businesses/biz-pub/logo.webp",
      );
      expect(payload.achievements).toHaveLength(1);
      expect(payload.achievements[0]?.documentation_url).toBe(
        "https://cdn.hipmitelkom.org/achievements/ach-pub/cert.webp",
      );
      expect(payload.medpartPackages).toHaveLength(1);
      expect(payload.medpartPackages[0]?.qris_image_url).toBe(
        "https://cdn.hipmitelkom.org/cms/medpart/pkg-active/qris.webp",
      );

      // Public org-chart cabinetAssignments must have NO email, phone, nim, sk_number, or user_id
      expect(payload.cabinetAssignments.length).toBe(4);
      for (const asg of payload.cabinetAssignments) {
        expect(asg).not.toHaveProperty("email");
        expect(asg).not.toHaveProperty("phone");
        expect(asg).not.toHaveProperty("nim");
        expect(asg).not.toHaveProperty("sk_number");
        expect(asg).not.toHaveProperty("user_id");
      }

      // All private arrays must be empty
      expect(payload.feedbackSubmissions).toEqual([]);
      expect(payload.companies).toEqual([]);
      expect(payload.auditLogs).toEqual([]);
      expect(payload.correspondenceRequests).toEqual([]);
      expect(payload.fundRequests).toEqual([]);
      expect(payload.transactions).toEqual([]);
      expect(payload.documents).toEqual([]);
      expect(payload.lpjReports).toEqual([]);
      expect(payload.plenoNotes).toEqual([]);
      expect(payload.medpartSubmissions).toEqual([]);
      expect(payload.cadreRegistry).toEqual([]);
      expect(payload.reservations).toEqual([]);
      expect(payload.issuedTickets).toEqual([]);
      expect(payload.notifications).toEqual([]);
      expect(payload.users).toEqual([]);
    });

    it("pure isSystemAdmin receives auditLogs, cadreRegistry & all 7 special services while receiving ZERO operational finance/letter/ticket data", async () => {
      const adminPerms = makePerms({
        userId: "user-admin",
        email: "admin@hipmitelkom.org",
        isSystemAdmin: true,
        assignments: [],
      });

      const payload = await buildAuthenticatedBootstrapPayload(adminPerms);

      expect(payload.feedbackSubmissions).toHaveLength(1);
      expect(payload.companies).toHaveLength(1);
      expect(payload.companies[0]?.pic_private_name).not.toBeNull();
      expect(payload.auditLogs).toHaveLength(1);
      expect(payload.cadreRegistry).toHaveLength(1);
      expect(payload.correspondenceRequests).toEqual([]);
      expect(payload.fundRequests).toEqual([]);
      expect(payload.transactions).toEqual([]);
      expect(payload.documents).toEqual([]);
      expect(payload.lpjReports).toEqual([]);
      expect(payload.plenoNotes).toEqual([]);
      expect(payload.medpartSubmissions).toHaveLength(1);
      expect(payload.reservations).toEqual([]);
      expect(payload.issuedTickets).toEqual([]);
    });

    it("isBendum receives ZERO other-participant reservations/tickets (keeps only Bendum own tickets) and masked company private PIC", async () => {
      const bendumPerms = makePerms({
        userId: "user-bendum",
        email: "bendum@hipmitelkom.org",
        assignments: [
          {
            id: "asg-bendum",
            cabinet_id: "cab-1",
            base_role: "bendum",
            position_title: "Bendahara Umum",
            status: "active",
          },
        ],
      });

      const payload = await buildAuthenticatedBootstrapPayload(bendumPerms);

      expect(payload.reservations.map((r) => r.id)).toEqual(["res-bendum"]);
      expect(payload.reservations[0]?.user_id).toBe("user-bendum");
      expect(payload.reservations[0]).not.toHaveProperty("proof_object_key");
      expect(payload.issuedTickets.map((t) => t.id)).toEqual(["tkt-bendum"]);
      expect(payload.companies).toHaveLength(1);
      expect(payload.companies[0]?.pic_private_name).toBeNull();
      expect(payload.companies[0]?.pic_private_contact).toBeNull();
      expect(payload.feedbackSubmissions).toEqual([]);
      expect(payload.auditLogs).toEqual([]);
      expect(payload.fundRequests).toHaveLength(1);
      expect(payload.transactions).toHaveLength(1);
      expect(payload.medpartSubmissions).toHaveLength(1);
      expect(payload.activityLogs.map((activity) => activity.id)).toEqual(["act-bendum"]);

      const notifQuery = recordedQueries.find((q) => q.table === "notifications");
      expect(notifQuery?.filters).toContainEqual({
        op: "or",
        col: "or",
        val: "user_id.is.null,user_id.eq.user-bendum",
      });
      const issuedQuery = recordedQueries.find((q) => q.table === "issued_tickets");
      expect(issuedQuery?.filters.length).toBeGreaterThan(0);
    });

    it("plain kader receives zero internal org records, zero audit logs, zero companies/feedback, and resolves unit leader & masked business owner names without leaking users", async () => {
      const kaderPerms = makePerms({
        userId: "user-kader",
        email: "kader@gmail.com",
        cadreStatus: "verified",
        assignments: [],
      });

      const payload = await buildAuthenticatedBootstrapPayload(kaderPerms);

      expect(payload.currentUser?.id).toBe("user-kader");
      expect(payload.users.map((u) => u.id)).toEqual(["user-kader"]);
      expect(payload.notifications.map((n) => n.id)).toEqual(["notif-kader"]);
      expect(payload.activityLogs.map((activity) => activity.id)).toEqual(["act-kader"]);
      expect(payload.projectRoster.map((r) => r.id)).toEqual(["ros-kader"]);
      expect(payload.cabinetAssignments.map((a) => a.id)).toEqual(["asg-kader-old"]);
      expect(payload.businesses.map((b) => b.id)).toEqual(["biz-pub", "biz-kader-draft"]);
      expect(payload.businesses[0]?.owner_name).toBe("Reysa Ketum");
      expect(payload.businesses[0]?.owner_user_id).toBe("");
      expect(payload.businesses[1]?.owner_name).toBe("Kader Biasa");
      expect(payload.businesses[1]?.owner_user_id).toBe("user-kader");
      expect(payload.fields[0]?.leader_name).toBe("Kabid Satu");
      expect(payload.fields[0]?.lead_name).toBe("Kabid Satu");
      expect(payload.fields[0]?.leader_user_id).toBe("");
      expect(payload.compartments[0]?.leader_name).toBe("Kakom Satu");
      expect(payload.compartments[0]?.leader_user_id).toBe("");
      expect(payload.correspondenceRequests).toEqual([]);
      expect(payload.fundRequests).toEqual([]);
      expect(payload.transactions).toEqual([]);
      expect(payload.documents).toEqual([]);
      expect(payload.lpjReports).toEqual([]);
      expect(payload.projects).toEqual([]);
      expect(payload.plenoNotes).toEqual([]);
      expect(payload.calendarEvents).toEqual([]);
      expect(payload.medpartSubmissions).toEqual([]);
      expect(payload.feedbackSubmissions).toEqual([]);
      expect(payload.companies).toEqual([]);
      expect(payload.auditLogs).toEqual([]);
      expect(payload.cadreRegistry).toEqual([]);

      const notifQuery = recordedQueries.find((q) => q.table === "notifications");
      expect(notifQuery?.filters).toContainEqual({
        op: "or",
        col: "or",
        val: "user_id.is.null,user_id.eq.user-kader",
      });
      const issuedQuery = recordedQueries.find((q) => q.table === "issued_tickets");
      expect(issuedQuery).toBeUndefined();
    });

    it("feedback service owner receives feedbackSubmissions and companies service owner receives unmasked PIC", async () => {
      const feedbackOwnerPerms = makePerms({
        userId: "user-ketum",
        email: "ketum.private@gmail.com",
        assignments: [
          {
            id: "asg-psdm",
            cabinet_id: "cab-1",
            base_role: "kakom",
            field_id: "field-1",
            compartment_id: "comp-psdm",
            status: "active",
          },
          {
            id: "asg-mitra",
            cabinet_id: "cab-1",
            base_role: "staff",
            field_id: "field-1",
            compartment_id: "comp-mitra",
            status: "active",
          },
        ],
      });

      const payload = await buildAuthenticatedBootstrapPayload(feedbackOwnerPerms);

      expect(payload.feedbackSubmissions).toHaveLength(1);
      expect(payload.companies).toHaveLength(1);
      expect(payload.companies[0]?.pic_private_name).toBe("Bapak Budi Private");
      expect(payload.companies[0]?.pic_private_contact).toBe("081299990000");
    });

    it("pure project manager receives only managed project scope, resolved submitter & leader names, masked business owner_user_id & partner PIC, and zero plenoNotes/feedback/auditLogs", async () => {
      const pmPerms = makePerms({
        userId: "user-pm",
        email: "pm@gmail.com",
        assignments: [],
        projectManagers: [
          {
            project_id: "proj-pub",
            cabinet_id: "cab-1",
            compartment_id: "comp-psdm",
            operational_status: "ongoing",
            status: "active",
          },
        ],
      });

      const payload = await buildAuthenticatedBootstrapPayload(pmPerms);

      expect(payload.users.map((u) => u.id)).toEqual(["user-pm"]);
      expect(payload.fields[0]?.leader_name).toBe("Kabid Satu");
      expect(payload.compartments[0]?.leader_name).toBe("Kakom Satu");
      expect(payload.correspondenceRequests).toHaveLength(1);
      expect(payload.correspondenceRequests[0]?.submitter_name).toBe("Kader Biasa");
      expect(payload.correspondenceRequests[0]?.requester_name).toBe("Kader Biasa");
      expect(payload.fundRequests).toHaveLength(1);
      expect(payload.fundRequests[0]?.submitter_name).toBe("Kader Biasa");
      expect(payload.fundRequests[0]?.requester_name).toBe("Kader Biasa");
      expect(payload.businesses[0]?.owner_name).toBe("Reysa Ketum");
      expect(payload.businesses[0]?.owner_user_id).toBe("");
      expect(payload.projects.map((p) => p.id)).toEqual(["proj-pub"]);
      expect(payload.projectTasks.map((t) => t.project_id)).toEqual(["proj-pub"]);
      expect(payload.documents.map((d) => d.related_project_id)).toEqual(["proj-pub"]);
      expect(payload.lpjReports.map((l) => l.project_id)).toEqual(["proj-pub"]);
      expect(payload.plenoNotes).toEqual([]);
      expect(payload.feedbackSubmissions).toEqual([]);
      expect(payload.auditLogs).toEqual([]);
      expect(payload.companies).toHaveLength(1);
      expect(payload.companies[0]?.pic_private_name).toBeNull();
      expect(payload.companies[0]?.pic_private_contact).toBeNull();
    });

    it("skips issued_tickets query altogether when caller has no ticket ops access, no own reservations, and no NIM", async () => {
      const mabaPerms = makePerms({
        userId: "user-no-nim",
        email: "maba@gmail.com",
        cadreStatus: "not_verified",
        assignments: [],
      });

      const payload = await buildAuthenticatedBootstrapPayload(mabaPerms);

      expect(payload.issuedTickets).toEqual([]);
      expect(
        recordedQueries.filter((q) => q.table === "issued_tickets"),
      ).toHaveLength(0);
      const notifQuery = recordedQueries.find((q) => q.table === "notifications");
      expect(notifQuery?.filters).toContainEqual({
        op: "or",
        col: "or",
        val: "user_id.is.null,user_id.eq.user-no-nim",
      });
    });
  });

  describe("Auth API Route Handlers (/api/v1/auth/*)", () => {
    it("POST /api/v1/auth/register generates signup link & sends branded Brevo verification email", async () => {
      mockGenerateLink.mockResolvedValueOnce({
        data: {
          user: { id: "new-user-1", email: "user@gmail.com", identities: [{ id: "id-1" }] },
          properties: { hashed_token: "hash_signup_token_123456" },
        },
        error: null,
      });

      const req = new NextRequest("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: "Andi Wijaya",
          email: "User@Gmail.com",
          password: "Password123!",
          nim: "1301240099",
          phone: "081234567890",
          faculty_id: "10000000-0000-4000-8000-000000000001",
          study_program_id: "11000000-0000-4000-8000-000000000001",
          batch_year: "2024",
        }),
      });

      const res = await registerHandler(req);
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(body.ok).toBe(true);
      expect(body.data.requiresEmailVerification).toBe(true);
      expect(mockGenerateLink).toHaveBeenCalledWith({
        type: "signup",
        email: "user@gmail.com",
        password: "Password123!",
        options: {
          data: {
            name: "Andi Wijaya",
            nim: "1301240099",
            phone: "081234567890",
            faculty_id: "10000000-0000-4000-8000-000000000001",
            study_program_id: "11000000-0000-4000-8000-000000000001",
            batch_year: "2024",
          },
        },
      });
      expect(mockSendAccountVerificationEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          toEmail: "user@gmail.com",
          recipientName: "Andi Wijaya",
          nim: "1301240099",
          verificationUrl: expect.stringContaining(
            "/verifikasi-email/konfirmasi?token_hash=hash_signup_token_123456&type=signup",
          ),
        }),
      );
    });

    it("POST /api/v1/auth/register accepts free-text study_program and numeric batch_year", async () => {
      mockGenerateLink.mockResolvedValueOnce({
        data: {
          user: { id: "new-user-prodi", email: "prodi@gmail.com", identities: [{ id: "id-2" }] },
          properties: { hashed_token: "hash_prodi_token_123456" },
        },
        error: null,
      });

      const req = new NextRequest("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: "Rian Pratama",
          email: "prodi@gmail.com",
          password: "Password123!",
          nim: "1301240100",
          phone: "081234567891",
          study_program: "S1 Sistem Informasi",
          batch_year: 2026,
        }),
      });

      const res = await registerHandler(req);
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(body.ok).toBe(true);
      expect(mockGenerateLink).toHaveBeenCalledWith({
        type: "signup",
        email: "prodi@gmail.com",
        password: "Password123!",
        options: {
          data: {
            name: "Rian Pratama",
            nim: "1301240100",
            phone: "081234567891",
            study_program: "S1 Sistem Informasi",
            batch_year: "2026",
          },
        },
      });
    });

    it("POST /api/v1/auth/register rejects duplicate NIM with 409 without calling generateLink", async () => {
      const req = new NextRequest("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: "Duplicate Nim",
          email: "fresh@yahoo.com",
          password: "Password123!",
          nim: "1301230003",
        }),
      });

      const res = await registerHandler(req);
      const body = await res.json();

      expect(res.status).toBe(409);
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("NIM_ALREADY_EXISTS");
      expect(mockGenerateLink).not.toHaveBeenCalled();
    });

    it("POST /api/v1/auth/login blocks suspended or inactive accounts with 403 and signs out", async () => {
      setTableData({
        profiles: [
          {
            id: "user-susp",
            name: "Suspended",
            email: "susp@gmail.com",
            nim: "1301209999",
            account_status: "suspended",
            cadre_status: "not_verified",
            is_system_admin: false,
            created_at: "2026-01-01T00:00:00Z",
          },
        ],
        cabinet_assignments: [],
      });

      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "user-susp", email: "susp@gmail.com" }, session: {} },
        error: null,
      });
      mockSignOut.mockResolvedValue({ error: null });

      const req = new NextRequest("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "susp@gmail.com", password: "Password123!" }),
      });

      const res = await loginHandler(req);
      const body = await res.json();

      expect(res.status).toBe(403);
      expect(body.ok).toBe(false);
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });

    it("POST /api/v1/auth/login succeeds for active user and returns user + mapped profile", async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "user-kader", email: "kader@gmail.com" }, session: {} },
        error: null,
      });

      const req = new NextRequest("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "kader@gmail.com", password: "Password123!" }),
      });

      const res = await loginHandler(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.data.profile.id).toBe("user-kader");
      expect(body.data.profile.avatar_url).toBe(
        "https://cdn.hipmitelkom.org/avatars/user-kader/kdr.webp",
      );
    });

    it("POST /api/v1/auth/logout signs out and returns { loggedOut: true }", async () => {
      mockSignOut.mockResolvedValue({ error: null });
      const res = await logoutHandler();
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({ ok: true, data: { loggedOut: true } });
    });

    it("POST /api/v1/auth/forgot-password always returns 200 (anti-enumeration) & sends Brevo reset email when user exists", async () => {
      mockGenerateLink.mockResolvedValueOnce({
        data: null,
        error: { message: "User not found" },
      });

      const req = new NextRequest("http://localhost:3000/api/v1/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: "nobody@gmail.com" }),
      });

      const res = await forgotPasswordHandler(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(mockGenerateLink).toHaveBeenCalledWith({
        type: "recovery",
        email: "nobody@gmail.com",
      });
      expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();

      mockGenerateLink.mockResolvedValueOnce({
        data: {
          user: { id: "user-kader", email: "kader@gmail.com" },
          properties: { hashed_token: "hash_recovery_token_999" },
        },
        error: null,
      });

      const req2 = new NextRequest("http://localhost:3000/api/v1/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: "kader@gmail.com" }),
      });

      const res2 = await forgotPasswordHandler(req2);
      expect(res2.status).toBe(200);
      expect(mockSendPasswordResetEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          toEmail: "kader@gmail.com",
          resetUrl: expect.stringContaining(
            "/reset-password?token_hash=hash_recovery_token_999&type=recovery",
          ),
        }),
      );
    });

    it("POST /api/v1/auth/reset-password requires session and updates password", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
      const unauthReq = new NextRequest("http://localhost:3000/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ password: "NewPassword123!" }),
      });
      const unauthRes = await resetPasswordHandler(unauthReq);
      expect(unauthRes.status).toBe(401);

      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: "user-kader", email: "kader@gmail.com" } },
        error: null,
      });
      mockUpdateUser.mockResolvedValueOnce({
        data: { user: { id: "user-kader" } },
        error: null,
      });

      const authReq = new NextRequest("http://localhost:3000/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ password: "NewPassword123!" }),
      });
      const authRes = await resetPasswordHandler(authReq);
      const authBody = await authRes.json();

      expect(authRes.status).toBe(200);
      expect(authBody.ok).toBe(true);
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: "NewPassword123!" });
    });

    it("GET /api/v1/auth/callback exchanges code and sanitizes redirect next path", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: {} }, error: null });

      const safeReq = new NextRequest(
        "http://localhost:3000/api/v1/auth/callback?code=auth-code-1&next=/reset-password",
      );
      const safeRes = await callbackHandler(safeReq);
      expect(safeRes.status).toBe(307);
      expect(safeRes.headers.get("location")).toBe("http://localhost:3000/reset-password");

      const evilReq = new NextRequest(
        "http://localhost:3000/api/v1/auth/callback?code=auth-code-2&next=https://evil.com/phish",
      );
      const evilRes = await callbackHandler(evilReq);
      expect(evilRes.status).toBe(307);
      expect(evilRes.headers.get("location")).toBe("http://localhost:3000/");

      const defaultReq = new NextRequest(
        "http://localhost:3000/api/v1/auth/callback?code=auth-code-3",
      );
      const defaultRes = await callbackHandler(defaultReq);
      expect(defaultRes.status).toBe(307);
      expect(defaultRes.headers.get("location")).toBe("http://localhost:3000/personal/dashboard");

      const missingCodeReq = new NextRequest(
        "http://localhost:3000/api/v1/auth/callback",
      );
      const missingCodeRes = await callbackHandler(missingCodeReq);
      expect(missingCodeRes.status).toBe(307);
      expect(missingCodeRes.headers.get("location")).toBe(
        "http://localhost:3000/masuk?error=auth_callback_missing_code",
      );
    });

    it("POST /api/v1/auth/register rejects weak password (<8) and invalid JSON with 400", async () => {
      const weakReq = new NextRequest("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: "Andi",
          email: "andi@hotmail.com",
          password: "short",
          nim: "1301240001",
        }),
      });
      const weakRes = await registerHandler(weakReq);
      expect(weakRes.status).toBe(400);

      const badJsonReq = new NextRequest("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        body: "{bad-json",
      });
      const badJsonRes = await registerHandler(badJsonReq);
      expect(badJsonRes.status).toBe(400);
      expect(mockSignUp).not.toHaveBeenCalled();
    });

    it("POST /api/v1/auth/login blocks inactive account with 403 and signs out", async () => {
      setTableData({
        profiles: [
          {
            id: "user-inact",
            name: "Inactive",
            email: "inact@gmail.com",
            nim: "1301209998",
            account_status: "inactive",
            cadre_status: "not_verified",
            is_system_admin: false,
            created_at: "2026-01-01T00:00:00Z",
          },
        ],
        cabinet_assignments: [],
      });
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "user-inact", email: "inact@gmail.com" }, session: {} },
        error: null,
      });
      mockSignOut.mockResolvedValue({ error: null });

      const req = new NextRequest("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "inact@gmail.com", password: "Password123!" }),
      });
      const res = await loginHandler(req);
      expect(res.status).toBe(403);
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });
  });

  describe("Me & Bootstrap API Route Handlers (/api/v1/me/* & /api/v1/public/bootstrap)", () => {
    it("GET /api/v1/me returns 401 when unauthenticated and { profile, permissions } when authenticated", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
      const unauthRes = await meHandler(new NextRequest("http://localhost:3000/api/v1/me"));
      expect(unauthRes.status).toBe(401);

      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: "user-kader", email: "kader@gmail.com" } },
        error: null,
      });
      const authRes = await meHandler(new NextRequest("http://localhost:3000/api/v1/me"));
      const body = await authRes.json();

      expect(authRes.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.data.profile.id).toBe("user-kader");
      expect(body.data.permissions.userId).toBe("user-kader");
    });

    it("PATCH /api/v1/me/profile rejects nim & is_system_admin tampering and allows safe profile edits", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "user-kader", email: "kader@gmail.com" } },
        error: null,
      });

      const tamperReq = new NextRequest("http://localhost:3000/api/v1/me/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name: "Attacker",
          nim: "9999999999",
          is_system_admin: true,
        }),
      });
      const tamperRes = await meProfileHandler(tamperReq);
      expect(tamperRes.status).toBe(400);
      expect(recordedMutations.filter((m) => m.table === "profiles")).toHaveLength(0);

      const validReq = new NextRequest("http://localhost:3000/api/v1/me/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name: "Kader Baru",
          phone: "081555666777",
          avatar_key: "avatars/user-kader/new-photo.webp",
        }),
      });
      const validRes = await meProfileHandler(validReq);
      const validBody = await validRes.json();

      expect(validRes.status).toBe(200);
      expect(validBody.ok).toBe(true);
      expect(validBody.data.profile.name).toBe("Kader Baru");
      expect(validBody.data.profile.avatar_url).toBe(
        "https://cdn.hipmitelkom.org/avatars/user-kader/new-photo.webp",
      );
      const updateMutation = recordedMutations.find(
        (m) => m.op === "update" && m.table === "profiles",
      );
      expect(updateMutation?.payload).toEqual({
        name: "Kader Baru",
        phone: "081555666777",
        avatar_key: "avatars/user-kader/new-photo.webp",
      });

      const crossUserAvatarReq = new NextRequest("http://localhost:3000/api/v1/me/profile", {
        method: "PATCH",
        body: JSON.stringify({
          avatar_key: "avatars/user-other/hack.webp",
        }),
      });
      const crossAvatarRes = await meProfileHandler(crossUserAvatarReq);
      expect(crossAvatarRes.status).toBe(400);
    });

    it("PATCH /api/v1/me/preferences updates notification & 2FA preferences", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "user-kader", email: "kader@gmail.com" } },
        error: null,
      });

      const req = new NextRequest("http://localhost:3000/api/v1/me/preferences", {
        method: "PATCH",
        body: JSON.stringify({
          notif_email: false,
          two_factor_enabled: true,
        }),
      });

      const res = await mePreferencesHandler(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.data.preferences).toMatchObject({
        notif_email: false,
        two_factor_enabled: true,
      });
    });

    it("GET /api/v1/me/membership returns profile, activeCabinet, cabinetAssignments, and projectRoster", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "user-kader", email: "kader@gmail.com" } },
        error: null,
      });

      const res = await meMembershipHandler(
        new NextRequest("http://localhost:3000/api/v1/me/membership"),
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.data.activeCabinet?.id).toBe("cab-1");
      expect(body.data.cabinetAssignments).toHaveLength(1);
      expect(body.data.projectRoster).toHaveLength(1);
    });

    it("GET /api/v1/me/bootstrap enforces auth & private no-store cache headers", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
      const unauthRes = await meBootstrapHandler(
        new NextRequest("http://localhost:3000/api/v1/me/bootstrap"),
      );
      expect(unauthRes.status).toBe(401);

      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: "user-kader", email: "kader@gmail.com" } },
        error: null,
      });
      const authRes = await meBootstrapHandler(
        new NextRequest("http://localhost:3000/api/v1/me/bootstrap"),
      );
      expect(authRes.status).toBe(200);
      expect(authRes.headers.get("cache-control")).toBe("private, no-store");
    });

    it("GET /api/v1/public/bootstrap returns public payload without authentication", async () => {
      const res = await publicBootstrapHandler();
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.data.cabinets).toHaveLength(1);
      expect(body.data.feedbackSubmissions).toEqual([]);
      expect(body.data.auditLogs).toEqual([]);
    });
  });
});
