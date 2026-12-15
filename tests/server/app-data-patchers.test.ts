import { describe, expect, it } from "vitest";
import type { BootstrapPayload } from "@/types/bootstrap";
import {
  executeOptimisticSliceUpdate,
  isPublicMirroredSlice,
  normalizeCorrespondenceFromApi,
  normalizeEventFromApi,
  normalizeFieldFromApi,
  normalizeFinanceTxFromApi,
  normalizeFundRequestFromApi,
  normalizeProjectFromApi,
  patchEntityInSlice,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";

function createMinimalPayload(): BootstrapPayload {
  return {
    authenticated: true,
    activeCabinetId: "cab-1",
    currentUser: null,
    permissions: null,
    faculties: [],
    cabinets: [],
    leadershipProfiles: [],
    fields: [],
    compartments: [],
    masterPositions: [],
    cabinetAssignments: [],
    cabinetServiceAssignments: [],
    projects: [],
    projectManagers: [],
    projectRoster: [],
    projectProgressNotes: [],
    projectTasks: [
      {
        id: "task-1",
        project_id: "proj-1",
        title: "Tugas Awal",
        description: "",
        status: "To Do",
        created_at: "2026-12-14T00:00:00Z",
        updated_at: "2026-12-14T00:00:00Z",
      },
    ],
    plenoNotes: [],
    calendarEvents: [],
    events: [],
    ticketTypes: [],
    reservations: [],
    issuedTickets: [],
    correspondenceTemplates: [],
    correspondenceActivities: [],
    correspondenceRequests: [],
    fundRequests: [],
    transactions: [],
    documents: [],
    lpjReports: [],
    businesses: [],
    companies: [],
    articles: [],
    achievements: [],
    medpartPackages: [],
    medpartSubmissions: [],
    feedbackSubmissions: [],
    cmsSettings: {},
    mediaAssets: [],
    notifications: [],
    activityLogs: [],
    auditLogs: [],
    cadreRegistry: [],
    users: [],
    duesSummary: null,
  };
}

describe("app-data-patchers", () => {
  it("upserts, patches, and removes entities deterministically without duplicates", () => {
    const initial = [
      { id: "a", title: "Alpha" },
      { id: "b", title: "Beta" },
    ];

    const updated = upsertEntityInSlice(initial, { id: "b", title: "Beta Rev" });
    expect(updated).toEqual([
      { id: "a", title: "Alpha" },
      { id: "b", title: "Beta Rev" },
    ]);

    const prepended = upsertEntityInSlice(updated, { id: "c", title: "Gamma" }, "prepend");
    expect(prepended.map((x) => x.id)).toEqual(["c", "a", "b"]);

    const patched = patchEntityInSlice(prepended, "a", { title: "Alpha 2" });
    expect(patched.find((x) => x.id === "a")?.title).toBe("Alpha 2");

    const removed = removeEntityFromSlice(patched, "b");
    expect(removed.map((x) => x.id)).toEqual(["c", "a"]);
  });

  it("identifies public-mirrored slices accurately", () => {
    expect(isPublicMirroredSlice("fields")).toBe(true);
    expect(isPublicMirroredSlice("projects")).toBe(true);
    expect(isPublicMirroredSlice("events")).toBe(true);
    expect(isPublicMirroredSlice("projectTasks")).toBe(false);
    expect(isPublicMirroredSlice("fundRequests")).toBe(false);
    expect(isPublicMirroredSlice("users")).toBe(false);
  });

  it("normalizes DB-shaped mutation responses into BootstrapPayload shapes", () => {
    const field = normalizeFieldFromApi({
      id: "fld-1",
      cabinet_id: "cab-1",
      code: "BID-1",
      name: "Bidang Satu",
      description: "Desc",
      mandate: "Mandat",
      focus_areas: ["Kaderisasi"],
      sort_order: 1,
    });
    expect(field.id).toBe("fld-1");
    expect(field.name).toBe("Bidang Satu");

    const tx = normalizeFinanceTxFromApi({
      id: "tx-1",
      cabinet_id: "cab-1",
      tx_date: "2026-12-14",
      type: "expense",
      category: "Operasional",
      amount: "250000",
      description: "Cetak Banner",
      source_account: "Kas Pusat",
      status: "posted",
    });
    expect(tx.date).toBe("2026-12-14");
    expect(tx.amount).toBe(250000);

    const req = normalizeFundRequestFromApi({
      id: "fund-1",
      cabinet_id: "cab-1",
      submitter_user_id: "usr-1",
      unit_name: "Kompartemen Media",
      purpose: "Dana Event",
      requested_amount: 1000000,
      status: "submitted",
      fund_request_items: [{ description: "Sound", amount: 1000000 }],
      fund_disbursement_tranches: [],
      created_at: "2026-12-14T00:00:00Z",
      updated_at: "2026-12-14T00:00:00Z",
    });
    expect(req.items).toEqual([{ description: "Sound", amount: 1000000 }]);
    expect(req.requested_amount).toBe(1000000);

    const corr = normalizeCorrespondenceFromApi({
      id: "corr-1",
      cabinet_id: "cab-1",
      submitter_user_id: "usr-1",
      unit_name: "Unit A",
      title: "Surat Peminjaman",
      routing: "Surat Umum",
      description: "Peminjaman aula",
      status: "submitted",
      correspondence_checklists: [{ id: "chk-1", item_label: "Tanda tangan", is_checked: false }],
      created_at: "2026-12-14T00:00:00Z",
      updated_at: "2026-12-14T00:00:00Z",
    });
    expect(corr.checklist).toEqual([
      { id: "chk-1", item: "Tanda tangan", checked: false },
    ]);

    const proj = normalizeProjectFromApi(
      {
        id: "proj-1",
        cabinet_id: "cab-1",
        field_id: "fld-1",
        compartment_id: "comp-1",
        name: "Hipmi Expo",
        purpose: "Expo",
        description: "Desc",
        logo_key: "projects/logo.png",
        operational_status: "ongoing",
        publication_status: "published",
      },
      {
        id: "proj-1",
        cabinet_id: "cab-1",
        field_id: "fld-1",
        compartment_id: "comp-1",
        name: "Old",
        purpose: "Old",
        description: "Old",
        start_date: "",
        main_event_date: "",
        target_date: "",
        hide_main_event_date_public: false,
        location: "Telkom",
        logo_key: null,
        cover_key: null,
        logo_url: "https://cdn.example/old.png",
        operational_status: "planned",
        publication_status: "unpublished",
      },
    );
    expect(proj.operational_status).toBe("ongoing");
    expect(proj.logo_url).toBe("https://cdn.example/old.png");

    const evt = normalizeEventFromApi({
      id: "evt-1",
      cabinet_id: "cab-1",
      title: "Seminar Bisnis",
      description: "Desc",
      organizer_unit: "PSDM",
      lead_organizer_user_id: "usr-1",
      poster_url: "https://cdn.example/poster.jpg",
      category: "gratis",
      schedule_start: "2026-12-20T09:00:00Z",
      schedule_end: "2026-12-20T12:00:00Z",
      location: "GKU",
      public_terms: "",
      visibility: "public",
      status: "published",
    });
    expect(evt.poster_url).toBe("https://cdn.example/poster.jpg");
  });

  it("rolls back ONLY the failed optimistic mutation without clobbering concurrent edits to another slice", async () => {
    let state = createMinimalPayload();
    const applyPatch = (
      updater: (prev: BootstrapPayload) => BootstrapPayload,
    ) => {
      state = updater(state);
    };

    await expect(
      executeOptimisticSliceUpdate<
        void,
        { projectTasks: BootstrapPayload["projectTasks"] }
      >({
        getState: () => state,
        applyPatch,
        applyOptimistic: (prev) => ({
          ...prev,
          projectTasks: patchEntityInSlice(prev.projectTasks, "task-1", {
            status: "Done",
          }),
        }),
        rollback: (prev, previousSliceSnapshot) => ({
          ...prev,
          projectTasks: previousSliceSnapshot.projectTasks,
        }),
        captureSnapshot: (prev) => ({ projectTasks: prev.projectTasks }),
        request: async () => {
          // Concurrent unrelated mutation completes while task request is in-flight
          applyPatch((curr) => ({
            ...curr,
            notifications: [
              {
                id: "notif-concurrent",
                category: "system",
                title: "Notif Baru",
                message: "Masuk saat request lain berjalan",
                source_route: "/",
                read: false,
                created_at: "2026-12-14T01:00:00Z",
              },
            ],
          }));
          throw new Error("Server rejected task move");
        },
      }),
    ).rejects.toThrow("Server rejected task move");

    // Task status rolled back cleanly to "To Do"
    expect(state.projectTasks[0]?.status).toBe("To Do");
    // Unrelated concurrent edit in `notifications` is preserved
    expect(state.notifications.map((n) => n.id)).toEqual(["notif-concurrent"]);
  });

  it("reconciles temporary optimistic record with server response on success", async () => {
    let state = createMinimalPayload();
    const applyPatch = (
      updater: (prev: BootstrapPayload) => BootstrapPayload,
    ) => {
      state = updater(state);
    };

    const result = await executeOptimisticSliceUpdate({
      getState: () => state,
      applyPatch,
      captureSnapshot: (prev) => ({ projectTasks: prev.projectTasks }),
      applyOptimistic: (prev) => ({
        ...prev,
        projectTasks: upsertEntityInSlice(
          prev.projectTasks,
          {
            id: "temp-task-1",
            project_id: "proj-1",
            title: "Tugas Optimistis",
            description: "",
            status: "To Do",
            created_at: "2026-12-14T00:00:00Z",
            updated_at: "2026-12-14T00:00:00Z",
          },
          "prepend",
        ),
      }),
      rollback: (prev, snap) => ({
        ...prev,
        projectTasks: snap.projectTasks,
      }),
      request: async () => ({
        id: "real-uuid-task",
        project_id: "proj-1",
        title: "Tugas Optimistis",
        description: "",
        status: "To Do" as const,
        created_at: "2026-12-14T00:01:00Z",
        updated_at: "2026-12-14T00:01:00Z",
      }),
      applyConfirmed: (prev, realTask) => ({
        ...prev,
        projectTasks: upsertEntityInSlice(
          removeEntityFromSlice(prev.projectTasks, "temp-task-1"),
          realTask,
          "prepend",
        ),
      }),
    });

    expect(result.id).toBe("real-uuid-task");
    expect(state.projectTasks.map((t) => t.id)).toEqual([
      "real-uuid-task",
      "task-1",
    ]);
  });
});
