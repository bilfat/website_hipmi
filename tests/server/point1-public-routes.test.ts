import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { mockFrom, mockRequireAuth, setRows } = vi.hoisted(() => {
  let rows: Record<string, Array<Record<string, unknown>>> = {};
  const setRows = (table: string, data: Array<Record<string, unknown>>) => { rows[table] = data; };
  const mockRequireAuth = vi.fn();
  const mockFrom = vi.fn((table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const builder = {
      select: vi.fn(() => builder), order: vi.fn(() => builder),
      eq: vi.fn((column: string, value: unknown) => {
        filters.push((row) => row[column] === value); return builder;
      }),
      in: vi.fn((column: string, values: unknown[]) => {
        filters.push((row) => values.includes(row[column])); return builder;
      }),
      then: (resolve: (result: { data: unknown[]; error: null }) => unknown) =>
        Promise.resolve({ data: (rows[table] ?? []).filter((row) => filters.every((filter) => filter(row))), error: null }).then(resolve),
    };
    return builder;
  });
  return { mockFrom, mockRequireAuth, setRows };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: () => ({ from: mockFrom }),
}));
vi.mock("@/lib/server/http", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/server/http")>(),
  requireAuth: mockRequireAuth,
}));

import { GET as listBusinesses } from "@/app/api/v1/businesses/route";
import { GET as listEvents } from "@/app/api/v1/events/route";
import { ApiError } from "@/lib/server/http";

describe("Poin 1: response publik", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("requires a curator for the private business list", async () => {
    mockRequireAuth.mockRejectedValue(new ApiError(401, "Authentication required", "UNAUTHORIZED"));
    const response = await listBusinesses(new NextRequest("http://localhost/api/v1/businesses"));
    expect(response.status).toBe(401);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns only approved published businesses without owner or review notes", async () => {
    setRows("cadre_businesses", [
      { id: "public", name: "Toko Kader", review_status: "approved", publication_status: "published",
        owner_user_id: "private-owner", reviewer_notes: "internal", contact_public: "public-contact" },
      { id: "draft", name: "Draf", review_status: "in_review", publication_status: "unpublished" },
    ]);
    const response = await listBusinesses(new NextRequest("http://localhost/api/v1/businesses?public=true"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.businesses.map((row: { id: string }) => row.id)).toEqual(["public"]);
    expect(body.data.businesses[0].owner_user_id).toBeUndefined();
    expect(body.data.businesses[0].reviewer_notes).toBeUndefined();
    expect(mockRequireAuth).not.toHaveBeenCalled();
  });

  it("keeps internal events and draft ticket types out of the public list", async () => {
    setRows("events", [
      { id: "visible", visibility: "public", status: "published", title: "Acara Publik",
        lead_organizer_user_id: "private-user", event_ticket_types: [
          { id: "open", status: "open", price: 0 }, { id: "draft-type", status: "draft", price: 10 },
        ] },
      { id: "draft", visibility: "public", status: "draft" },
      { id: "internal", visibility: "internal", status: "published" },
    ]);
    const response = await listEvents(new NextRequest("http://localhost/api/v1/events?public=true"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.events.map((row: { id: string }) => row.id)).toEqual(["visible"]);
    expect(body.data.events[0].event_ticket_types.map((row: { id: string }) => row.id)).toEqual(["open"]);
    expect(body.data.events[0].lead_organizer_user_id).toBeUndefined();
  });
});
