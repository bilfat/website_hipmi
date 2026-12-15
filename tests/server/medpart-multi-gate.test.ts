import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeServerPermissions, type ServerPermissions } from "@/lib/server/permissions";

const {
  mockAuth,
  mockAdminFrom,
  mockPkgRow,
  mockSubRow,
  mockUpdateCapture,
} = vi.hoisted(() => {
  const mockPkgRow = {
    value: null as Record<string, unknown> | null,
  };
  const mockSubRow = {
    value: null as Record<string, unknown> | null,
  };
  const mockUpdateCapture = {
    payload: null as Record<string, unknown> | null,
  };
  const mockAuth = {
    value: null as { userId: string; email: string; perms: ServerPermissions } | null,
  };

  const mockAdminFrom = vi.fn((table: string) => {
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      ilike: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      order: vi.fn(() => builder),
      insert: vi.fn((payload: Record<string, unknown>) => ({
        select: vi.fn(() => ({
          single: vi.fn(async () => ({
            data: { id: "new-sub-id", created_at: "2026-12-15T00:00:00Z", ...payload },
            error: null,
          })),
        })),
      })),
      update: vi.fn((payload: Record<string, unknown>) => {
        mockUpdateCapture.payload = payload;
        return {
          eq: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => ({
                data: { ...(mockSubRow.value ?? {}), ...payload },
                error: null,
              })),
            })),
          })),
        };
      }),
      maybeSingle: vi.fn(async () => {
        if (table === "medpart_packages") return { data: mockPkgRow.value, error: null };
        if (table === "medpart_submissions") return { data: mockSubRow.value, error: null };
        return { data: null, error: null };
      }),
      single: vi.fn(async () => {
        if (table === "medpart_submissions") return { data: mockSubRow.value, error: null };
        return { data: null, error: null };
      }),
    };
    return builder;
  });

  return { mockAuth, mockAdminFrom, mockPkgRow, mockSubRow, mockUpdateCapture };
});

vi.mock("@/lib/server/rate-limit", () => ({
  enforcePublicRateLimit: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/server/brevo", () => ({
  sendBrevoEmail: vi.fn(() => Promise.resolve({ messageId: "mock-msg" })),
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
  createSupabaseServerClient: vi.fn(),
}));

import { PATCH as reviewMedpartHandler } from "@/app/api/v1/medpart/submissions/[id]/route";
import { GET as trackMedpartHandler } from "@/app/api/v1/medpart/track/route";
import { POST as resubmitMedpartHandler } from "@/app/api/v1/medpart/resubmit/route";

const SUB_ID = "11111111-1111-4111-8111-111111111111";

describe("Media Partner multi-gate review & resubmission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateCapture.payload = null;
    mockPkgRow.value = {
      qris_image_key: "cms/medpart/pkg-1/qris.webp",
      qris_note: "a.n HIPMI",
      requirements: "Follow IG",
      requirement_items: ["Follow IG"],
    };
    mockAuth.value = {
      userId: "medkom-user-1",
      email: "medkom@telkom.ac.id",
      perms: computeServerPermissions({
        userId: "medkom-user-1",
        email: "medkom@telkom.ac.id",
        accountStatus: "active",
        cadreStatus: "verified",
        isSystemAdmin: false,
        activeCabinetId: "cab-1",
        assignments: [
          {
            base_role: "kakom",
            cabinet_id: "cab-1",
            compartment_id: "comp-medkom",
            status: "active",
          },
        ],
        projectManagers: [],
        serviceAssignments: [{ service_key: "medpart", compartment_id: "comp-medkom" }],
      }),
    };
  });

  it("blocks approve_document with 422 GATE1_REQUIRED if paid submission payment is not yet approved", async () => {
    mockSubRow.value = {
      id: SUB_ID,
      tracking_code: "MP-AABBCC11",
      applicant_name: "Budi",
      organization: "HIMA",
      contact_email: "budi@example.com",
      contact_phone: "081234567",
      event_name: "Tech Summit",
      package_type: "Berbayar",
      package_name_snapshot: "Gold",
      amount: 100000,
      requested_publish_date: "2026-12-25",
      payment_proof_key: "medpart/1/proof.webp",
      payment_status: "pending",
      requirement_status: "not_required",
      document_status: "pending",
      status: "pending_review",
    };

    const req = new NextRequest(`http://localhost:3000/api/v1/medpart/submissions/${SUB_ID}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "approve_document" }),
      headers: { "content-type": "application/json" },
    });
    const res = await reviewMedpartHandler(req, { params: Promise.resolve({ id: SUB_ID }) });
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.error.code).toBe("GATE1_REQUIRED");
  });

  it("moves submission to approved (Antrian Publikasi) after payment and document are approved", async () => {
    mockSubRow.value = {
      id: SUB_ID,
      tracking_code: "MP-AABBCC11",
      applicant_name: "Budi",
      organization: "HIMA",
      contact_email: "budi@example.com",
      contact_phone: "081234567",
      event_name: "Tech Summit",
      package_type: "Berbayar",
      package_name_snapshot: "Gold",
      amount: 100000,
      requested_publish_date: "2026-12-25",
      payment_proof_key: "medpart/1/proof.webp",
      payment_status: "approved",
      requirement_status: "not_required",
      document_status: "pending",
      status: "payment_verified",
    };

    const req = new NextRequest(`http://localhost:3000/api/v1/medpart/submissions/${SUB_ID}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "approve_document" }),
      headers: { "content-type": "application/json" },
    });
    const res = await reviewMedpartHandler(req, { params: Promise.resolve({ id: SUB_ID }) });
    expect(res.status).toBe(200);
    expect(mockUpdateCapture.payload?.document_status).toBe("approved");
    expect(mockUpdateCapture.payload?.status).toBe("approved");
  });

  it("tracks submission by code + event_name without leaking contact PII", async () => {
    mockSubRow.value = {
      id: SUB_ID,
      package_id: "pkg-1",
      tracking_code: "MP-AABBCC11",
      applicant_name: "Budi",
      organization: "HIMA",
      contact_email: "budi@example.com",
      contact_phone: "081234567",
      event_instagram: "@techsummit",
      event_name: "Tech Summit",
      package_type: "Berbayar",
      package_name_snapshot: "Gold",
      amount: 100000,
      requested_publish_date: "2026-12-25",
      proposal_link: "https://drive.google.com/proposal",
      poster_link: "https://drive.google.com/poster",
      event_description: "Annual summit",
      payment_status: "rejected",
      payment_reject_reason: "Nominal tidak sesuai",
      requirement_status: "not_required",
      document_status: "pending",
      status: "rejected",
    };

    const req = new NextRequest(
      "http://localhost:3000/api/v1/medpart/track?code=MP-AABBCC11&event_name=Tech%20Summit",
    );
    const res = await trackMedpartHandler(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.submission.payment_status).toBe("rejected");
    expect(json.data.submission.payment_reject_reason).toBe("Nominal tidak sesuai");
    expect(json.data.submission).not.toHaveProperty("contact_email");
    expect(json.data.submission).not.toHaveProperty("contact_phone");
  });

  it("allows payment proof resubmission only when payment_status is rejected and rejects approved ones", async () => {
    mockSubRow.value = {
      id: SUB_ID,
      tracking_code: "MP-AABBCC11",
      event_name: "Tech Summit",
      package_type: "Berbayar",
      payment_status: "rejected",
      requirement_status: "not_required",
      document_status: "pending",
      status: "rejected",
    };

    const reqOk = new NextRequest("http://localhost:3000/api/v1/medpart/resubmit", {
      method: "POST",
      body: JSON.stringify({
        tracking_code: "MP-AABBCC11",
        current_event_name: "Tech Summit",
        resubmit_type: "payment",
        payment_proof_key: "medpart/repay/proof2.webp",
      }),
      headers: { "content-type": "application/json" },
    });
    const resOk = await resubmitMedpartHandler(reqOk);
    expect(resOk.status).toBe(200);
    expect(mockUpdateCapture.payload?.payment_status).toBe("pending");
    expect(mockUpdateCapture.payload?.payment_reject_reason).toBeNull();

    // Now simulate already approved -> 409 RESUBMIT_NOT_ALLOWED
    mockSubRow.value.payment_status = "approved";
    const reqBlocked = new NextRequest("http://localhost:3000/api/v1/medpart/resubmit", {
      method: "POST",
      body: JSON.stringify({
        tracking_code: "MP-AABBCC11",
        current_event_name: "Tech Summit",
        resubmit_type: "payment",
        payment_proof_key: "medpart/repay/proof3.webp",
      }),
      headers: { "content-type": "application/json" },
    });
    const resBlocked = await resubmitMedpartHandler(reqBlocked);
    expect(resBlocked.status).toBe(409);
  });
});
