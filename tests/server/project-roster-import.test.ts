import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  sortProjectRosterByHierarchy,
  validateRosterImportBatch,
} from "@/lib/project-roster";

const {
  mockRequireAuth,
  mockFetchProjectOrThrow,
  mockAssertProjectWritable,
  mockAssertCanReadProject,
  mockAssertCanManageProjectOperations,
  mockResolveActorName,
  mockRecordActivityLog,
  mockFrom,
} = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockFetchProjectOrThrow: vi.fn(),
  mockAssertProjectWritable: vi.fn(),
  mockAssertCanReadProject: vi.fn(),
  mockAssertCanManageProjectOperations: vi.fn(),
  mockResolveActorName: vi.fn(),
  mockRecordActivityLog: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("@/lib/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/http")>();
  return {
    ...actual,
    requireAuth: mockRequireAuth,
  };
});

vi.mock("@/lib/server/workspace-domain", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/workspace-domain")>();
  return {
    ...actual,
    fetchProjectOrThrow: mockFetchProjectOrThrow,
    assertProjectWritable: mockAssertProjectWritable,
    assertCanReadProject: mockAssertCanReadProject,
    assertCanManageProjectOperations: mockAssertCanManageProjectOperations,
    resolveActorName: mockResolveActorName,
  };
});

vi.mock("@/lib/server/logging", () => ({
  recordActivityLog: mockRecordActivityLog,
}));

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockFrom,
  })),
}));

import { GET as getTemplate } from "@/app/api/v1/projects/[id]/roster/template/route";
import { POST as parseExcel } from "@/app/api/v1/projects/[id]/roster/parse-excel/route";
import { POST as postRoster } from "@/app/api/v1/projects/[id]/roster/route";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

describe("Project Roster hierarchy sort, Excel template & duplicate validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuth.mockResolvedValue({
      userId: "user-pm-1",
      email: "pm@hipmi.test",
      perms: { activeCabinetId: "cab-1" },
    });
    const fakeProject = {
      id: PROJECT_ID,
      name: "Pelantikan Pengurus",
      compartment_id: "comp-1",
      operational_status: "ongoing",
    };
    mockFetchProjectOrThrow.mockResolvedValue(fakeProject);
    mockAssertProjectWritable.mockResolvedValue(fakeProject);
    mockAssertCanReadProject.mockReturnValue(undefined);
    mockAssertCanManageProjectOperations.mockReturnValue(undefined);
    mockResolveActorName.mockResolvedValue("Ketua Proker");
    mockRecordActivityLog.mockResolvedValue(undefined);
  });

  it("sorts roster members strictly from highest committee position down", () => {
    const unsorted = [
      { id: "1", name: "Zaki", role_title: "Anggota Konsumsi", access_level: "Member" },
      { id: "2", name: "Budi", role_title: "Staff Acara", access_level: "Member" },
      { id: "3", name: "Citra", role_title: "Sekretaris Pelaksana", access_level: "Member" },
      { id: "4", name: "Doni", role_title: "Koordinator Humas", access_level: "Member" },
      { id: "5", name: "Andi", role_title: "Ketua Pelaksana", access_level: "Manager" },
      { id: "6", name: "Eka", role_title: "Bendahara Pelaksana", access_level: "Member" },
      { id: "7", name: "Fani", role_title: "Wakil Ketua Pelaksana", access_level: "Member" },
    ];

    const sorted = sortProjectRosterByHierarchy(unsorted);
    expect(sorted.map((m) => m.role_title)).toEqual([
      "Ketua Pelaksana",
      "Wakil Ketua Pelaksana",
      "Sekretaris Pelaksana",
      "Bendahara Pelaksana",
      "Koordinator Humas",
      "Staff Acara",
      "Anggota Konsumsi",
    ]);
  });

  it("validates batch rows and detects in-batch & existing-roster duplicate NIMs", () => {
    const existingSet = new Set(["1301220001"]);
    const result = validateRosterImportBatch(
      [
        { rowNumber: 1, name: "Sudah Ada", nim: "1301220001", role_title: "Staff Acara" },
        { rowNumber: 2, name: "Baru Satu", nim: "1301220002", role_title: "Koordinator Publikasi" },
        { rowNumber: 3, name: "Duplikat Batch", nim: "1301220002", role_title: "Staff PDD" },
        { rowNumber: 4, name: "A", nim: "1301220003", role_title: "Staff" },
      ],
      existingSet,
    );

    expect(result.valid).toBe(false);
    expect(result.issueCount).toBe(3);
    expect(result.validCount).toBe(1);
    expect(result.issues.map((i) => i.reason)).toEqual([
      "already_in_roster",
      "in_batch_duplicate",
      "invalid_name",
    ]);
  });

  it("GET /roster/template generates a valid .xlsx with Nama Lengkap, NIM, Jabatan / Divisi columns", async () => {
    const res = await getTemplate(
      new Request(`http://localhost/api/v1/projects/${PROJECT_ID}/roster/template`),
      { params: Promise.resolve({ id: PROJECT_ID }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain(
      "Template-Roster-Panitia-HIPMI.xlsx",
    );

    const buf = await res.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const sheet = wb.getWorksheet("Roster_Panitia");
    expect(sheet).toBeDefined();
    const headers = [
      sheet!.getRow(1).getCell(1).value,
      sheet!.getRow(1).getCell(2).value,
      sheet!.getRow(1).getCell(3).value,
    ];
    expect(headers).toEqual(["Nama Lengkap", "NIM", "Jabatan / Divisi"]);
  });

  it("POST /roster/parse-excel detects duplicate NIM against existing project roster", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: [{ nim: "1301220010" }],
          error: null,
        }),
      }),
    });

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Roster_Panitia");
    sheet.addRow(["Nama Lengkap", "NIM", "Jabatan / Divisi"]);
    sheet.addRow(["Siti Aminah", "1301220010", "Sekretaris"]);
    sheet.addRow(["Raka Pratama", "1301220011", "Koordinator Acara"]);

    const arrayBuffer = await wb.xlsx.writeBuffer();
    const file = new File([arrayBuffer], "roster.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const formData = new FormData();
    formData.append("file", file);

    const req = new Request(
      `http://localhost/api/v1/projects/${PROJECT_ID}/roster/parse-excel`,
      {
        method: "POST",
        body: formData,
      },
    );

    const res = await parseExcel(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.rows).toHaveLength(2);
    expect(body.data.validation.valid).toBe(false);
    expect(body.data.validation.issues[0].reason).toBe("already_in_roster");
  });

  it("POST /roster batch returns saved:false on duplicate NIM and saves cleanly without duplicates", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "project_roster") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [{ nim: "1301220010" }],
              error: null,
            }),
          }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockResolvedValue({
              data: [
                {
                  id: "r-new-1",
                  project_id: PROJECT_ID,
                  user_id: "u-2",
                  name: "Raka Pratama",
                  nim: "1301220011",
                  role_title: "Koordinator Acara",
                  access_level: "Member",
                  is_cadre: true,
                  status: "active",
                  joined_at: "2026-12-15T00:00:00Z",
                  ended_at: null,
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: vi.fn().mockResolvedValue({
            data: [{ id: "u-2", nim: "1301220011", cadre_status: "verified" }],
            error: null,
          }),
        };
      }
      return {};
    });

    const dupRes = await postRoster(
      new Request(`http://localhost/api/v1/projects/${PROJECT_ID}/roster`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: [{ name: "Siti Aminah", nim: "1301220010", role_title: "Sekretaris" }],
          strictDuplicateCheck: true,
        }),
      }),
      { params: Promise.resolve({ id: PROJECT_ID }) },
    );
    expect(dupRes.status).toBe(200);
    const dupBody = await dupRes.json();
    expect(dupBody.data.saved).toBe(false);
    expect(dupBody.data.validation.issues[0].reason).toBe("already_in_roster");

    const okRes = await postRoster(
      new Request(`http://localhost/api/v1/projects/${PROJECT_ID}/roster`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: [{ name: "Raka Pratama", nim: "1301220011", role_title: "Koordinator Acara" }],
          strictDuplicateCheck: true,
        }),
      }),
      { params: Promise.resolve({ id: PROJECT_ID }) },
    );
    expect(okRes.status).toBe(201);
    const okBody = await okRes.json();
    expect(okBody.data.saved).toBe(true);
    expect(okBody.data.members[0].is_cadre).toBe(true);
  });
});
