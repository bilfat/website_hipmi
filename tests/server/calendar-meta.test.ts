import { describe, expect, it } from "vitest";
import {
  isCalendarEventUpcomingOrToday,
  partitionDashboardAnnouncements,
  resolveCalendarEventOrigin,
  toWibDateString,
} from "@/lib/calendar-meta";
import type { CalendarEvent, User } from "@/types/domain";

const FIELDS = [{ id: "field-1", name: "Bidang 1: OKK" }];

const COMPARTMENTS = [
  { id: "comp-1", field_id: "field-1", name: "Kompartemen PSDM" },
];

const PROJECTS = [
  {
    id: "proj-1",
    field_id: "field-1",
    compartment_id: "comp-1",
    name: "Telkom Startup Expo",
  },
];

const USERS: Array<Pick<User, "id" | "name">> = [
  { id: "u-1", name: "Lionel Pasha" },
  { id: "u-2", name: "Tiko Pranata" },
];

function makeEvent(partial: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: "cal-1",
    cabinet_id: "cab-1",
    title: "Rapat",
    category: "Pleno",
    start_time: "2026-12-21T12:00:00Z",
    end_time: "2026-12-21T14:00:00Z",
    location: "Sekretariat",
    description: "",
    visibility: "internal",
    ...partial,
  };
}

describe("resolveCalendarEventOrigin", () => {
  it("resolves proker + parent compartment and creator name", () => {
    const meta = resolveCalendarEventOrigin(
      makeEvent({ project_id: "proj-1", owner_user_id: "u-1" }),
      { projects: PROJECTS, compartments: COMPARTMENTS, fields: FIELDS, users: USERS },
    );
    expect(meta.unitLevel).toBe("proker");
    expect(meta.unitLevelBadge).toBe("Proker");
    expect(meta.organizerLabel).toBe("Telkom Startup Expo • Kompartemen PSDM");
    expect(meta.creatorName).toBe("Lionel Pasha");
  });

  it("resolves compartment-only calendar event cleanly without double prefix", () => {
    const meta = resolveCalendarEventOrigin(
      makeEvent({ compartment_id: "comp-1", owner_name: "Kakom PSDM" }),
      { projects: PROJECTS, compartments: COMPARTMENTS, fields: FIELDS, users: USERS },
    );
    expect(meta.unitLevel).toBe("kompartemen");
    expect(meta.unitLevelBadge).toBe("Kompartemen");
    expect(meta.organizerLabel).toBe("Kompartemen PSDM");
    expect(meta.creatorName).toBe("Kakom PSDM");
  });

  it("resolves field-only calendar event cleanly", () => {
    const meta = resolveCalendarEventOrigin(
      makeEvent({ field_id: "field-1", owner_user_id: "u-2" }),
      { projects: PROJECTS, compartments: COMPARTMENTS, fields: FIELDS, users: USERS },
    );
    expect(meta.unitLevel).toBe("bidang");
    expect(meta.unitLevelBadge).toBe("Bidang");
    expect(meta.organizerLabel).toBe("Bidang 1: OKK");
    expect(meta.creatorName).toBe("Tiko Pranata");
  });
});

describe("partitionDashboardAnnouncements", () => {
  it("excludes past-day events and falls back cleanly when nothing upcoming exists", () => {
    const nowWibDec23Morning = new Date("2026-12-22T22:50:00Z"); // 2026-12-23 05:50 WIB
    expect(toWibDateString(nowWibDec23Morning)).toBe("2026-12-23");

    const pastOnly = [
      makeEvent({
        id: "past-1",
        start_time: "2026-12-21T12:00:00Z", // 21 Des 19:00 WIB
        end_time: "2026-12-21T14:00:00Z",
      }),
    ];
    const resPast = partitionDashboardAnnouncements(pastOnly, nowWibDec23Morning);
    expect(resPast.todayEvents).toHaveLength(0);
    expect(resPast.upcomingEvents).toHaveLength(0);
    expect(resPast.items).toHaveLength(0);
    expect(isCalendarEventUpcomingOrToday(pastOnly[0], "2026-12-23")).toBe(false);
    expect(
      isCalendarEventUpcomingOrToday(
        makeEvent({ start_time: "2026-12-23T12:00:00Z", end_time: "2026-12-23T14:00:00Z" }),
        "2026-12-23",
      ),
    ).toBe(true);
  });

  it("prioritizes today (including multi-day active events) over future events", () => {
    const nowWibDec23 = new Date("2026-12-22T17:05:00Z"); // 2026-12-23 00:05 WIB
    const events = [
      makeEvent({
        id: "past-1",
        start_time: "2026-12-21T12:00:00Z",
        end_time: "2026-12-21T14:00:00Z",
      }),
      makeEvent({
        id: "today-1",
        start_time: "2026-12-23T02:00:00Z", // 23 Des 09:00 WIB
        end_time: "2026-12-23T04:00:00Z",
      }),
      makeEvent({
        id: "future-1",
        start_time: "2026-12-25T02:00:00Z",
        end_time: "2026-12-25T04:00:00Z",
      }),
    ];
    const res = partitionDashboardAnnouncements(events, nowWibDec23);
    expect(res.isShowingToday).toBe(true);
    expect(res.items.map((e) => e.id)).toEqual(["today-1"]);

    const futureOnly = events.filter((e) => e.id !== "today-1");
    const resFuture = partitionDashboardAnnouncements(futureOnly, nowWibDec23);
    expect(resFuture.isShowingToday).toBe(false);
    expect(resFuture.items.map((e) => e.id)).toEqual(["future-1"]);
  });
});
