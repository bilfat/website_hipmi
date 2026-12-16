import { describe, expect, it } from "vitest";
import { computeServerPermissions, type PermissionContextInput } from "@/lib/server/permissions";
import {
  buildScopedContextData,
  canUseOfficerAssistant,
  type AiRawCabinetSnapshot,
} from "@/lib/server/ai-context";

function makePerms(overrides: Partial<PermissionContextInput> = {}) {
  return computeServerPermissions({
    userId: "user-1",
    email: "pengurus@hipmi.test",
    accountStatus: "active",
    cadreStatus: "verified",
    isSystemAdmin: false,
    activeCabinetId: "cab-1",
    assignments: [],
    projectManagers: [],
    serviceAssignments: [
      { cabinet_id: "cab-1", service_key: "cadres", compartment_id: "comp-psdm", field_id: "field-1" },
      { cabinet_id: "cab-1", service_key: "businesses", compartment_id: "comp-ekraf", field_id: "field-2" },
    ],
    compartments: [
      { id: "comp-psdm", cabinet_id: "cab-1", field_id: "field-1" },
      { id: "comp-adkeska", cabinet_id: "cab-1", field_id: "field-1" },
      { id: "comp-ekraf", cabinet_id: "cab-1", field_id: "field-2" },
    ],
    lpjReviewerScope: "both",
    ...overrides,
  });
}

const SAMPLE_SNAPSHOT: AiRawCabinetSnapshot = {
  cabinet: { id: "cab-1", name: "Arthakarsa", period_label: "2026/2027" },
  fields: [
    { id: "field-1", code: "B-01", name: "Bidang 1: Organisasi & Kaderisasi" },
    { id: "field-2", code: "B-04", name: "Bidang 4: Ekonomi Kreatif" },
  ],
  compartments: [
    { id: "comp-psdm", field_id: "field-1", code: "PSDM", name: "Kompartemen PSDM" },
    { id: "comp-adkeska", field_id: "field-1", code: "ADKESKA", name: "Kompartemen ADKESKA" },
    { id: "comp-ekraf", field_id: "field-2", code: "EKRAF", name: "Kompartemen Pengembangan Bisnis" },
  ],
  projects: [
    {
      id: "proj-1",
      field_id: "field-1",
      compartment_id: "comp-psdm",
      name: "Young Entrepreneur Camp",
      operational_status: "ongoing",
      start_date: "2026-08-01",
      main_event_date: "2026-09-01",
      target_date: "2026-09-10",
      latest_progress: "Persiapan materi YEC",
    },
    {
      id: "proj-2",
      field_id: "field-2",
      compartment_id: "comp-ekraf",
      name: "HIPMI Market Expo",
      operational_status: "ongoing",
      start_date: "2026-10-01",
      main_event_date: "2026-11-01",
      target_date: "2026-11-10",
      latest_progress: "Kurasi tenant",
    },
  ],
  correspondenceActivities: [
    {
      id: "act-1",
      scope_type: "compartment",
      field_id: "field-1",
      compartment_id: "comp-psdm",
      project_id: null,
      unit_name: "Kompartemen PSDM",
      activity_name: "Upgrading Kader",
      activity_date: "2026-08-15",
    },
    {
      id: "act-2",
      scope_type: "project",
      field_id: "field-2",
      compartment_id: "comp-ekraf",
      project_id: "proj-2",
      unit_name: "HIPMI Market Expo",
      activity_name: "Expo Utama",
      activity_date: "2026-11-01",
    },
  ],
  correspondenceRequests: [
    {
      id: "req-1",
      document_type: "proposal_kegiatan",
      field_id: "field-1",
      compartment_id: "comp-psdm",
      project_id: "proj-1",
      unit_name: "Kompartemen PSDM",
      title: "Proposal YEC 2026",
      routing: "Internal",
      status: "submitted",
      reviewer_notes: null,
      created_at: "2026-08-01T00:00:00Z",
    },
    {
      id: "req-2",
      document_type: "lpj",
      field_id: "field-2",
      compartment_id: "comp-ekraf",
      project_id: "proj-2",
      unit_name: "HIPMI Market Expo",
      title: "LPJ Market Expo",
      routing: "Internal",
      status: "revision_needed",
      reviewer_notes: "Lampirkan nota",
      created_at: "2026-11-05T00:00:00Z",
    },
  ],
  financeTransactions: [
    {
      id: "tx-cab",
      wallet_scope: "cabinet",
      field_id: null,
      compartment_id: null,
      project_id: null,
      type: "income",
      amount: 10_000_000,
      status: "posted",
      activity_name: "Kas Pusat",
      category: "Iuran",
      tx_date: "2026-07-01",
    },
    {
      id: "tx-psdm",
      wallet_scope: "unit",
      field_id: "field-1",
      compartment_id: "comp-psdm",
      project_id: null,
      type: "income",
      amount: 2_000_000,
      status: "posted",
      activity_name: "Kas PSDM",
      category: "Dana Unit",
      tx_date: "2026-08-02",
    },
    {
      id: "tx-ekraf",
      wallet_scope: "unit",
      field_id: "field-2",
      compartment_id: "comp-ekraf",
      project_id: "proj-2",
      type: "expense",
      amount: 3_500_000,
      status: "posted",
      activity_name: "Sewa Booth",
      category: "Operasional",
      tx_date: "2026-10-10",
    },
  ],
  events: [
    {
      id: "evt-1",
      field_id: "field-1",
      compartment_id: "comp-psdm",
      project_id: "proj-1",
      title: "Talkshow YEC",
      organizer_unit: "Kompartemen PSDM",
      schedule_start: "2026-09-01T09:00:00Z",
      location: "Auditorium Telkom",
      status: "published",
      sold_count: 85,
      revenue_total: 4_250_000,
    },
    {
      id: "evt-2",
      field_id: "field-2",
      compartment_id: "comp-ekraf",
      project_id: "proj-2",
      title: "Bazaar Ekraf",
      organizer_unit: "Kompartemen Pengembangan Bisnis",
      schedule_start: "2026-11-01T09:00:00Z",
      location: "Telkom Convention Hall",
      status: "published",
      sold_count: 40,
      revenue_total: 8_000_000,
    },
  ],
  calendarEvents: [
    {
      id: "cal-1",
      title: "Rapat Bidang 1",
      category: "Rapat",
      start_time: "2026-08-10T13:00:00Z",
      location: "Ruang A",
      field_id: "field-1",
      compartment_id: null,
      project_id: null,
    },
    {
      id: "cal-2",
      title: "Rapat Ekraf",
      category: "Rapat",
      start_time: "2026-10-12T13:00:00Z",
      location: "Ruang B",
      field_id: "field-2",
      compartment_id: "comp-ekraf",
      project_id: null,
    },
  ],
  duesSummary: {
    termCount: 3,
    paidConfirmedCount: 15,
    pendingReviewCount: 2,
    collectedAmount: 4_500_000,
  },
  specialServicesSummary: {
    cadreRegistryCount: 120,
    verifiedCadresCount: 98,
    businessesPublishedCount: 18,
    businessesReviewCount: 4,
    companiesCount: 14,
    companyNamesPreview: ["PT Mitra Nusantara"],
  },
};

describe("Officer AI Assistant — Access & Strict Role Scope Filtering", () => {
  it("allows active officers/PMs and blocks regular personal-only members", () => {
    const personalMember = makePerms({ assignments: [] });
    expect(canUseOfficerAssistant(personalMember)).toBe(false);

    const suspendedOfficer = makePerms({
      accountStatus: "suspended",
      assignments: [{ cabinet_id: "cab-1", base_role: "kabid", field_id: "field-1" }],
    });
    expect(canUseOfficerAssistant(suspendedOfficer)).toBe(false);

    const kabid = makePerms({
      assignments: [{ cabinet_id: "cab-1", base_role: "kabid", field_id: "field-1" }],
    });
    expect(canUseOfficerAssistant(kabid)).toBe(true);
  });

  it("restricts Kabid context strictly to managed field and subordinate compartments", () => {
    const kabid = makePerms({
      assignments: [{ cabinet_id: "cab-1", base_role: "kabid", field_id: "field-1" }],
    });
    const { scope, contextPayload } = buildScopedContextData(kabid, SAMPLE_SNAPSHOT);

    expect(scope.tier).toBe("field");
    expect(contextPayload.fields).toEqual(["B-01: Bidang 1: Organisasi & Kaderisasi"]);
    expect(contextPayload.compartments).toEqual([
      "PSDM: Kompartemen PSDM",
      "ADKESKA: Kompartemen ADKESKA",
    ]);
    expect(contextPayload.projects).toEqual([
      expect.objectContaining({ name: "Young Entrepreneur Camp" }),
    ]);
    expect(contextPayload.events).toEqual([
      expect.objectContaining({ title: "Talkshow YEC" }),
    ]);
    const finSummary = contextPayload.financeSummary as Record<string, unknown>;
    expect(finSummary.cabinetWallet).toBeUndefined();
    expect((finSummary.unitAndProjectWallet as { balance: string }).balance).toBe("Rp 2.000.000");

    const services = contextPayload.specialServicesSummary as Record<string, unknown>;
    expect(services.cadres).toBeDefined();
    expect(services.businesses).toBeUndefined();
  });

  it("restricts Kakom context strictly to their compartment & projects", () => {
    const kakom = makePerms({
      assignments: [
        { cabinet_id: "cab-1", base_role: "kakom", field_id: "field-1", compartment_id: "comp-adkeska" },
      ],
    });
    const { scope, contextPayload } = buildScopedContextData(kakom, SAMPLE_SNAPSHOT);

    expect(scope.tier).toBe("compartment");
    expect(contextPayload.fields).toEqual([]);
    expect(contextPayload.compartments).toEqual(["ADKESKA: Kompartemen ADKESKA"]);
    expect(contextPayload.projects).toEqual([]);
    expect(contextPayload.events).toEqual([]);
  });

  it("grants full active cabinet scope to Sekum, Bendum, Ketum, Waketum, and Sekjen", () => {
    for (const role of ["ketum", "waketum", "sekjen", "sekum", "bendum"] as const) {
      const exec = makePerms({
        assignments: [{ cabinet_id: "cab-1", base_role: role }],
      });
      const { scope, contextPayload } = buildScopedContextData(exec, SAMPLE_SNAPSHOT);
      expect(scope.tier).toBe("cabinet_full");
      expect(contextPayload.projectsCount).toBe(2);
      const finSummary = contextPayload.financeSummary as Record<string, unknown>;
      expect(finSummary.cabinetWallet).toBeDefined();
      expect(finSummary.cabinetDues).toBeDefined();
    }
  });
});
