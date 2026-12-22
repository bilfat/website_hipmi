import type {
  CalendarEvent,
  Compartment,
  Field,
  Project,
  User,
} from "@/types/domain";

export type ExtendedCalendarEventLike = CalendarEvent & {
  owner_name?: string;
  related_project_id?: string;
  linked_project_id?: string;
  workspace_context?: { id?: string; name?: string; type?: string } | null;
};

export interface CalendarOriginInfo {
  projId: string | null;
  proj: Pick<Project, "id" | "name" | "compartment_id" | "field_id"> | null;
  comp: Pick<Compartment, "id" | "name" | "field_id"> | null;
  field: Pick<Field, "id" | "name"> | null;
  unitLevel: "proker" | "kompartemen" | "bidang" | "kabinet";
  unitLevelBadge: string;
  organizerLabel: string;
  creatorName: string | null;
}

export function resolveCalendarEventOrigin(
  ev: ExtendedCalendarEventLike,
  refs: {
    projects: ReadonlyArray<Pick<Project, "id" | "name" | "compartment_id" | "field_id">>;
    compartments: ReadonlyArray<Pick<Compartment, "id" | "name" | "field_id">>;
    fields: ReadonlyArray<Pick<Field, "id" | "name">>;
    users?: ReadonlyArray<Pick<User, "id" | "name">>;
  },
): CalendarOriginInfo {
  const projId =
    ev.project_id || ev.related_project_id || ev.linked_project_id || null;
  const proj = projId ? (refs.projects.find((p) => p.id === projId) ?? null) : null;
  const ctxObj =
    ev.workspace_context && typeof ev.workspace_context === "object"
      ? ev.workspace_context
      : null;
  const ctxId = ctxObj?.id || ev.compartment_id || ev.field_id || null;

  const comp =
    (proj
      ? refs.compartments.find((c) => c.id === proj.compartment_id) ?? null
      : null) ||
    (ev.compartment_id
      ? refs.compartments.find((c) => c.id === ev.compartment_id) ?? null
      : null) ||
    (ctxId ? refs.compartments.find((c) => c.id === ctxId) ?? null : null);

  const field =
    (proj ? refs.fields.find((f) => f.id === proj.field_id) ?? null : null) ||
    (comp ? refs.fields.find((f) => f.id === comp.field_id) ?? null : null) ||
    (ev.field_id ? refs.fields.find((f) => f.id === ev.field_id) ?? null : null) ||
    (ctxId ? refs.fields.find((f) => f.id === ctxId) ?? null : null);

  const unitLevel: CalendarOriginInfo["unitLevel"] = proj
    ? "proker"
    : comp
      ? "kompartemen"
      : field
        ? "bidang"
        : "kabinet";

  const unitLevelBadge =
    unitLevel === "proker"
      ? "Proker"
      : unitLevel === "kompartemen"
        ? "Kompartemen"
        : unitLevel === "bidang"
          ? "Bidang"
          : "Kabinet";

  const compLabel = comp
    ? /^kompartemen\b/i.test(comp.name)
      ? comp.name
      : `Kompartemen ${comp.name}`
    : null;
  const fieldLabel = field
    ? /^bidang\b/i.test(field.name)
      ? field.name
      : `Bidang ${field.name}`
    : null;

  const organizerLabel = proj
    ? `${proj.name}${compLabel ? ` • ${compLabel}` : fieldLabel ? ` • ${fieldLabel}` : ""}`
    : compLabel || fieldLabel || ctxObj?.name || "Agenda Kabinet";

  const rawOwnerName =
    ev.owner_name?.trim() ||
    (ev.owner_user_id
      ? refs.users?.find((u) => u.id === ev.owner_user_id)?.name?.trim()
      : undefined) ||
    null;

  return {
    projId,
    proj,
    comp,
    field,
    unitLevel,
    unitLevelBadge,
    organizerLabel,
    creatorName: rawOwnerName,
  };
}

/** Formats a Date or ISO timestamp as YYYY-MM-DD in Asia/Jakarta (WIB). */
export function toWibDateString(input: Date | string): string {
  const dt = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

/** Returns true when a calendar event falls on today or any future date in WIB. */
export function isCalendarEventUpcomingOrToday(
  ev: Pick<CalendarEvent, "start_time" | "end_time">,
  todayWibStr: string = toWibDateString(new Date()),
): boolean {
  const startDate = toWibDateString(ev.start_time);
  if (!startDate) return false;
  const rawEnd = ev.end_time ? toWibDateString(ev.end_time) : "";
  const effectiveEnd = rawEnd && rawEnd >= startDate ? rawEnd : startDate;
  return effectiveEnd >= todayWibStr;
}

/** Partitions calendar events into active today vs strictly upcoming (never past-day items). */
export function partitionDashboardAnnouncements<T extends CalendarEvent>(
  events: ReadonlyArray<T>,
  now: Date = new Date(),
): {
  todayWibStr: string;
  todayEvents: T[];
  upcomingEvents: T[];
  isShowingToday: boolean;
  items: T[];
} {
  const todayWibStr = toWibDateString(now);
  const todayEvents: T[] = [];
  const upcomingEvents: T[] = [];

  for (const ev of events) {
    const startDate = toWibDateString(ev.start_time);
    if (!startDate) continue;
    const rawEnd = ev.end_time ? toWibDateString(ev.end_time) : "";
    const effectiveEnd = rawEnd && rawEnd >= startDate ? rawEnd : startDate;

    if (effectiveEnd < todayWibStr) {
      continue;
    }
    if (startDate <= todayWibStr && effectiveEnd >= todayWibStr) {
      todayEvents.push(ev);
    } else if (startDate > todayWibStr) {
      upcomingEvents.push(ev);
    }
  }

  const byStartAsc = (a: T, b: T) =>
    new Date(a.start_time).getTime() - new Date(b.start_time).getTime();

  todayEvents.sort(byStartAsc);
  upcomingEvents.sort(byStartAsc);

  const limitedUpcoming = upcomingEvents.slice(0, 3);
  const isShowingToday = todayEvents.length > 0;
  return {
    todayWibStr,
    todayEvents,
    upcomingEvents: limitedUpcoming,
    isShowingToday,
    items: isShowingToday ? todayEvents : limitedUpcoming.slice(0, 2),
  };
}
