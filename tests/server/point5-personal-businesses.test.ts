import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireAuth, mockAdminFrom, mockExistingBiz, mockInsertedPayloads, mockUpdatedPayloads } =
  vi.hoisted(() => {
    const mockRequireAuth = vi.fn();
    const mockExistingBiz = { value: null as Record<string, unknown> | null };
    const mockInsertedPayloads: Array<Record<string, unknown>> = [];
    const mockUpdatedPayloads: Array<Record<string, unknown>> = [];

    const mockAdminFrom = vi.fn((_table: string) => {
      let op: "select" | "insert" | "update" | "delete" = "select";
      let payload: Record<string, unknown> = {};
      const builder = {
        select: vi.fn(() => builder),
        insert: vi.fn((p: Record<string, unknown>) => {
          op = "insert";
          payload = p;
          mockInsertedPayloads.push(p);
          return builder;
        }),
        update: vi.fn((p: Record<string, unknown>) => {
          op = "update";
          payload = p;
          mockUpdatedPayloads.push(p);
          return builder;
        }),
        delete: vi.fn(() => {
          op = "delete";
          return builder;
        }),
        eq: vi.fn(() => builder),
        maybeSingle: vi.fn(async () => ({ data: mockExistingBiz.value, error: null })),
        single: vi.fn(async () => ({
          data: { id: "11111111-1111-4111-8111-111111111111", ...mockExistingBiz.value, ...payload },
          error: null,
        })),
        then: (resolve: (val: { data: unknown; error: null }) => unknown) => {
          if (op === "delete") return Promise.resolve({ data: null, error: null }).then(resolve);
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      return builder;
    });

    return {
      mockRequireAuth,
      mockAdminFrom,
      mockExistingBiz,
      mockInsertedPayloads,
      mockUpdatedPayloads,
    };
  });

vi.mock("@/lib/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/http")>()),
  requireAuth: mockRequireAuth,
}));

vi.mock("@/lib/server/r2", () => ({
  resolvePublicAssetUrl: (k: string | null) => (k ? `https://cdn.example.com/${k}` : null),
}));

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}));

import { POST as createBizHandler } from "@/app/api/v1/businesses/route";
import { PATCH as patchBizHandler } from "@/app/api/v1/businesses/[id]/route";
import { POST as submitReviewHandler } from "@/app/api/v1/businesses/[id]/submit-review/route";

const BIZ_ID = "11111111-1111-4111-8111-111111111111";

describe("Point 5 — Personal Area Business CRUD, Ownership & Submit Review", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExistingBiz.value = null;
    mockInsertedPayloads.length = 0;
    mockUpdatedPayloads.length = 0;
  });

  it("POST /api/v1/businesses rejects non-cadre with 403 and inserts canonical draft columns for cadre", async () => {
    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-1",
      perms: { canAccessKeanggotaan: false, canManageBusinesses: false },
    });
    const forbiddenReq = new NextRequest("http://localhost:3000/api/v1/businesses", {
      method: "POST",
      body: JSON.stringify({ name: "Warung Kopi", category: "Kuliner & F&B" }),
    });
    expect((await createBizHandler(forbiddenReq)).status).toBe(403);

    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-cadre",
      perms: { canAccessKeanggotaan: true, canManageBusinesses: false },
    });
    const okReq = new NextRequest("http://localhost:3000/api/v1/businesses", {
      method: "POST",
      body: JSON.stringify({
        name: "Kopi Telkom",
        category: "Kuliner & F&B",
        description: "Kopi susu kekinian",
        contact_public: "08123456789",
        social_links: [{ platform: "Instagram", url: "https://instagram.com/kopitelkom" }],
      }),
    });
    const res = await createBizHandler(okReq);
    expect(res.status).toBe(201);
    expect(mockInsertedPayloads[0]).toMatchObject({
      owner_user_id: "u-cadre",
      name: "Kopi Telkom",
      review_status: "draft",
      publication_status: "unpublished",
    });
  });

  it("PATCH /api/v1/businesses/[id] enforces ownership, blocks owner status tampering, and blocks publishing unapproved business", async () => {
    mockExistingBiz.value = {
      id: BIZ_ID,
      owner_user_id: "u-owner",
      review_status: "draft",
      publication_status: "unpublished",
    };

    // Other user blocked with 403
    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-other",
      perms: { canManageBusinesses: false },
    });
    const otherReq = new NextRequest(`http://localhost:3000/api/v1/businesses/${BIZ_ID}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "Hacked" }),
    });
    expect((await patchBizHandler(otherReq, { params: Promise.resolve({ id: BIZ_ID }) })).status).toBe(403);

    // Owner cannot set review_status directly
    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-owner",
      perms: { canManageBusinesses: false },
    });
    const tamperReq = new NextRequest(`http://localhost:3000/api/v1/businesses/${BIZ_ID}`, {
      method: "PATCH",
      body: JSON.stringify({ review_status: "approved" }),
    });
    expect((await patchBizHandler(tamperReq, { params: Promise.resolve({ id: BIZ_ID }) })).status).toBe(403);

    // Owner can update own name/description
    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-owner",
      perms: { canManageBusinesses: false },
    });
    const ownerReq = new NextRequest(`http://localhost:3000/api/v1/businesses/${BIZ_ID}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "Kopi Telkom Updated", description: "Deskripsi baru" }),
    });
    expect((await patchBizHandler(ownerReq, { params: Promise.resolve({ id: BIZ_ID }) })).status).toBe(200);
    expect(mockUpdatedPayloads[0]).toEqual({
      name: "Kopi Telkom Updated",
      description: "Deskripsi baru",
    });

    // Curator cannot publish draft business without approval
    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-curator",
      perms: { canManageBusinesses: true },
    });
    const pubReq = new NextRequest(`http://localhost:3000/api/v1/businesses/${BIZ_ID}`, {
      method: "PATCH",
      body: JSON.stringify({ publication_status: "published" }),
    });
    expect((await patchBizHandler(pubReq, { params: Promise.resolve({ id: BIZ_ID }) })).status).toBe(409);
  });

  it("POST /api/v1/businesses/[id]/submit-review enforces owner & transitions draft to pending_review", async () => {
    mockExistingBiz.value = {
      id: BIZ_ID,
      owner_user_id: "u-owner",
      review_status: "draft",
    };

    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-other",
      perms: { canManageBusinesses: false },
    });
    const crossRes = await submitReviewHandler(
      new NextRequest(`http://localhost:3000/api/v1/businesses/${BIZ_ID}/submit-review`, { method: "POST" }),
      { params: Promise.resolve({ id: BIZ_ID }) },
    );
    expect(crossRes.status).toBe(403);

    mockRequireAuth.mockResolvedValueOnce({
      userId: "u-owner",
      perms: { canManageBusinesses: false },
    });
    const okRes = await submitReviewHandler(
      new NextRequest(`http://localhost:3000/api/v1/businesses/${BIZ_ID}/submit-review`, { method: "POST" }),
      { params: Promise.resolve({ id: BIZ_ID }) },
    );
    expect(okRes.status).toBe(200);
    expect(mockUpdatedPayloads[0]).toEqual({
      review_status: "in_review",
      publication_status: "unpublished",
    });
  });
});
