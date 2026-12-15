import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

interface QueryCall {
  table: string;
  filters: Array<{ op: string; col: string; val: unknown }>;
  single: boolean;
}

const {
  s3ClientConfigs,
  putCommands,
  getCommands,
  mockGetSignedUrl,
  mockS3Send,
  mockRpc,
  mockGetUser,
  mockFrom,
  mockCookies,
  setTableResponder,
  resetMocks,
  MockS3Client,
  MockPutObjectCommand,
  MockGetObjectCommand,
  MockDeleteObjectCommand,
} = vi.hoisted(() => {
  const s3ClientConfigs: Array<Record<string, unknown>> = [];
  const putCommands: Array<Record<string, unknown>> = [];
  const getCommands: Array<Record<string, unknown>> = [];

  const mockS3Send = vi.fn(async (command: { input?: Record<string, unknown> }) => {
    if (command && command.input && "Key" in command.input && !("Body" in command.input)) {
      return {
        ContentType: "image/webp",
        Body: {
          transformToByteArray: async () => new Uint8Array([1, 2, 3, 4]),
        },
      };
    }
    return {};
  });

  class MockS3Client {
    config: Record<string, unknown>;
    send = mockS3Send;
    constructor(config: Record<string, unknown>) {
      this.config = config;
      s3ClientConfigs.push(config);
    }
  }

  class MockPutObjectCommand {
    input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
      putCommands.push(input);
    }
  }

  class MockGetObjectCommand {
    input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
      getCommands.push(input);
    }
  }

  class MockDeleteObjectCommand {
    input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }

  const mockGetSignedUrl = vi.fn(
    async (
      _client: unknown,
      command: { input?: { Bucket?: string; Key?: string } },
      options?: { expiresIn?: number },
    ) => {
      const bucket = command?.input?.Bucket ?? "unknown";
      const key = command?.input?.Key ?? "unknown";
      const ttl = options?.expiresIn ?? 0;
      return `https://r2-signed.example.com/${bucket}/${encodeURIComponent(key)}?expires=${ttl}`;
    },
  );
  const mockRpc = vi.fn(async () => ({ data: true, error: null }));

  let tableResponders: Record<string, (call: QueryCall) => QueryResult> = {};
  const setTableResponder = (
    table: string,
    fn: (call: QueryCall) => QueryResult,
  ) => {
    tableResponders[table] = fn;
  };

  const mockGetUser = vi.fn<
    () => Promise<{
      data: { user: { id: string; email?: string } | null };
      error: { message: string } | null;
    }>
  >();

  const mockFrom = vi.fn((table: string) => {
    const call: QueryCall = { table, filters: [], single: false };
    const execute = (): Promise<QueryResult> => {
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
      limit: vi.fn(() => builder),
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

  const resetMocks = () => {
    s3ClientConfigs.length = 0;
    putCommands.length = 0;
    getCommands.length = 0;
    tableResponders = {};
    mockGetSignedUrl.mockClear();
    mockS3Send.mockClear();
    mockRpc.mockClear();
    mockGetUser.mockReset();
    mockFrom.mockClear();
  };

  return {
    s3ClientConfigs,
    putCommands,
    getCommands,
    mockGetSignedUrl,
    mockS3Send,
    mockRpc,
    mockGetUser,
    mockFrom,
    mockCookies,
    setTableResponder,
    resetMocks,
    MockS3Client,
    MockPutObjectCommand,
    MockGetObjectCommand,
    MockDeleteObjectCommand,
  };
});

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: MockS3Client,
  PutObjectCommand: MockPutObjectCommand,
  GetObjectCommand: MockGetObjectCommand,
  DeleteObjectCommand: MockDeleteObjectCommand,
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: mockGetSignedUrl,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
  createBrowserClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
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
import {
  ApiError,
  computeServerPermissions,
  type PermissionContextInput,
} from "@/lib/server/permissions";
import {
  canAccessPrivateObjectKey,
  canUploadCategory,
  createPresignedDownloadUrl,
  createPresignedUploadUrl,
  MAX_STORED_IMAGE_BYTES,
  needsPrivateObjectOwnership,
  resolvePrivateObjectOwnership,
  resolvePublicAssetUrl,
  resolveUploadProjectOwnership,
  sanitizePrivateObjectKey,
  UPLOAD_POLICIES,
  type UploadCategory,
  validateAndBuildObjectKey,
} from "@/lib/server/r2";
import { POST as presignUploadPost } from "@/app/api/v1/storage/presign-upload/route";
import { GET as presignDownloadGet } from "@/app/api/v1/storage/presign-download/route";
import { POST as storageUploadPost } from "@/app/api/v1/storage/upload/route";
import { GET as storagePublicGet } from "@/app/api/v1/storage/public/route";
import { issueReservationAccess, reservationAccessCookieName } from "@/lib/server/guest-reservation-access";

const ALL_SERVICES: PermissionContextInput["serviceAssignments"] = [
  { cabinet_id: "cab-1", service_key: "cadres", compartment_id: "comp-psdm" },
  { cabinet_id: "cab-1", service_key: "feedback", compartment_id: "comp-psdm" },
  { cabinet_id: "cab-1", service_key: "achievements", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "medpart", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "articles", compartment_id: "comp-medkom" },
  { cabinet_id: "cab-1", service_key: "businesses", compartment_id: "comp-bisnis" },
  { cabinet_id: "cab-1", service_key: "companies", compartment_id: "comp-mitra" },
];

function makePerms(overrides: Partial<PermissionContextInput> = {}) {
  return computeServerPermissions({
    userId: "user-1",
    email: "user1@hipmi.test",
    accountStatus: "active",
    cadreStatus: "verified",
    isSystemAdmin: false,
    activeCabinetId: "cab-1",
    assignments: [],
    projectManagers: [],
    serviceAssignments: ALL_SERVICES,
    lpjReviewerScope: "both",
    ...overrides,
  });
}

function setR2EnvVars() {
  process.env.R2_ACCOUNT_ID = "cf-acc-123";
  process.env.R2_ACCESS_KEY_ID = "r2-access-key";
  process.env.R2_SECRET_ACCESS_KEY = "r2-secret-key";
  process.env.R2_PUBLIC_BUCKET = "hipmi-public-media";
  process.env.R2_PRIVATE_BUCKET = "hipmi-private-vault";
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://media.hipmitelkom.org/";
}

function setSupabaseEnvVars() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
}

function setupAuthenticatedUser(options: {
  userId: string;
  email?: string;
  accountStatus?: "active" | "suspended" | "inactive" | "verification_pending";
  cadreStatus?: "not_verified" | "verified";
  isSystemAdmin?: boolean;
  assignments?: Array<{
    base_role: string;
    field_id?: string | null;
    compartment_id?: string | null;
    status?: string;
  }>;
  managedProjectIds?: string[];
}) {
  mockGetUser.mockResolvedValue({
    data: {
      user: {
        id: options.userId,
        email: options.email ?? `${options.userId}@hipmi.test`,
      },
    },
    error: null,
  });

  setTableResponder("cabinets", () => ({
    data: { id: "cab-1", status: "active" },
    error: null,
  }));
  setTableResponder("profiles", () => ({
    data: {
      id: options.userId,
      email: options.email ?? `${options.userId}@hipmi.test`,
      account_status: options.accountStatus ?? "active",
      cadre_status: options.cadreStatus ?? "verified",
      is_system_admin: options.isSystemAdmin ?? false,
    },
    error: null,
  }));
  setTableResponder("cabinet_assignments", () => ({
    data: (options.assignments ?? []).map((a, idx) => ({
      id: `asg-${idx}`,
      user_id: options.userId,
      cabinet_id: "cab-1",
      master_position_id: null,
      base_role: a.base_role,
      position_title: a.base_role,
      field_id: a.field_id ?? null,
      compartment_id: a.compartment_id ?? null,
      status: a.status ?? "active",
    })),
    error: null,
  }));
  setTableResponder("project_managers", () => ({
    data: (options.managedProjectIds ?? []).map((projectId) => ({
      project_id: projectId,
      status: "active",
      projects: {
        id: projectId,
        cabinet_id: "cab-1",
        compartment_id: "comp-bisnis",
        operational_status: "ongoing",
      },
    })),
    error: null,
  }));
  setTableResponder("cabinet_service_assignments", () => ({
    data: ALL_SERVICES,
    error: null,
  }));
  setTableResponder("cabinet_policies", () => ({
    data: { cabinet_id: "cab-1", lpj_reviewer_scope: "both" },
    error: null,
  }));
}

describe("R2 2-Bucket Policies & Key Builder", () => {
  it("routes all 13 public categories to public bucket and all 8 private categories to private bucket", () => {
    const publicCases: Array<{
      category: UploadCategory;
      mimeType: string;
      fileName: string;
      expectedPrefix: string;
    }> = [
      { category: "avatar", mimeType: "image/webp", fileName: "ava.webp", expectedPrefix: "avatars/" },
      { category: "cabinet_branding", mimeType: "image/png", fileName: "logo.png", expectedPrefix: "branding/cabinets/" },
      { category: "leadership_photo", mimeType: "image/webp", fileName: "ketum.webp", expectedPrefix: "branding/leadership/" },
      { category: "field_icon", mimeType: "image/png", fileName: "bidang.png", expectedPrefix: "branding/fields/" },
      { category: "project_logo", mimeType: "image/png", fileName: "proj.png", expectedPrefix: "projects/" },
      { category: "project_cover", mimeType: "image/jpeg", fileName: "cover.jpg", expectedPrefix: "projects/covers/" },
      { category: "event_poster", mimeType: "image/jpeg", fileName: "poster.jpg", expectedPrefix: "events/" },
      { category: "event_qris", mimeType: "image/png", fileName: "qris.png", expectedPrefix: "events/" },
      { category: "article_cover", mimeType: "image/webp", fileName: "cover.webp", expectedPrefix: "cms/articles/" },
      { category: "cms_media", mimeType: "image/png", fileName: "hero.png", expectedPrefix: "cms/library/" },
      { category: "medpart_qris", mimeType: "image/png", fileName: "mp-qris.png", expectedPrefix: "cms/medpart/" },
      { category: "business_image", mimeType: "image/jpeg", fileName: "shop.jpg", expectedPrefix: "businesses/" },
      { category: "achievement_doc", mimeType: "application/pdf", fileName: "cert.pdf", expectedPrefix: "achievements/" },
      { category: "dues_qris", mimeType: "image/png", fileName: "kas-qris.png", expectedPrefix: "finance/dues-qris/" },
    ];

    for (const tc of publicCases) {
      expect(UPLOAD_POLICIES[tc.category].bucketType).toBe("public");
      const built = validateAndBuildObjectKey({
        category: tc.category,
        entityId: "entity-01",
        mimeType: tc.mimeType,
        sizeBytes: 1024,
        fileName: tc.fileName,
      });
      expect(built.bucketType).toBe("public");
      expect(built.objectKey.startsWith(tc.expectedPrefix)).toBe(true);
      expect(built.objectKey).toContain("/entity-01/");
    }

    const privateCases: Array<{
      category: UploadCategory;
      mimeType: string;
      fileName: string;
      expectedPrefix: string;
    }> = [
      { category: "ticket_payment_proof", mimeType: "image/jpeg", fileName: "proof.jpg", expectedPrefix: "tickets/entity-01/" },
      { category: "medpart_submission", mimeType: "application/pdf", fileName: "mp.pdf", expectedPrefix: "medpart/entity-01/" },
      { category: "correspondence_file", mimeType: "application/pdf", fileName: "surat.pdf", expectedPrefix: "correspondence/entity-01/" },
      { category: "finance_proposal", mimeType: "application/pdf", fileName: "rab.pdf", expectedPrefix: "finance/entity-01/" },
      { category: "finance_disbursement_proof", mimeType: "image/png", fileName: "tranche.png", expectedPrefix: "finance/entity-01/" },
      { category: "finance_tx_proof", mimeType: "image/jpeg", fileName: "nota.jpg", expectedPrefix: "finance/entity-01/" },
      { category: "document_file", mimeType: "application/zip", fileName: "docs.zip", expectedPrefix: "documents/entity-01/" },
      { category: "lpj_attachment", mimeType: "application/pdf", fileName: "lpj.pdf", expectedPrefix: "lpj/entity-01/" },
      { category: "dues_payment_proof", mimeType: "image/webp", fileName: "kas-proof.webp", expectedPrefix: "dues/entity-01/" },
    ];

    for (const tc of privateCases) {
      expect(UPLOAD_POLICIES[tc.category].bucketType).toBe("private");
      const built = validateAndBuildObjectKey({
        category: tc.category,
        entityId: "entity-01",
        mimeType: tc.mimeType,
        sizeBytes: 2048,
        fileName: tc.fileName,
      });
      expect(built.bucketType).toBe("private");
      expect(built.objectKey.startsWith(tc.expectedPrefix)).toBe(true);
      expect(sanitizePrivateObjectKey(built.objectKey)).toBe(built.objectKey);
    }
  });

  it("normalizes MIME types case-insensitively and rejects disallowed or scriptable MIME types with ApiError(400)", () => {
    const ok = validateAndBuildObjectKey({
      category: "avatar",
      entityId: "user-1",
      mimeType: "IMAGE/JPEG",
      sizeBytes: 512,
      fileName: "me.jpg",
    });
    expect(ok.bucketType).toBe("public");

    const badMimes: Array<{ category: UploadCategory; mimeType: string }> = [
      { category: "avatar", mimeType: "application/x-msdownload" },
      { category: "avatar", mimeType: "image/svg+xml" },
      { category: "cabinet_branding", mimeType: "image/svg+xml" },
      { category: "cms_media", mimeType: "text/html" },
      { category: "ticket_payment_proof", mimeType: "application/x-msdownload" },
      { category: "ticket_payment_proof", mimeType: "image/svg+xml" },
      { category: "document_file", mimeType: "application/javascript" },
      { category: "avatar", mimeType: "application/pdf" },
    ];

    for (const tc of badMimes) {
      let caught: unknown;
      try {
        validateAndBuildObjectKey({
          category: tc.category,
          entityId: "entity-1",
          mimeType: tc.mimeType,
          sizeBytes: 1024,
          fileName: "bad.bin",
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(400);
    }
  });

  it("rejects zero, negative, non-integer, and oversized files with ApiError(400)", () => {
    const avatarMax = UPLOAD_POLICIES.avatar.maxBytes;
    const proofMax = UPLOAD_POLICIES.ticket_payment_proof.maxBytes;

    expect(() =>
      validateAndBuildObjectKey({
        category: "avatar",
        entityId: "user-1",
        mimeType: "image/png",
        sizeBytes: avatarMax,
        fileName: "exact.png",
      }),
    ).not.toThrow();

    for (const badSize of [0, -1, 10.5, avatarMax + 1]) {
      let caught: unknown;
      try {
        validateAndBuildObjectKey({
          category: "avatar",
          entityId: "user-1",
          mimeType: "image/png",
          sizeBytes: badSize,
          fileName: "bad.png",
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(400);
    }

    expect(() =>
      validateAndBuildObjectKey({
        category: "ticket_payment_proof",
        entityId: "res-1",
        mimeType: "application/pdf",
        sizeBytes: proofMax + 1,
        fileName: "huge.pdf",
      }),
    ).toThrow(ApiError);
  });

  it("rejects invalid entityId values and sanitizes unsafe fileName safely", () => {
    for (const badId of ["", "   ", "../evil", "a/b", "a\\b", "has space", "a".repeat(65)]) {
      let caught: unknown;
      try {
        validateAndBuildObjectKey({
          category: "ticket_payment_proof",
          entityId: badId,
          mimeType: "image/png",
          sizeBytes: 1000,
          fileName: "proof.png",
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(400);
    }

    const sanitized = validateAndBuildObjectKey({
      category: "ticket_payment_proof",
      entityId: "res_123",
      mimeType: "image/png",
      sizeBytes: 1000,
      fileName: "../../My Receipt (Final).png",
    });
    expect(sanitized.objectKey).not.toContain("..");
    expect(sanitized.objectKey).toMatch(/^tickets\/res_123\/[0-9a-f-]+-My-Receipt-Final\.png$/);
    expect(sanitizePrivateObjectKey(sanitized.objectKey)).toBe(sanitized.objectKey);

    expect(() =>
      validateAndBuildObjectKey({
        category: "ticket_payment_proof",
        entityId: "res_123",
        mimeType: "image/png",
        sizeBytes: 1000,
        fileName: "bad\0name.png",
      }),
    ).toThrow(ApiError);
  });
});

describe("sanitizePrivateObjectKey — Traversal Protection", () => {
  it("allows clean relative object keys", () => {
    expect(sanitizePrivateObjectKey("finance/proj-own/proof.pdf")).toBe(
      "finance/proj-own/proof.pdf",
    );
    expect(sanitizePrivateObjectKey("documents/doc-1/v2-file.docx")).toBe(
      "documents/doc-1/v2-file.docx",
    );
  });

  it.each([
    "",
    "   ",
    "../secret.pdf",
    "finance/../../etc/passwd",
    "/leading/slash.pdf",
    "trailing/slash/",
    "foo\\bar.pdf",
    "finance/proj-1/null\0byte.pdf",
    "finance/proj-1/ctrl\x07.pdf",
    "%2e%2e/secret.pdf",
    "finance/%2E%2E/secret.pdf",
    "finance%2fproj-1%2fproof.pdf",
    "finance%5cproj-1%5cproof.pdf",
    "finance//proj-1/proof.pdf",
    "finance/./proj-1/proof.pdf",
    " finance/proj-1/proof.pdf",
  ])("rejects unsafe key %j with ApiError(400)", (badKey) => {
    let caught: unknown;
    try {
      sanitizePrivateObjectKey(badKey);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(400);
  });
});

describe("canAccessPrivateObjectKey — Prefix & Entity Authorization", () => {
  const pmOwn = makePerms({
    userId: "pm-own",
    projectManagers: [
      {
        project_id: "proj-own",
        cabinet_id: "cab-1",
        operational_status: "ongoing",
        status: "active",
      },
    ],
  });

  const bendum = makePerms({
    userId: "bendum-1",
    assignments: [{ cabinet_id: "cab-1", base_role: "bendum" }],
  });

  const sekum = makePerms({
    userId: "sekum-1",
    assignments: [{ cabinet_id: "cab-1", base_role: "sekum" }],
  });

  const ketum = makePerms({
    userId: "ketum-1",
    assignments: [{ cabinet_id: "cab-1", base_role: "ketum" }],
  });

  const sekjen = makePerms({
    userId: "sekjen-1",
    assignments: [{ cabinet_id: "cab-1", base_role: "sekjen" }],
  });

  const kabid = makePerms({
    userId: "kabid-1",
    assignments: [{ cabinet_id: "cab-1", base_role: "kabid", field_id: "field-1" }],
  });

  const kakomBisnis = makePerms({
    userId: "kakom-bisnis",
    assignments: [{ cabinet_id: "cab-1", base_role: "kakom", compartment_id: "comp-bisnis" }],
  });

  const staffMedkom = makePerms({
    userId: "staff-medkom",
    assignments: [{ cabinet_id: "cab-1", base_role: "staff", compartment_id: "comp-medkom" }],
  });

  const pureAdmin = makePerms({
    userId: "admin-1",
    isSystemAdmin: true,
  });

  const kader = makePerms({
    userId: "kader-1",
    cadreStatus: "verified",
  });

  const suspendedBendum = makePerms({
    userId: "bendum-susp",
    accountStatus: "suspended",
    assignments: [{ cabinet_id: "cab-1", base_role: "bendum" }],
  });

  it("enforces finance/<projectId>/... isolation across project managers, Kakom compartment, Bendum, leadership, and pure System Admin", () => {
    expect(canAccessPrivateObjectKey(pmOwn, "finance/proj-other/proof.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(pmOwn, "finance/proj-own/proof.pdf")).toBe(true);
    expect(
      canAccessPrivateObjectKey(kakomBisnis, "finance/proj-bisnis/proof.pdf", {
        projectCompartmentId: "comp-bisnis",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(kakomBisnis, "finance/proj-medkom/proof.pdf", {
        projectCompartmentId: "comp-medkom",
      }),
    ).toBe(false);
    expect(canAccessPrivateObjectKey(kakomBisnis, "finance/comp-bisnis/nota.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(kakomBisnis, "finance/proj-bisnis/proof.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(staffMedkom, "finance/proj-medkom/proof.pdf", { projectCompartmentId: "comp-medkom" })).toBe(false);
    expect(canAccessPrivateObjectKey(bendum, "finance/proj-other/proof.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(ketum, "finance/proj-other/proof.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(sekjen, "finance/proj-other/proof.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(sekum, "finance/proj-other/proof.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(pureAdmin, "finance/proj-own/proof.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(kader, "finance/proj-own/proof.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(suspendedBendum, "finance/proj-own/proof.pdf")).toBe(false);
  });

  it("enforces lpj/<projectId>/... access including Bendum read-only, scoped Kabid/Kakom, LPJ reviewers, and scoped PM", () => {
    expect(canAccessPrivateObjectKey(pmOwn, "lpj/proj-own/attach.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(pmOwn, "lpj/proj-other/attach.pdf")).toBe(false);
    expect(
      canAccessPrivateObjectKey(kakomBisnis, "lpj/proj-bisnis/attach.pdf", {
        projectCompartmentId: "comp-bisnis",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(kakomBisnis, "lpj/proj-medkom/attach.pdf", {
        projectCompartmentId: "comp-medkom",
      }),
    ).toBe(false);
    expect(canAccessPrivateObjectKey(kabid, "lpj/proj-other/attach.pdf")).toBe(false);
    expect(
      canAccessPrivateObjectKey(kabid, "lpj/proj-f1/attach.pdf", {
        projectFieldId: "field-1",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(kabid, "lpj/proj-f2/attach.pdf", {
        projectFieldId: "field-2",
      }),
    ).toBe(false);
    expect(canAccessPrivateObjectKey(bendum, "lpj/proj-other/attach.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(sekum, "lpj/proj-other/attach.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(ketum, "lpj/proj-other/attach.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(pureAdmin, "lpj/proj-own/attach.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(kader, "lpj/proj-own/attach.pdf")).toBe(false);
  });

  it("enforces correspondence, documents, medpart, scoped tickets (no Bendum/TopMgmt), and unknown prefix fail-closed behavior", () => {
    // correspondence: cabinet-wide for Sekum & TopMgmt; scoped for submitter/PM/unit/Kabid
    expect(canAccessPrivateObjectKey(sekum, "correspondence/req-1/letter.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(ketum, "correspondence/req-1/letter.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(kabid, "correspondence/req-1/letter.pdf")).toBe(false);
    expect(
      canAccessPrivateObjectKey(kabid, "correspondence/req-1/letter.pdf", {
        projectFieldId: "field-1",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(kabid, "correspondence/req-2/letter.pdf", {
        projectFieldId: "field-2",
      }),
    ).toBe(false);
    expect(canAccessPrivateObjectKey(kakomBisnis, "correspondence/req-1/letter.pdf")).toBe(false);
    expect(
      canAccessPrivateObjectKey(kakomBisnis, "correspondence/req-1/letter.pdf", {
        projectCompartmentId: "comp-bisnis",
      }),
    ).toBe(true);
    expect(canAccessPrivateObjectKey(staffMedkom, "correspondence/req-1/letter.pdf")).toBe(false);
    expect(
      canAccessPrivateObjectKey(staffMedkom, "correspondence/req-1/letter.pdf", {
        correspondenceSubmitterId: "staff-medkom",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(staffMedkom, "correspondence/req-1/letter.pdf", {
        projectCompartmentId: "comp-medkom",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(pmOwn, "correspondence/req-1/letter.pdf", {
        projectId: "proj-own",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(pmOwn, "correspondence/req-2/letter.pdf", {
        projectId: "proj-other",
      }),
    ).toBe(false);
    expect(canAccessPrivateObjectKey(pmOwn, "correspondence/proj-own/letter.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(pmOwn, "correspondence/proj-other/letter.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(pureAdmin, "correspondence/req-1/letter.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(kader, "correspondence/req-1/letter.pdf")).toBe(false);

    // documents
    expect(canAccessPrivateObjectKey(staffMedkom, "documents/doc-1/v1.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(pmOwn, "documents/doc-1/v1.pdf")).toBe(true);
    expect(canAccessPrivateObjectKey(pureAdmin, "documents/doc-1/v1.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(kader, "documents/doc-1/v1.pdf")).toBe(false);

    // medpart (Bendum explicitly allowed for revenue audit; System Admin has full 7-service access)
    expect(canAccessPrivateObjectKey(staffMedkom, "medpart/sub-1/proof.png")).toBe(true);
    expect(canAccessPrivateObjectKey(ketum, "medpart/sub-1/proof.png")).toBe(true);
    expect(canAccessPrivateObjectKey(bendum, "medpart/sub-1/proof.png")).toBe(true);
    expect(canAccessPrivateObjectKey(kakomBisnis, "medpart/sub-1/proof.png")).toBe(false);
    expect(canAccessPrivateObjectKey(pureAdmin, "medpart/sub-1/proof.png")).toBe(true);

    // tickets: strictly scoped to event organizer/panitia & related Kakom; Bendum & TopMgmt denied
    expect(canAccessPrivateObjectKey(pmOwn, "tickets/res-1/proof.jpg")).toBe(false);
    expect(canAccessPrivateObjectKey(pmOwn, "tickets/proj-own/proof.jpg")).toBe(true);
    expect(
      canAccessPrivateObjectKey(pmOwn, "tickets/res-1/proof.jpg", {
        eventProjectId: "proj-own",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(pmOwn, "tickets/res-2/proof.jpg", {
        eventProjectId: "proj-other",
      }),
    ).toBe(false);
    expect(
      canAccessPrivateObjectKey(kader, "tickets/res-1/proof.jpg", {
        eventLeadOrganizerUserId: "kader-1",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(kakomBisnis, "tickets/res-1/proof.jpg", {
        eventCompartmentId: "comp-bisnis",
      }),
    ).toBe(true);
    expect(
      canAccessPrivateObjectKey(kakomBisnis, "tickets/res-2/proof.jpg", {
        eventCompartmentId: "comp-medkom",
      }),
    ).toBe(false);
    expect(
      canAccessPrivateObjectKey(staffMedkom, "tickets/res-2/proof.jpg", {
        eventCompartmentId: "comp-medkom",
      }),
    ).toBe(false);
    expect(
      canAccessPrivateObjectKey(bendum, "tickets/res-1/proof.jpg", {
        eventLeadOrganizerUserId: "bendum-1",
        eventProjectId: "proj-own",
      }),
    ).toBe(false);
    expect(canAccessPrivateObjectKey(bendum, "tickets/res-1/proof.jpg")).toBe(false);
    expect(canAccessPrivateObjectKey(ketum, "tickets/res-1/proof.jpg")).toBe(false);
    expect(canAccessPrivateObjectKey(sekum, "tickets/res-1/proof.jpg")).toBe(false);
    expect(canAccessPrivateObjectKey(pureAdmin, "tickets/res-1/proof.jpg")).toBe(false);

    // unknown & malformed
    expect(canAccessPrivateObjectKey(bendum, "unknown/res-1/proof.jpg")).toBe(false);
    expect(canAccessPrivateObjectKey(bendum, "../secret.pdf")).toBe(false);
    expect(canAccessPrivateObjectKey(bendum, "finance/onlytwo")).toBe(false);
  });
});

describe("R2 Presigned URL Generators", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    setR2EnvVars();
    resetMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("creates public PutObject presigned URL with 120s TTL and publicUrl", async () => {
    const res = await createPresignedUploadUrl({
      category: "event_poster",
      entityId: "evt-1",
      mimeType: "Image/PNG",
      sizeBytes: 250_000,
      fileName: "poster final.png",
    });

    expect(res.bucketType).toBe("public");
    expect(res.expiresInSec).toBe(120);
    expect(res.objectKey).toMatch(/^events\/evt-1\/[0-9a-f-]+-poster-final\.png$/);
    expect(res.publicUrl).toBe(`https://media.hipmitelkom.org/${res.objectKey}`);
    expect(res.uploadUrl).toContain("hipmi-public-media");

    expect(s3ClientConfigs[0]).toEqual({
      region: "auto",
      endpoint: "https://cf-acc-123.r2.cloudflarestorage.com",
      credentials: {
        accessKeyId: "r2-access-key",
        secretAccessKey: "r2-secret-key",
      },
    });
    expect(putCommands[0]).toEqual({
      Bucket: "hipmi-public-media",
      Key: res.objectKey,
      ContentType: "image/png",
      ContentLength: 250_000,
    });
  });

  it("creates private PutObject presigned URL with null publicUrl and rejects bad MIME before calling presigner", async () => {
    const res = await createPresignedUploadUrl({
      category: "finance_tx_proof",
      entityId: "proj-1",
      mimeType: "application/pdf",
      sizeBytes: 100_000,
      fileName: "receipt.pdf",
    });

    expect(res.bucketType).toBe("private");
    expect(res.publicUrl).toBeNull();
    expect(res.expiresInSec).toBe(120);
    expect(putCommands[0]).toMatchObject({
      Bucket: "hipmi-private-vault",
      ContentType: "application/pdf",
      ContentLength: 100_000,
    });

    mockGetSignedUrl.mockClear();
    await expect(
      createPresignedUploadUrl({
        category: "ticket_payment_proof",
        entityId: "res-1",
        mimeType: "image/svg+xml",
        sizeBytes: 500,
        fileName: "xss.svg",
      }),
    ).rejects.toThrow(ApiError);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });

  it("creates private GetObject presigned URL with default 600s TTL (clamped 60..900) and validates traversal first", async () => {
    const dlDefault = await createPresignedDownloadUrl("finance/proj-1/rab.pdf");
    expect(dlDefault.expiresInSec).toBe(600);
    expect(dlDefault.downloadUrl).toContain("hipmi-private-vault");
    expect(getCommands[0]).toEqual({
      Bucket: "hipmi-private-vault",
      Key: "finance/proj-1/rab.pdf",
    });

    const dlMin = await createPresignedDownloadUrl("finance/proj-1/rab.pdf", 10);
    expect(dlMin.expiresInSec).toBe(60);

    const dlMax = await createPresignedDownloadUrl("finance/proj-1/rab.pdf", 3600);
    expect(dlMax.expiresInSec).toBe(900);

    mockGetSignedUrl.mockClear();
    await expect(
      createPresignedDownloadUrl("../secret.pdf"),
    ).rejects.toThrow(ApiError);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });

  it("throws ConfigError lazily when R2 env vars are missing", async () => {
    delete process.env.R2_PRIVATE_BUCKET;
    await expect(
      createPresignedDownloadUrl("finance/proj-1/rab.pdf"),
    ).rejects.toThrow(ConfigError);
  });
});

describe("Storage Route Handlers — POST /presign-upload & GET /presign-download", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    setR2EnvVars();
    setSupabaseEnvVars();
    resetMocks();
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("allows a reservation owner and medpart submitter to request their uploads", async () => {
    setTableResponder("ticket_reservations", () => ({
      data: {
        id: "res-123", user_id: null, payment_status: "unpaid",
        registration_status: "reserved",
        reservation_expires_at: new Date(Date.now() + 120_000).toISOString(),
      }, error: null,
    }));
    const ticketReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${reservationAccessCookieName("res-123")}=${issueReservationAccess("res-123")}`,
      },
      body: JSON.stringify({
        category: "ticket_payment_proof",
        entityId: "res-123",
        mimeType: "image/jpeg",
        sizeBytes: 120_000,
        fileName: "qris-proof.jpg",
      }),
    });

    const ticketRes = await presignUploadPost(ticketReq);
    expect(ticketRes.status).toBe(200);
    const ticketJson = await ticketRes.json();
    expect(ticketJson.ok).toBe(true);
    expect(ticketJson.data.bucketType).toBe("private");
    expect(ticketJson.data.publicUrl).toBeNull();
    expect(ticketJson.data.objectKey).toMatch(/^tickets\/res-123\//);

    const medpartReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "medpart_submission",
        entityId: "mp-456",
        mimeType: "application/pdf",
        sizeBytes: 500_000,
        fileName: "poster.pdf",
      }),
    });

    const medpartRes = await presignUploadPost(medpartReq);
    expect(medpartRes.status).toBe(200);
    const medpartJson = await medpartRes.json();
    expect(medpartJson.ok).toBe(true);
    expect(medpartJson.data.bucketType).toBe("private");
    expect(medpartJson.data.objectKey).toMatch(/^medpart\/mp-456\//);
  });

  it("denies ticket proof upload without the reservation access cookie", async () => {
    setTableResponder("ticket_reservations", () => ({
      data: {
        id: "res-123", user_id: null, payment_status: "unpaid",
        registration_status: "reserved",
        reservation_expires_at: new Date(Date.now() + 120_000).toISOString(),
      }, error: null,
    }));
    const req = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ category: "ticket_payment_proof", entityId: "res-123",
        mimeType: "image/jpeg", sizeBytes: 120_000, fileName: "proof.jpg" }),
    });
    expect((await presignUploadPost(req)).status).toBe(404);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects wrong MIME (400) and oversize (400) on public uploads BEFORE signing", async () => {
    const badMimeReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "ticket_payment_proof",
        entityId: "res-123",
        mimeType: "application/x-msdownload",
        sizeBytes: 1000,
        fileName: "malware.exe",
      }),
    });

    const res = await presignUploadPost(badMimeReq);
    expect(res.status).toBe(400);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();

    const oversizeReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "ticket_payment_proof",
        entityId: "res-123",
        mimeType: "image/png",
        sizeBytes: 10 * 1024 * 1024,
        fileName: "too-big.png",
      }),
    });

    const res2 = await presignUploadPost(oversizeReq);
    expect(res2.status).toBe(400);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects internal upload categories when unauthenticated (401) or unauthorized (403)", async () => {
    const unauthReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "finance_proposal",
        entityId: "proj-1",
        mimeType: "application/pdf",
        sizeBytes: 50_000,
        fileName: "rab.pdf",
      }),
    });

    const unauthRes = await presignUploadPost(unauthReq);
    expect(unauthRes.status).toBe(401);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();

    // Pure PM for proj-own cannot upload finance_proposal for proj-other or avatar for another user
    setupAuthenticatedUser({
      userId: "pm-1",
      managedProjectIds: ["proj-own"],
    });

    const crossProjReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "finance_proposal",
        entityId: "proj-other",
        mimeType: "application/pdf",
        sizeBytes: 50_000,
        fileName: "rab.pdf",
      }),
    });
    expect((await presignUploadPost(crossProjReq)).status).toBe(403);

    const otherAvatarReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "avatar",
        entityId: "user-other",
        mimeType: "image/png",
        sizeBytes: 50_000,
        fileName: "ava.png",
      }),
    });
    expect((await presignUploadPost(otherAvatarReq)).status).toBe(403);

    // Own avatar allowed
    const ownAvatarReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "avatar",
        entityId: "pm-1",
        mimeType: "image/png",
        sizeBytes: 50_000,
        fileName: "ava.png",
      }),
    });
    expect((await presignUploadPost(ownAvatarReq)).status).toBe(200);

    // Own project finance_proposal allowed
    const ownProjReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "finance_proposal",
        entityId: "proj-own",
        mimeType: "application/pdf",
        sizeBytes: 50_000,
        fileName: "rab.pdf",
      }),
    });
    expect((await presignUploadPost(ownProjReq)).status).toBe(200);

    // Disallowed disbursement upload for PM
    const pmDisburseReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "finance_disbursement_proof",
        entityId: "proj-own",
        mimeType: "image/png",
        sizeBytes: 50_000,
        fileName: "transfer.png",
      }),
    });
    expect((await presignUploadPost(pmDisburseReq)).status).toBe(403);

    // Pure System Admin allowed for cabinet_branding, denied for finance_proposal
    setupAuthenticatedUser({
      userId: "admin-1",
      isSystemAdmin: true,
    });
    const adminBrandingReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "cabinet_branding",
        entityId: "cab-1",
        mimeType: "image/png",
        sizeBytes: 50_000,
        fileName: "logo.png",
      }),
    });
    expect((await presignUploadPost(adminBrandingReq)).status).toBe(200);

    const adminFinanceReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: "finance_proposal",
        entityId: "proj-own",
        mimeType: "application/pdf",
        sizeBytes: 50_000,
        fileName: "rab.pdf",
      }),
    });
    expect((await presignUploadPost(adminFinanceReq)).status).toBe(403);
  });

  it("enforces category permissions for CMS, businesses, operational uploads, and scoped canUploadCategory", () => {
    const medkomStaff = makePerms({
      userId: "staff-medkom",
      assignments: [{ cabinet_id: "cab-1", base_role: "staff", compartment_id: "comp-medkom" }],
    });
    const kakomBisnis = makePerms({
      userId: "kakom-bisnis",
      assignments: [{ cabinet_id: "cab-1", base_role: "kakom", compartment_id: "comp-bisnis" }],
    });
    const ketum = makePerms({
      userId: "ketum-1",
      assignments: [{ cabinet_id: "cab-1", base_role: "ketum" }],
    });
    const sekum = makePerms({
      userId: "sekum-1",
      assignments: [{ cabinet_id: "cab-1", base_role: "sekum" }],
    });
    const mahasiswa = makePerms({
      userId: "mhs-1",
      cadreStatus: "not_verified",
    });
    const bendum = makePerms({
      userId: "bendum-1",
      assignments: [{ cabinet_id: "cab-1", base_role: "bendum" }],
    });
    const pmOwn = makePerms({
      userId: "pm-1",
      projectManagers: [{ project_id: "proj-own", cabinet_id: "cab-1", status: "active" }],
    });
    const pureAdmin = makePerms({
      userId: "admin-1",
      isSystemAdmin: true,
    });

    expect(canUploadCategory(medkomStaff, "article_cover", "art-1")).toBe(true);
    expect(canUploadCategory(medkomStaff, "cms_media", "2026")).toBe(true);
    expect(canUploadCategory(medkomStaff, "achievement_doc", "ach-1")).toBe(true);
    expect(canUploadCategory(medkomStaff, "medpart_qris", "pkg-1")).toBe(true);
    expect(canUploadCategory(medkomStaff, "cabinet_branding", "cab-1")).toBe(false);

    expect(canUploadCategory(mahasiswa, "business_image", "biz-1")).toBe(false);
    expect(canUploadCategory(makePerms({ userId: "kader-1", cadreStatus: "verified" }), "business_image", "biz-1")).toBe(true);

    // Scoped project_logo & lpj_attachment (no Staff, no cross-compartment Kakom bypass)
    expect(canUploadCategory(pmOwn, "project_logo", "proj-own")).toBe(true);
    expect(canUploadCategory(pmOwn, "project_logo", "proj-other")).toBe(false);
    expect(canUploadCategory(kakomBisnis, "project_logo", "proj-bisnis", { projectCompartmentId: "comp-bisnis" })).toBe(true);
    expect(canUploadCategory(kakomBisnis, "project_logo", "proj-medkom", { projectCompartmentId: "comp-medkom" })).toBe(false);
    expect(canUploadCategory(kakomBisnis, "project_logo", "proj-bisnis")).toBe(false);

    expect(canUploadCategory(pmOwn, "lpj_attachment", "proj-own")).toBe(true);
    expect(canUploadCategory(pmOwn, "lpj_attachment", "proj-other")).toBe(false);
    expect(canUploadCategory(kakomBisnis, "lpj_attachment", "proj-bisnis", { projectCompartmentId: "comp-bisnis" })).toBe(true);
    expect(canUploadCategory(kakomBisnis, "lpj_attachment", "proj-medkom", { projectCompartmentId: "comp-medkom" })).toBe(false);
    expect(canUploadCategory(medkomStaff, "lpj_attachment", "proj-medkom", { projectCompartmentId: "comp-medkom" })).toBe(false);

    // correspondence_file excludes Top Management
    expect(canUploadCategory(ketum, "correspondence_file", "req-1")).toBe(false);
    expect(canUploadCategory(sekum, "correspondence_file", "req-1")).toBe(true);
    expect(canUploadCategory(medkomStaff, "correspondence_file", "req-1")).toBe(true);
    expect(canUploadCategory(pmOwn, "correspondence_file", "req-1")).toBe(true);

    // finance_proposal & finance_tx_proof scoped to project/compartment
    expect(canUploadCategory(pmOwn, "finance_proposal", "proj-own")).toBe(true);
    expect(canUploadCategory(pmOwn, "finance_proposal", "proj-other")).toBe(false);
    expect(canUploadCategory(kakomBisnis, "finance_proposal", "comp-bisnis")).toBe(true);
    expect(canUploadCategory(kakomBisnis, "finance_proposal", "proj-bisnis", { projectCompartmentId: "comp-bisnis" })).toBe(true);
    expect(canUploadCategory(kakomBisnis, "finance_proposal", "proj-medkom", { projectCompartmentId: "comp-medkom" })).toBe(false);
    expect(canUploadCategory(medkomStaff, "finance_proposal", "proj-bisnis", { projectCompartmentId: "comp-bisnis" })).toBe(false);
    expect(canUploadCategory(medkomStaff, "finance_proposal", "proj-medkom", { projectCompartmentId: "comp-medkom" })).toBe(true);
    expect(canUploadCategory(medkomStaff, "finance_proposal", "proj-medkom")).toBe(false);
    expect(canUploadCategory(medkomStaff, "finance_proposal", "comp-medkom")).toBe(true);
    expect(canUploadCategory(bendum, "finance_proposal", "proj-other")).toBe(false);

    expect(canUploadCategory(pmOwn, "finance_tx_proof", "proj-own")).toBe(true);
    expect(canUploadCategory(pmOwn, "finance_tx_proof", "proj-other")).toBe(false);
    expect(canUploadCategory(medkomStaff, "finance_tx_proof", "comp-medkom")).toBe(true);
    expect(canUploadCategory(medkomStaff, "finance_tx_proof", "proj-medkom", { projectCompartmentId: "comp-medkom" })).toBe(true);
    expect(canUploadCategory(medkomStaff, "finance_tx_proof", "proj-bisnis", { projectCompartmentId: "comp-bisnis" })).toBe(false);
    expect(canUploadCategory(bendum, "finance_disbursement_proof", "proj-other")).toBe(true);
    expect(canUploadCategory(bendum, "finance_tx_proof", "proj-other")).toBe(true);
    expect(canUploadCategory(bendum, "lpj_attachment", "proj-own")).toBe(false);

    expect(canUploadCategory(pmOwn, "event_poster", "evt-1")).toBe(true);
    expect(canUploadCategory(pmOwn, "event_qris", "evt-1")).toBe(true);
    expect(canUploadCategory(pmOwn, "document_file", "doc-1")).toBe(true);
    expect(canUploadCategory(pureAdmin, "document_file", "doc-1")).toBe(false);
    expect(canUploadCategory(pureAdmin, "correspondence_file", "req-1")).toBe(false);
  });

  it("GET /presign-download rejects unauthenticated (401), traversal (400), cross-project (403), and serves authorized (200)", async () => {
    // 401 unauthenticated
    const unauthRes = await presignDownloadGet(
      new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-own/proof.pdf"),
    );
    expect(unauthRes.status).toBe(401);

    setupAuthenticatedUser({
      userId: "pm-1",
      managedProjectIds: ["proj-own"],
    });

    // 400 path traversal cases
    for (const rawParam of [
      "",
      "../secret.pdf",
      "finance/../../etc/passwd",
      "/leading/slash.pdf",
      "foo\\bar.pdf",
      "%2e%2e/secret.pdf",
      "%252e%252e%252fsecret.pdf",
    ]) {
      const url = `http://localhost/api/v1/storage/presign-download?key=${encodeURIComponent(rawParam)}`;
      const res = await presignDownloadGet(new NextRequest(url));
      expect(res.status).toBe(400);
      expect(mockGetSignedUrl).not.toHaveBeenCalled();
    }

    // Raw single-encoded traversal directly in query string
    const rawEncodedRes = await presignDownloadGet(
      new NextRequest("http://localhost/api/v1/storage/presign-download?key=%2e%2e%2fsecret.pdf"),
    );
    expect(rawEncodedRes.status).toBe(400);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();

    // 403 cross-project
    const crossRes = await presignDownloadGet(
      new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-other/proof.pdf"),
    );
    expect(crossRes.status).toBe(403);
    expect(mockGetSignedUrl).not.toHaveBeenCalled();

    // 200 own project
    setTableResponder("fund_requests", (call) => ({
      data: call.filters.some((f) => f.col === "proposal_key" && f.val === "finance/proj-own/proof.pdf")
        ? { id: "fund-own" } : null,
      error: null,
    }));
    const okRes = await presignDownloadGet(
      new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-own/proof.pdf"),
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.ok).toBe(true);
    expect(okJson.data.expiresInSec).toBe(600);
    expect(okJson.data.downloadUrl).toContain("hipmi-private-vault");
    expect(mockGetSignedUrl).toHaveBeenCalledTimes(1);
  });

  it("handles malformed JSON (400), suspended accounts (403), and missing R2 config (503) in route handlers", async () => {
    const badJsonReq = new NextRequest("http://localhost/api/v1/storage/presign-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });
    expect((await presignUploadPost(badJsonReq)).status).toBe(400);

    setupAuthenticatedUser({
      userId: "susp-1",
      accountStatus: "suspended",
      assignments: [{ base_role: "bendum" }],
    });
    const suspDownload = await presignDownloadGet(
      new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-1/proof.pdf"),
    );
    expect(suspDownload.status).toBe(403);

    setupAuthenticatedUser({
      userId: "bendum-1",
      assignments: [{ base_role: "bendum" }],
    });
    setTableResponder("finance_transactions", (call) => ({
      data: call.filters.some((f) => f.col === "proof_object_key" && f.val === "finance/proj-1/proof.pdf")
        ? { id: "transaction-1" } : null,
      error: null,
    }));
    delete process.env.R2_PRIVATE_BUCKET;
    const missingConfigRes = await presignDownloadGet(
      new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-1/proof.pdf"),
    );
    expect(missingConfigRes.status).toBe(503);
  });

  it("resolves DB project/correspondence/ticket ownership in presign-upload and presign-download routes", async () => {
    const getEqId = (call: QueryCall) =>
      call.filters.find((f) => f.op === "eq" && f.col === "id")?.val;

    const setupOwnershipTables = () => {
      setTableResponder("projects", (call) => {
        const id = getEqId(call);
        if (id === "proj-bisnis") {
          return {
            data: { id: "proj-bisnis", field_id: "field-1", compartment_id: "comp-bisnis" },
            error: null,
          };
        }
        if (id === "proj-medkom") {
          return {
            data: { id: "proj-medkom", field_id: "field-2", compartment_id: "comp-medkom" },
            error: null,
          };
        }
        return { data: null, error: null };
      });

      setTableResponder("correspondence_requests", (call) => {
        if (call.filters.some((f) => f.col === "document_key" && f.val === "correspondence/req-bisnis/surat.pdf")) {
          return { data: { id: "req-bisnis" }, error: null };
        }
        const id = getEqId(call);
        if (id === "req-bisnis") {
          return {
            data: {
              id: "req-bisnis",
              submitter_user_id: "staff-bisnis",
              project_id: "proj-bisnis",
            },
            error: null,
          };
        }
        if (id === "req-medkom") {
          return {
            data: {
              id: "req-medkom",
              submitter_user_id: "staff-medkom",
              project_id: "proj-medkom",
            },
            error: null,
          };
        }
        return { data: null, error: null };
      });

      setTableResponder("ticket_reservations", (call) => {
        if (call.filters.some((f) => f.col === "proof_object_key" && f.val === "tickets/res-bisnis/proof.jpg")) {
          return { data: { id: "res-bisnis" }, error: null };
        }
        const id = getEqId(call);
        if (id === "res-bisnis") {
          return { data: { id: "res-bisnis", event_id: "evt-bisnis" }, error: null };
        }
        if (id === "res-medkom") {
          return { data: { id: "res-medkom", event_id: "evt-medkom" }, error: null };
        }
        return { data: null, error: null };
      });

      setTableResponder("events", (call) => {
        const id = getEqId(call);
        if (id === "evt-bisnis") {
          return {
            data: {
              id: "evt-bisnis",
              project_id: "proj-bisnis",
              lead_organizer_user_id: "lead-bisnis",
            },
            error: null,
          };
        }
        if (id === "evt-medkom") {
          return {
            data: {
              id: "evt-medkom",
              project_id: "proj-medkom",
              lead_organizer_user_id: "lead-medkom",
            },
            error: null,
          };
        }
        return { data: null, error: null };
      });

      setTableResponder("fund_requests", (call) => ({
        data: call.filters.some((f) => f.col === "proposal_key" && f.val === "finance/proj-bisnis/rab.pdf")
          ? { id: "fund-bisnis" } : null,
        error: null,
      }));
      setTableResponder("lpj_reports", (call) => ({
        data: call.filters.some((f) => f.col === "attachment_key" && f.val === "lpj/proj-bisnis/attach.pdf")
          ? { id: "lpj-bisnis" } : null,
        error: null,
      }));
      setTableResponder("medpart_submissions", (call) => ({
        data: call.filters.some((f) => f.col === "payment_proof_key" && f.val === "medpart/sub-1/proof.png")
          ? { id: "sub-1" } : null,
        error: null,
      }));
    };

    // 1. Kakom of comp-bisnis: upload & download scoped via projects lookup
    setupAuthenticatedUser({
      userId: "kakom-bisnis",
      assignments: [{ base_role: "kakom", compartment_id: "comp-bisnis" }],
    });
    setupOwnershipTables();

    expect(
      (
        await presignUploadPost(
          new NextRequest("http://localhost/api/v1/storage/presign-upload", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              category: "lpj_attachment",
              entityId: "proj-bisnis",
              mimeType: "application/pdf",
              sizeBytes: 1000,
              fileName: "lpj.pdf",
            }),
          }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await presignUploadPost(
          new NextRequest("http://localhost/api/v1/storage/presign-upload", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              category: "lpj_attachment",
              entityId: "proj-medkom",
              mimeType: "application/pdf",
              sizeBytes: 1000,
              fileName: "lpj.pdf",
            }),
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-bisnis/rab.pdf"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-medkom/rab.pdf"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=lpj/proj-bisnis/attach.pdf"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=lpj/proj-medkom/attach.pdf"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-bisnis/proof.jpg"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-medkom/proof.jpg"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-missing/proof.jpg"),
        )
      ).status,
    ).toBe(403);

    // 2. Staff of comp-bisnis: denied on lpj_attachment & unrelated correspondence; allowed on own correspondence & compartment finance
    setupAuthenticatedUser({
      userId: "staff-bisnis",
      assignments: [{ base_role: "staff", compartment_id: "comp-bisnis" }],
    });
    setupOwnershipTables();

    expect(
      (
        await presignUploadPost(
          new NextRequest("http://localhost/api/v1/storage/presign-upload", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              category: "lpj_attachment",
              entityId: "proj-bisnis",
              mimeType: "application/pdf",
              sizeBytes: 1000,
              fileName: "lpj.pdf",
            }),
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignUploadPost(
          new NextRequest("http://localhost/api/v1/storage/presign-upload", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              category: "finance_proposal",
              entityId: "proj-bisnis",
              mimeType: "application/pdf",
              sizeBytes: 1000,
              fileName: "rab.pdf",
            }),
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignUploadPost(
          new NextRequest("http://localhost/api/v1/storage/presign-upload", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              category: "finance_proposal",
              entityId: "proj-medkom",
              mimeType: "application/pdf",
              sizeBytes: 1000,
              fileName: "rab.pdf",
            }),
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=correspondence/req-bisnis/surat.pdf"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=correspondence/req-medkom/surat.pdf"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-bisnis/proof.jpg"),
        )
      ).status,
    ).toBe(403);

    // 3. Kabid of field-1: field-scoped LPJ & correspondence download
    setupAuthenticatedUser({
      userId: "kabid-1",
      assignments: [{ base_role: "kabid", field_id: "field-1" }],
    });
    setupOwnershipTables();

    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=lpj/proj-bisnis/attach.pdf"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=lpj/proj-medkom/attach.pdf"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=correspondence/req-bisnis/surat.pdf"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=correspondence/req-medkom/surat.pdf"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-bisnis/proof.jpg"),
        )
      ).status,
    ).toBe(403);

    // 4. Bendum & Ketum: denied on tickets/ download; Ketum denied on correspondence_file upload; Bendum allowed on medpart/ download
    setupAuthenticatedUser({
      userId: "bendum-1",
      assignments: [{ base_role: "bendum" }],
    });
    setupOwnershipTables();
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-bisnis/proof.jpg"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=medpart/sub-1/proof.png"),
        )
      ).status,
    ).toBe(200);

    setupAuthenticatedUser({
      userId: "ketum-1",
      assignments: [{ base_role: "ketum" }],
    });
    setupOwnershipTables();
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-bisnis/proof.jpg"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await presignUploadPost(
          new NextRequest("http://localhost/api/v1/storage/presign-upload", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              category: "correspondence_file",
              entityId: "req-1",
              mimeType: "application/pdf",
              sizeBytes: 1000,
              fileName: "surat.pdf",
            }),
          }),
        )
      ).status,
    ).toBe(403);

    // 5. Lead organizer & direct helper tests
    setupAuthenticatedUser({
      userId: "lead-bisnis",
    });
    setupOwnershipTables();
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-bisnis/proof.jpg"),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/res-medkom/proof.jpg"),
        )
      ).status,
    ).toBe(403);

    expect(
      await resolvePrivateObjectOwnership("tickets/res-bisnis/proof.jpg"),
    ).toEqual({
      eventLeadOrganizerUserId: "lead-bisnis",
      eventProjectId: "proj-bisnis",
      eventCompartmentId: "comp-bisnis",
    });
    expect(
      needsPrivateObjectOwnership(
        makePerms({ userId: "bendum-1", assignments: [{ cabinet_id: "cab-1", base_role: "bendum" }] }),
        "tickets/res-bisnis/proof.jpg",
      ),
    ).toBe(false);
    expect(
      await resolveUploadProjectOwnership(
        makePerms({ userId: "pm-1", projectManagers: [{ project_id: "proj-bisnis", cabinet_id: "cab-1", status: "active" }] }),
        "lpj_attachment",
        "proj-bisnis",
      ),
    ).toBeUndefined();
  });

  it("handles Postgres 22P02 invalid UUID syntax errors cleanly by failing closed with 403 instead of 500", async () => {
    const invalidUuidErr = (id: unknown) => ({
      data: null,
      error: {
        code: "22P02",
        message: `invalid input syntax for type uuid: "${String(id)}"`,
      },
    });

    setupAuthenticatedUser({
      userId: "kakom-bisnis",
      assignments: [{ base_role: "kakom", compartment_id: "comp-bisnis" }],
    });

    setTableResponder("projects", (call) => {
      const id = call.filters.find((f) => f.op === "eq" && f.col === "id")?.val;
      return invalidUuidErr(id);
    });
    setTableResponder("correspondence_requests", (call) => {
      const id = call.filters.find((f) => f.op === "eq" && f.col === "id")?.val;
      return invalidUuidErr(id);
    });
    setTableResponder("ticket_reservations", (call) => {
      const id = call.filters.find((f) => f.op === "eq" && f.col === "id")?.val;
      return invalidUuidErr(id);
    });
    setTableResponder("events", (call) => {
      const id = call.filters.find((f) => f.op === "eq" && f.col === "id")?.val;
      return invalidUuidErr(id);
    });

    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/not-a-uuid/rab.pdf"),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=correspondence/not-a-uuid/surat.pdf"),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=tickets/not-a-uuid/proof.jpg"),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await presignUploadPost(
          new NextRequest("http://localhost/api/v1/storage/presign-upload", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              category: "lpj_attachment",
              entityId: "not-a-uuid",
              mimeType: "application/pdf",
              sizeBytes: 1000,
              fileName: "lpj.pdf",
            }),
          }),
        )
      ).status,
    ).toBe(403);

    // Genuine non-22P02 DB errors must still bubble to 500
    setTableResponder("projects", () => ({
      data: null,
      error: { code: "57014", message: "canceling statement due to statement timeout" },
    }));
    expect(
      (
        await presignDownloadGet(
          new NextRequest("http://localhost/api/v1/storage/presign-download?key=finance/proj-bisnis/rab.pdf"),
        )
      ).status,
    ).toBe(500);
  });
});

describe("Unified 1 MB Image Policy, New Categories & resolvePublicAssetUrl", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    setR2EnvVars();
    setSupabaseEnvVars();
    resetMocks();
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("enforces MAX_STORED_IMAGE_BYTES = 1 MB across all 12 pure-image categories and normalizes medpart_submission to 5 MB", () => {
    expect(MAX_STORED_IMAGE_BYTES).toBe(1024 * 1024);

    const pureImageCategories: UploadCategory[] = [
      "avatar",
      "cabinet_branding",
      "leadership_photo",
      "field_icon",
      "project_logo",
      "project_cover",
      "event_poster",
      "event_qris",
      "article_cover",
      "cms_media",
      "medpart_qris",
      "business_image",
      "dues_qris",
    ];

    for (const cat of pureImageCategories) {
      expect(UPLOAD_POLICIES[cat].maxBytes).toBe(MAX_STORED_IMAGE_BYTES);
      expect(() =>
        validateAndBuildObjectKey({
          category: cat,
          entityId: "entity-1",
          mimeType: "image/webp",
          sizeBytes: MAX_STORED_IMAGE_BYTES,
          fileName: "ok.webp",
        }),
      ).not.toThrow();

      let caught: unknown;
      try {
        validateAndBuildObjectKey({
          category: cat,
          entityId: "entity-1",
          mimeType: "image/webp",
          sizeBytes: MAX_STORED_IMAGE_BYTES + 1,
          fileName: "too-big.webp",
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(400);
      expect((caught as ApiError).code).toBe("FILE_TOO_LARGE");
    }

    expect(UPLOAD_POLICIES.medpart_submission.maxBytes).toBe(5 * 1024 * 1024);
  });

  it("enforces 1 MB image limit with FILE_TOO_LARGE while allowing up to 5 MB PDF and image/webp on hybrid categories", async () => {
    const hybridCategories: UploadCategory[] = [
      "achievement_doc",
      "ticket_payment_proof",
      "medpart_submission",
      "finance_disbursement_proof",
      "finance_tx_proof",
      "dues_payment_proof",
    ];

    for (const cat of hybridCategories) {
      // image/webp <= 1 MB allowed (confirms image/webp in PRIVATE_PROOF_MIMES too)
      expect(() =>
        validateAndBuildObjectKey({
          category: cat,
          entityId: "entity-1",
          mimeType: "image/webp",
          sizeBytes: MAX_STORED_IMAGE_BYTES,
          fileName: "proof.webp",
        }),
      ).not.toThrow();

      // Any image/* > 1 MB rejected with FILE_TOO_LARGE even though policy.maxBytes is 5 MB
      for (const mime of ["image/jpeg", "image/png", "image/webp"]) {
        let caught: unknown;
        try {
          validateAndBuildObjectKey({
            category: cat,
            entityId: "entity-1",
            mimeType: mime,
            sizeBytes: MAX_STORED_IMAGE_BYTES + 1,
            fileName: "oversized-img.png",
          });
        } catch (err) {
          caught = err;
        }
        expect(caught).toBeInstanceOf(ApiError);
        expect((caught as ApiError).status).toBe(400);
        expect((caught as ApiError).code).toBe("FILE_TOO_LARGE");
      }

      // PDF up to 5 MB allowed, > 5 MB rejected with FILE_TOO_LARGE
      expect(() =>
        validateAndBuildObjectKey({
          category: cat,
          entityId: "entity-1",
          mimeType: "application/pdf",
          sizeBytes: 5 * 1024 * 1024,
          fileName: "doc.pdf",
        }),
      ).not.toThrow();

      let caughtPdf: unknown;
      try {
        validateAndBuildObjectKey({
          category: cat,
          entityId: "entity-1",
          mimeType: "application/pdf",
          sizeBytes: 5 * 1024 * 1024 + 1,
          fileName: "oversized.pdf",
        });
      } catch (err) {
        caughtPdf = err;
      }
      expect(caughtPdf).toBeInstanceOf(ApiError);
      expect((caughtPdf as ApiError).status).toBe(400);
      expect((caughtPdf as ApiError).code).toBe("FILE_TOO_LARGE");
    }

    // Route handler enforcement on reservation proof upload
    setTableResponder("ticket_reservations", () => ({
      data: {
        id: "res-webp", user_id: null, payment_status: "unpaid",
        registration_status: "reserved",
        reservation_expires_at: new Date(Date.now() + 120_000).toISOString(),
      }, error: null,
    }));
    const webpOk = await presignUploadPost(
      new NextRequest("http://localhost/api/v1/storage/presign-upload", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${reservationAccessCookieName("res-webp")}=${issueReservationAccess("res-webp")}`,
        },
        body: JSON.stringify({
          category: "ticket_payment_proof",
          entityId: "res-webp",
          mimeType: "image/webp",
          sizeBytes: 450_000,
          fileName: "compressed.webp",
        }),
      }),
    );
    expect(webpOk.status).toBe(200);

    mockGetSignedUrl.mockClear();
    const imgOver1Mb = await presignUploadPost(
      new NextRequest("http://localhost/api/v1/storage/presign-upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category: "ticket_payment_proof",
          entityId: "res-webp",
          mimeType: "image/jpeg",
          sizeBytes: MAX_STORED_IMAGE_BYTES + 1,
          fileName: "uncompressed.jpg",
        }),
      }),
    );
    expect(imgOver1Mb.status).toBe(400);
    const overJson = await imgOver1Mb.json();
    expect(overJson.error.code).toBe("FILE_TOO_LARGE");
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });

  it("authorizes leadership_photo, field_icon, project_cover (with Kakom ownership lookup), and broadened cms_media", async () => {
    const pureAdmin = makePerms({ userId: "admin-1", isSystemAdmin: true });
    const ketum = makePerms({ userId: "ketum-1", assignments: [{ cabinet_id: "cab-1", base_role: "ketum" }] });
    const medkomStaff = makePerms({
      userId: "staff-medkom",
      assignments: [{ cabinet_id: "cab-1", base_role: "staff", compartment_id: "comp-medkom" }],
    });
    const pmOwn = makePerms({
      userId: "pm-1",
      projectManagers: [{ project_id: "proj-own", cabinet_id: "cab-1", status: "active" }],
    });
    const kakomBisnis = makePerms({
      userId: "kakom-bisnis",
      assignments: [{ cabinet_id: "cab-1", base_role: "kakom", compartment_id: "comp-bisnis" }],
    });
    const medpartOnly = makePerms({
      userId: "mp-staff",
      assignments: [{ cabinet_id: "cab-1", base_role: "staff", compartment_id: "comp-mp" }],
      serviceAssignments: [{ cabinet_id: "cab-1", service_key: "medpart", compartment_id: "comp-mp" }],
    });
    const articleOnly = makePerms({
      userId: "art-staff",
      assignments: [{ cabinet_id: "cab-1", base_role: "staff", compartment_id: "comp-art" }],
      serviceAssignments: [{ cabinet_id: "cab-1", service_key: "articles", compartment_id: "comp-art" }],
    });

    // leadership_photo & field_icon: System Admin / canManageCabinets or own-role scoped leadership_photo
    expect(canUploadCategory(pureAdmin, "leadership_photo", "lead-1")).toBe(true);
    expect(canUploadCategory(pureAdmin, "field_icon", "field-1")).toBe(true);
    expect(canUploadCategory(ketum, "leadership_photo", "lead-1")).toBe(false);
    expect(canUploadCategory(ketum, "leadership_photo", "cab-1-ketum")).toBe(true);
    expect(canUploadCategory(ketum, "leadership_photo", "cab-1-waketum")).toBe(false);
    expect(canUploadCategory(medkomStaff, "field_icon", "field-1")).toBe(false);

    // project_cover: same ownership rules as project_logo
    expect(canUploadCategory(pmOwn, "project_cover", "proj-own")).toBe(true);
    expect(canUploadCategory(pmOwn, "project_cover", "proj-other")).toBe(false);
    expect(canUploadCategory(kakomBisnis, "project_cover", "proj-bisnis", { projectCompartmentId: "comp-bisnis" })).toBe(true);
    expect(canUploadCategory(kakomBisnis, "project_cover", "proj-medkom", { projectCompartmentId: "comp-medkom" })).toBe(false);
    expect(canUploadCategory(kakomBisnis, "project_cover", "proj-bisnis")).toBe(false);

    // cms_media: canManageArticles || canReviewMedpart || isSystemAdmin
    expect(canUploadCategory(articleOnly, "cms_media", "2026")).toBe(true);
    expect(canUploadCategory(medpartOnly, "cms_media", "2026")).toBe(true);
    expect(canUploadCategory(pureAdmin, "cms_media", "2026")).toBe(true);
    expect(canUploadCategory(ketum, "cms_media", "2026")).toBe(false);
    expect(canUploadCategory(kakomBisnis, "cms_media", "2026")).toBe(false);

    // Route handler project_cover ownership lookup for Kakom
    setupAuthenticatedUser({
      userId: "kakom-bisnis",
      assignments: [{ base_role: "kakom", compartment_id: "comp-bisnis" }],
    });
    setTableResponder("projects", (call) => {
      const id = call.filters.find((f) => f.op === "eq" && f.col === "id")?.val;
      if (id === "proj-bisnis") {
        return { data: { id: "proj-bisnis", field_id: "field-1", compartment_id: "comp-bisnis" }, error: null };
      }
      if (id === "proj-medkom") {
        return { data: { id: "proj-medkom", field_id: "field-2", compartment_id: "comp-medkom" }, error: null };
      }
      return { data: null, error: null };
    });

    const coverOwnRes = await presignUploadPost(
      new NextRequest("http://localhost/api/v1/storage/presign-upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category: "project_cover",
          entityId: "proj-bisnis",
          mimeType: "image/webp",
          sizeBytes: 300_000,
          fileName: "cover.webp",
        }),
      }),
    );
    expect(coverOwnRes.status).toBe(200);

    const coverOtherRes = await presignUploadPost(
      new NextRequest("http://localhost/api/v1/storage/presign-upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category: "project_cover",
          entityId: "proj-medkom",
          mimeType: "image/webp",
          sizeBytes: 300_000,
          fileName: "cover.webp",
        }),
      }),
    );
    expect(coverOtherRes.status).toBe(403);
  });

  it("resolvePublicAssetUrl handles falsy values, absolute/root paths, R2 object keys, and missing env", () => {
    expect(resolvePublicAssetUrl(null)).toBeNull();
    expect(resolvePublicAssetUrl(undefined)).toBeNull();
    expect(resolvePublicAssetUrl("")).toBeNull();
    expect(resolvePublicAssetUrl("   ")).toBeNull();

    expect(resolvePublicAssetUrl("https://cdn.example.com/a.webp")).toBe("https://cdn.example.com/a.webp");
    expect(resolvePublicAssetUrl("http://localhost:3000/img.png")).toBe("http://localhost:3000/img.png");
    expect(resolvePublicAssetUrl("/placeholder/biz.jpg")).toBe("/placeholder/biz.jpg");

    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "  https://media.hipmitelkom.org///  ";
    expect(resolvePublicAssetUrl("avatars/u-1/ava.webp")).toBe(
      "https://media.hipmitelkom.org/avatars/u-1/ava.webp",
    );

    // Blocked *.r2.dev domains automatically route via same-origin public streamer
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://pub-abc123.r2.dev/";
    expect(resolvePublicAssetUrl("avatars/u-1/ava.webp")).toBe(
      "/api/v1/storage/public?key=avatars%2Fu-1%2Fava.webp",
    );
    expect(resolvePublicAssetUrl("https://pub-abc123.r2.dev/events/e1/poster.jpg")).toBe(
      "/api/v1/storage/public?key=events%2Fe1%2Fposter.jpg",
    );

    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
    expect(resolvePublicAssetUrl("avatars/u-1/ava.webp")).toBeNull();
    expect(resolvePublicAssetUrl("/local/fallback.png")).toBe("/local/fallback.png");
  });

  it("handles server upload proxy (POST /api/v1/storage/upload), public media streamer (GET /api/v1/storage/public), Kakom compartment project_logo/cover, and correspondence images", async () => {
    const kakomBisnis = makePerms({
      userId: "kakom-bisnis",
      assignments: [{ cabinet_id: "cab-1", base_role: "kakom", compartment_id: "comp-bisnis" }],
    });
    const sekum = makePerms({
      userId: "sekum-1",
      assignments: [{ cabinet_id: "cab-1", base_role: "sekum" }],
    });
    expect(canUploadCategory(kakomBisnis, "project_logo", "comp-bisnis")).toBe(true);
    expect(canUploadCategory(kakomBisnis, "project_cover", "comp-bisnis")).toBe(true);
    expect(canUploadCategory(kakomBisnis, "project_logo", "comp-other")).toBe(false);
    expect(canUploadCategory(sekum, "correspondence_file", "req-1")).toBe(true);
    expect(
      validateAndBuildObjectKey({
        category: "correspondence_file",
        entityId: "req-1",
        mimeType: "image/jpeg",
        sizeBytes: 300_000,
        fileName: "scan.jpg",
      }).bucketType,
    ).toBe("private");

    // 1) POST /api/v1/storage/upload proxies authenticated avatar upload straight to R2
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://pub-abc123.r2.dev";
    setupAuthenticatedUser({ userId: "user-42" });
    const avatarForm = new FormData();
    avatarForm.append("category", "avatar");
    avatarForm.append("entityId", "user-42");
    avatarForm.append(
      "file",
      new File([new Uint8Array([10, 20, 30, 40])], "avatar.webp", { type: "image/webp" }),
    );

    const uploadRes = await storageUploadPost(
      new NextRequest("http://localhost/api/v1/storage/upload", {
        method: "POST",
        body: avatarForm,
      }),
    );
    expect(uploadRes.status).toBe(200);
    const uploadJson = (await uploadRes.json()) as {
      ok: boolean;
      data: { objectKey: string; publicUrl: string; bucketType: string };
    };
    expect(uploadJson.ok).toBe(true);
    expect(uploadJson.data.bucketType).toBe("public");
    expect(uploadJson.data.objectKey).toMatch(/^avatars\/user-42\/.+-avatar\.webp$/);
    expect(uploadJson.data.publicUrl).toBe(
      `/api/v1/storage/public?key=${encodeURIComponent(uploadJson.data.objectKey)}`,
    );
    expect(mockS3Send).toHaveBeenCalledTimes(1);

    // 2) GET /api/v1/storage/public streams public object & blocks private vault / traversal
    const pubOk = await storagePublicGet(
      new NextRequest(
        "http://localhost/api/v1/storage/public?key=avatars%2Fuser-42%2Fava.webp",
      ),
    );
    expect(pubOk.status).toBe(200);
    expect(pubOk.headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await pubOk.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));

    const privBlocked = await storagePublicGet(
      new NextRequest(
        "http://localhost/api/v1/storage/public?key=tickets%2Fres-1%2Fproof.jpg",
      ),
    );
    expect(privBlocked.status).toBe(403);

    const travBlocked = await storagePublicGet(
      new NextRequest("http://localhost/api/v1/storage/public?key=..%2Fsecret.png"),
    );
    expect(travBlocked.status).toBe(400);
  });
});
