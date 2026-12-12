import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRpc, mockAdminFrom, mockSubmissionRow } = vi.hoisted(() => {
  const mockSubmissionRow = {
    value: null as Record<string, unknown> | null,
  };
  const mockRpc = vi.fn(() => Promise.resolve({ data: true, error: null }));

  const mockAdminFrom = vi.fn((table: string) => {
    const builder = {
      select: vi.fn(() => builder),
      ilike: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => {
        if (table === "medpart_submissions") {
          return { data: mockSubmissionRow.value, error: null };
        }
        return { data: null, error: null };
      }),
    };
    return builder;
  });

  return { mockRpc, mockAdminFrom, mockSubmissionRow };
});

vi.mock("@/lib/server/rate-limit", () => ({
  enforcePublicRateLimit: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
    rpc: mockRpc,
  })),
  createSupabaseServerClient: vi.fn(),
}));

import { GET as trackMedpartHandler } from "@/app/api/v1/medpart/track/route";

describe("Point 3 — Public Portal APIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSubmissionRow.value = null;
    mockRpc.mockResolvedValue({ data: true, error: null });
  });

  it("GET /api/v1/medpart/track rejects missing email ownership proof with 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/v1/medpart/track?code=MP-1234ABCD");
    const res = await trackMedpartHandler(req);
    expect(res.status).toBe(400);
  });

  it("GET /api/v1/medpart/track returns 404 when tracking code + email do not match", async () => {
    mockSubmissionRow.value = null;
    const req = new NextRequest(
      "http://localhost:3000/api/v1/medpart/track?code=MP-1234ABCD&email=wrong@example.com",
    );
    const res = await trackMedpartHandler(req);
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error.code).toBe("MEDPART_NOT_FOUND");
  });

  it("GET /api/v1/medpart/track returns sanitized non-PII status when code + email match", async () => {
    mockSubmissionRow.value = {
      tracking_code: "MP-AABBCCDD",
      applicant_name: "Andi",
      organization: "BEM Tel-U",
      event_name: "Tech Expo 2026",
      package_type: "Berbayar",
      package_name_snapshot: "Paket Premium",
      amount: 250000,
      requested_publish_date: "2026-12-20",
      status: "revision_needed",
      reviewer_notes: "Mohon perbesar logo HIPMI",
      published_at: null,
      created_at: "2026-12-12T10:00:00.000Z",
    };

    const req = new NextRequest(
      "http://localhost:3000/api/v1/medpart/track?code=MP-AABBCCDD&email=pic@bem.ac.id",
    );
    const res = await trackMedpartHandler(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.submission.tracking_code).toBe("MP-AABBCCDD");
    expect(json.data.submission.package_name_snapshot).toBe("Paket Premium");
    expect(json.data.submission.reviewer_notes).toBe("Mohon perbesar logo HIPMI");
    expect(json.data.submission).not.toHaveProperty("contact_email");
    expect(json.data.submission).not.toHaveProperty("contact_phone");
    expect(json.data.submission).not.toHaveProperty("payment_proof_key");
  });
});
