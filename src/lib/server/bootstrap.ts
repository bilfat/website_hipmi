import type {
  AccountStatus,
  AchievementItem,
  ActivityHistory,
  AppEvent,
  AppNotification,
  ArticleItem,
  AuditEvent,
  BaseRole,
  Cabinet,
  CabinetAssignment,
  CabinetServiceAssignment,
  CadreBusiness,
  CadreRegistryEntry,
  CadreStatus,
  CalendarEvent,
  CompanyPartner,
  Compartment,
  CorrespondenceActivity,
  CorrespondenceDocType,
  CorrespondenceRequest,
  CorrespondenceTemplate,
  DocumentItem,
  EventTicketType,
  Faculty,
  FeedbackItem,
  Field,
  FinanceTransaction,
  FundRequest,
  IssuedTicket,
  LPJItem,
  MasterPositionItem,
  MedpartPackageConfig,
  MedpartSubmission,
  PersonalDuesSummary,
  PlenoNote,
  Project,
  ProjectTask,
  RosterMember,
  SpecialServiceKey,
  StudyProgram,
  TicketReservation,
  User,
} from "@/types/domain";
import {
  computePersonalDuesSummary,
  pickPrimaryOfficerAssignment,
  serializeDuesConfig,
  serializeDuesPayment,
  serializeDuesTerm,
} from "./dues-sync";
import {
  ApiError,
  type LpjReviewerScope,
  type ServerPermissions,
} from "./permissions";
import { resolvePublicAssetUrl } from "./r2";
import {
  parseRequirementItems,
  parseRequirementProofs,
  resolveDocumentGateStatus,
  resolveGate1Status,
} from "./medpart-sync";
import { createSupabaseAdminClient } from "./supabase";

export const PROFILE_SELECT_COLUMNS =
  "id, name, email, nim, phone, faculty_id, study_program_id, study_program, batch_year, avatar_key, account_status, cadre_status, cadre_level, member_id, is_system_admin, notif_in_app, notif_email, notif_event, two_factor_enabled, created_at";

const BASE_ROLE_PRIORITY: readonly BaseRole[] = [
  "ketum",
  "waketum",
  "sekjen",
  "sekum",
  "bendum",
  "kabid",
  "kakom",
  "staff",
];

export interface PublicCabinetAssignment {
  id: string;
  cabinet_id: string;
  base_role: BaseRole;
  position_title: string;
  field_id: string | null;
  compartment_id: string | null;
  status: "active" | "ended";
  display_name: string;
  avatar_url: string;
  faculty_name: string;
  study_program_name: string;
}

export interface CabinetLeadershipProfile {
  id: string;
  cabinet_id: string;
  profile_id: string | null;
  leader_role: "ketum" | "waketum";
  display_name: string;
  role_title: string;
  sub_role: string;
  tag: string;
  faculty_name: string;
  study_program_name: string;
  photo_key: string | null;
  photo_url: string;
  is_full_body_photo: boolean;
  quote: string;
  duties: string[];
  achievements: string[];
  official_email: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
}

export interface CabinetLogoMindmapItem {
  id: string;
  name: string;
  category: string;
  tag?: string;
  asset: string;
  description: string;
  fullPhilosophy?: string;
}

export interface BootstrapCabinet extends Cabinet {
  period_label: string;
  logo_key: string | null;
  logo_mindmap_items: CabinetLogoMindmapItem[];
  archived_at: string | null;
}

export interface BootstrapField extends Field {
  mandate: string;
  focus_areas: string[];
  theme_color: string | null;
  icon_key: string | null;
  sort_order: number;
}

export interface BootstrapCompartment extends Compartment {
  sort_order: number;
}

export interface BootstrapProject extends Project {
  logo_key: string | null;
  cover_key: string | null;
  cover_url?: string;
  tag?: string | null;
}

export interface BootstrapProjectManager {
  id: string;
  project_id: string;
  user_id: string;
  assigned_by: string;
  status: "active" | "ended" | "revoked";
  assigned_at: string;
  ended_at: string | null;
}

export interface BootstrapProjectProgressNote {
  id: string;
  project_id: string;
  author_id?: string;
  stage: string;
  achievements: string;
  obstacles: string;
  plans: string;
  created_at: string;
}

export interface BootstrapEvent extends AppEvent {
  cabinet_id: string;
  poster_key: string | null;
  qris_image_key: string | null;
  qris_image_url: string | null;
  has_certificate: boolean;
}

export interface BootstrapMedpartPackage extends MedpartPackageConfig {
  qris_image_key: string | null;
  qris_image_url: string | null;
}

export interface BootstrapCompanyPartner
  extends Omit<CompanyPartner, "pic_private_name" | "pic_private_contact"> {
  pic_private_name: string | null;
  pic_private_contact: string | null;
}

export interface BootstrapMediaAsset {
  id: string;
  title: string;
  object_key: string;
  url: string;
  tag: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: string;
}

export interface BootstrapUser extends User {
  avatar_key: string | null;
  faculty_name?: string;
  notif_in_app: boolean;
  notif_email: boolean;
  notif_event: boolean;
  two_factor_enabled: boolean;
}

export interface BootstrapPayload {
  authenticated: boolean;
  activeCabinetId: string | null;
  currentUser: BootstrapUser | null;
  permissions: ServerPermissions | null;
  faculties: Faculty[];
  cabinets: BootstrapCabinet[];
  leadershipProfiles: CabinetLeadershipProfile[];
  fields: BootstrapField[];
  compartments: BootstrapCompartment[];
  masterPositions: MasterPositionItem[];
  cabinetAssignments: Array<CabinetAssignment | PublicCabinetAssignment>;
  cabinetServiceAssignments: CabinetServiceAssignment[];
  projects: BootstrapProject[];
  projectManagers: BootstrapProjectManager[];
  projectRoster: RosterMember[];
  projectProgressNotes: BootstrapProjectProgressNote[];
  projectTasks: ProjectTask[];
  plenoNotes: PlenoNote[];
  calendarEvents: CalendarEvent[];
  events: BootstrapEvent[];
  ticketTypes: EventTicketType[];
  reservations: TicketReservation[];
  issuedTickets: IssuedTicket[];
  correspondenceTemplates: CorrespondenceTemplate[];
  correspondenceActivities: CorrespondenceActivity[];
  correspondenceRequests: CorrespondenceRequest[];
  fundRequests: FundRequest[];
  transactions: FinanceTransaction[];
  documents: DocumentItem[];
  lpjReports: LPJItem[];
  businesses: CadreBusiness[];
  companies: BootstrapCompanyPartner[];
  articles: ArticleItem[];
  achievements: AchievementItem[];
  medpartPackages: BootstrapMedpartPackage[];
  medpartSubmissions: MedpartSubmission[];
  feedbackSubmissions: FeedbackItem[];
  cmsSettings: Record<string, unknown>;
  mediaAssets: BootstrapMediaAsset[];
  notifications: AppNotification[];
  activityLogs: ActivityHistory[];
  auditLogs: AuditEvent[];
  cadreRegistry: CadreRegistryEntry[];
  users: BootstrapUser[];
  duesSummary: PersonalDuesSummary | null;
}

export interface RawProfileRow {
  id: string;
  name: string;
  email: string;
  nim: string | null;
  phone: string | null;
  faculty_id: string | null;
  study_program_id: string | null;
  study_program?: string | null;
  batch_year: string | null;
  avatar_key: string | null;
  account_status: AccountStatus;
  cadre_status: CadreStatus;
  cadre_level: number | null;
  member_id: string | null;
  is_system_admin: boolean;
  notif_in_app: boolean;
  notif_email: boolean;
  notif_event: boolean;
  two_factor_enabled: boolean;
  created_at: string;
}

interface RawCabinetRow {
  id: string;
  name: string;
  period_label: string;
  logo_key: string | null;
  philosophy: string | null;
  vision: string | null;
  mission: unknown;
  logo_mindmap_items: unknown;
  period_start: string;
  period_end: string;
  status: "active" | "archived";
  archived_at: string | null;
}

interface RawLeadershipRow {
  id: string;
  cabinet_id: string;
  profile_id?: string | null;
  leader_role: "ketum" | "waketum";
  display_name: string;
  role_title: string;
  sub_role: string | null;
  tag: string | null;
  faculty_name: string | null;
  study_program_name: string | null;
  photo_key: string | null;
  is_full_body_photo: boolean | null;
  quote: string | null;
  duties: unknown;
  achievements: unknown;
  official_email: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
}

interface RawFieldRow {
  id: string;
  cabinet_id: string;
  code: string;
  name: string;
  description: string | null;
  mandate: string | null;
  focus_areas: unknown;
  theme_color: string | null;
  icon_key: string | null;
  sort_order: number | null;
}

interface RawCompartmentRow {
  id: string;
  cabinet_id: string;
  field_id: string;
  code: string;
  name: string;
  description: string | null;
  sort_order: number | null;
}

interface RawAssignmentRow {
  id: string;
  user_id: string;
  cabinet_id: string;
  master_position_id: string;
  base_role: BaseRole;
  position_title: string;
  field_id: string | null;
  compartment_id: string | null;
  assigned_by: string | null;
  sk_number: string | null;
  status: "active" | "ended";
  started_at: string;
  ended_at: string | null;
}

interface RawProjectRow {
  id: string;
  cabinet_id: string;
  field_id: string;
  compartment_id: string;
  name: string;
  purpose: string | null;
  description: string | null;
  start_date: string;
  main_event_date: string | null;
  target_date: string | null;
  hide_main_event_date_public: boolean | null;
  location: string | null;
  logo_key: string | null;
  cover_key: string | null;
  tag: string | null;
  operational_status: Project["operational_status"];
  publication_status: Project["publication_status"];
}

interface RawEventRow {
  id: string;
  cabinet_id: string;
  project_id: string | null;
  field_id?: string | null;
  compartment_id?: string | null;
  calendar_event_id?: string | null;
  title: string;
  description: string | null;
  organizer_unit: string;
  lead_organizer_user_id: string;
  poster_key: string | null;
  qris_image_key: string | null;
  category: AppEvent["category"];
  schedule_start: string;
  schedule_end: string;
  location: string | null;
  public_terms: string | null;
  benefits?: unknown;
  whatsapp_group_url?: string | null;
  visibility: AppEvent["visibility"];
  ticket_visibility?: "public" | "private" | null;
  invite_token?: string | null;
  status: AppEvent["status"];
  has_certificate: boolean | null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function asObjectArray<T extends Record<string, unknown>>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is T => Boolean(item) && typeof item === "object" && !Array.isArray(item),
  );
}

function assertDbOk<T>(
  label: string,
  res: { data: T | null; error: { message: string } | null },
): T {
  if (res.error) {
    throw new Error(`Failed to load ${label}: ${res.error.message}`);
  }
  return (res.data ?? []) as T;
}

export function deriveBaseRole(
  isSystemAdmin: boolean,
  cadreStatus: CadreStatus,
  activeRoles: BaseRole[],
): BaseRole {
  for (const role of BASE_ROLE_PRIORITY) {
    if (activeRoles.includes(role)) {
      return role;
    }
  }
  if (isSystemAdmin) {
    return "system_admin";
  }
  if (cadreStatus === "verified") {
    return "kader";
  }
  return "mahasiswa";
}

export function mapProfileRowToUser(
  row: RawProfileRow,
  options?: {
    activeRoles?: BaseRole[];
    facultyNameMap?: Map<string, string>;
    studyProgramNameMap?: Map<string, string>;
  },
): BootstrapUser {
  const activeRoles = options?.activeRoles ?? [];
  const baseRole = deriveBaseRole(
    Boolean(row.is_system_admin),
    row.cadre_status,
    activeRoles,
  );
  const facultyName = row.faculty_id
    ? options?.facultyNameMap?.get(row.faculty_id)
    : undefined;
  const studyProgramName =
    row.study_program && row.study_program.trim() !== ""
      ? row.study_program.trim()
      : row.study_program_id
        ? options?.studyProgramNameMap?.get(row.study_program_id)
        : undefined;

  return {
    id: row.id,
    demo_id: "",
    name: row.name,
    full_name: row.name,
    email: row.email,
    nim: row.nim ?? null,
    phone: row.phone ?? "",
    faculty_id: row.faculty_id ?? "",
    study_program_id: row.study_program_id ?? "",
    study_program: studyProgramName,
    faculty_name: facultyName,
    batch_year: row.batch_year ?? undefined,
    cadre_level:
      row.cadre_level !== null && row.cadre_level !== undefined
        ? String(row.cadre_level)
        : undefined,
    member_id: row.member_id ?? undefined,
    avatar_key: row.avatar_key ?? null,
    avatar_url: resolvePublicAssetUrl(row.avatar_key) ?? undefined,
    account_status: row.account_status,
    cadre_status: row.cadre_status,
    base_role: baseRole,
    is_system_admin: Boolean(row.is_system_admin),
    additional_permissions: [],
    notif_in_app: row.notif_in_app ?? true,
    notif_email: row.notif_email ?? true,
    notif_event: row.notif_event ?? true,
    two_factor_enabled: row.two_factor_enabled ?? false,
    created_at: row.created_at,
  };
}

function mapFaculties(
  facultyRows: Array<{ id: string; code: string; name: string }>,
  studyProgramRows: StudyProgram[],
): {
  faculties: Faculty[];
  facultyNameMap: Map<string, string>;
  studyProgramNameMap: Map<string, string>;
} {
  const facultyNameMap = new Map<string, string>();
  const studyProgramNameMap = new Map<string, string>();
  const spByFaculty = new Map<string, StudyProgram[]>();

  for (const sp of studyProgramRows) {
    studyProgramNameMap.set(sp.id, sp.name);
    const list = spByFaculty.get(sp.faculty_id) ?? [];
    list.push(sp);
    spByFaculty.set(sp.faculty_id, list);
  }

  const faculties: Faculty[] = facultyRows.map((fac) => {
    facultyNameMap.set(fac.id, fac.name);
    return {
      id: fac.id,
      code: fac.code,
      name: fac.name,
      study_programs: spByFaculty.get(fac.id) ?? [],
    };
  });

  return { faculties, facultyNameMap, studyProgramNameMap };
}

function mapCabinets(rows: RawCabinetRow[]): BootstrapCabinet[] {
  return rows.map((row) => {
    const rawMindmap = asObjectArray<Record<string, unknown>>(
      row.logo_mindmap_items,
    );
    const mindmapItems: CabinetLogoMindmapItem[] = rawMindmap.map((item) => {
      const rawAsset =
        typeof item.asset_key === "string"
          ? item.asset_key
          : typeof item.asset === "string"
            ? item.asset
            : "";
      return {
        id: String(item.id ?? ""),
        name: String(item.name ?? ""),
        category: String(item.category ?? "left"),
        tag: typeof item.tag === "string" ? item.tag : undefined,
        asset: resolvePublicAssetUrl(rawAsset) ?? rawAsset,
        description: String(item.description ?? ""),
        fullPhilosophy:
          typeof item.fullPhilosophy === "string"
            ? item.fullPhilosophy
            : undefined,
      };
    });

    return {
      id: row.id,
      name: row.name,
      period: row.period_label,
      period_label: row.period_label,
      logo: resolvePublicAssetUrl(row.logo_key) ?? "",
      logo_key: row.logo_key ?? null,
      philosophy: row.philosophy ?? "",
      vision: row.vision ?? "",
      mission: asStringArray(row.mission),
      logo_mindmap_items: mindmapItems,
      period_start: row.period_start,
      period_end: row.period_end,
      status: row.status,
      archived_at: row.archived_at ?? null,
    };
  });
}

interface LeadershipProfileOverlay {
  profile_id?: string | null;
  display_name?: string;
  faculty_name?: string;
  study_program_name?: string;
  photo_key?: string | null;
}

function mapLeadershipProfiles(
  rows: RawLeadershipRow[],
  stripProfileId = false,
  overlayByRoleKey?: Map<string, LeadershipProfileOverlay>,
): CabinetLeadershipProfile[] {
  return rows.map((row) => {
    const overlay = overlayByRoleKey?.get(`${row.cabinet_id}:${row.leader_role}`);
    const overlayPhotoKey =
      overlay?.photo_key && !overlay.photo_key.startsWith("/")
        ? overlay.photo_key
        : null;
    const effectivePhotoKey = overlayPhotoKey ?? row.photo_key ?? null;

    return {
      id: row.id,
      cabinet_id: row.cabinet_id,
      profile_id: stripProfileId
        ? null
        : (overlay?.profile_id ?? row.profile_id ?? null),
      leader_role: row.leader_role,
      display_name: overlay?.display_name || row.display_name,
      role_title: row.role_title,
      sub_role: row.sub_role ?? "",
      tag: row.tag ?? "",
      faculty_name: overlay?.faculty_name || row.faculty_name || "",
      study_program_name:
        overlay?.study_program_name || row.study_program_name || "",
      photo_key: effectivePhotoKey,
      photo_url: resolvePublicAssetUrl(effectivePhotoKey) ?? "",
      is_full_body_photo: Boolean(row.is_full_body_photo),
      quote: row.quote ?? "",
      duties: asStringArray(row.duties),
      achievements: asStringArray(row.achievements),
      official_email: row.official_email ?? null,
      instagram_url: row.linkedin_url ?? null,
      linkedin_url: row.linkedin_url ?? null,
    };
  });
}

function mapCmsSettings(
  rows: Array<{ key: string; payload: unknown }>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const row of rows) {
    result[row.key] = row.payload ?? {};
  }
  return result;
}

function mapProject(
  row: RawProjectRow,
  notes: BootstrapProjectProgressNote[],
  options: { maskPublicDate: boolean; leadName?: string },
): BootstrapProject {
  const mainEventDate =
    options.maskPublicDate && row.hide_main_event_date_public
      ? ""
      : (row.main_event_date ?? "");

  return {
    id: row.id,
    cabinet_id: row.cabinet_id,
    field_id: row.field_id,
    compartment_id: row.compartment_id,
    name: row.name,
    purpose: row.purpose ?? "",
    description: row.description ?? "",
    lead_name: options.leadName,
    start_date: row.start_date,
    main_event_date: mainEventDate,
    target_date: row.target_date ?? "",
    hide_main_event_date_public: Boolean(row.hide_main_event_date_public),
    location: row.location ?? "",
    logo_key: row.logo_key ?? null,
    logo_url: resolvePublicAssetUrl(row.logo_key) ?? undefined,
    cover_key: row.cover_key ?? null,
    cover_url: resolvePublicAssetUrl(row.cover_key) ?? undefined,
    tag: row.tag ?? null,
    operational_status: row.operational_status,
    publication_status: row.publication_status,
    progress_notes: notes.map((n) => ({
      id: n.id,
      stage: n.stage,
      achievements: n.achievements,
      obstacles: n.obstacles,
      plans: n.plans,
      created_at: n.created_at,
    })),
  };
}

function mapEvent(
  row: RawEventRow,
  stripLeadUserId: boolean,
): BootstrapEvent {
  const qrisUrl = resolvePublicAssetUrl(row.qris_image_key);
  return {
    id: row.id,
    cabinet_id: row.cabinet_id,
    project_id: row.project_id ?? undefined,
    field_id: row.field_id ?? undefined,
    compartment_id: row.compartment_id ?? undefined,
    title: row.title,
    description: row.description ?? "",
    organizer_unit: row.organizer_unit,
    lead_organizer_user_id: stripLeadUserId ? "" : row.lead_organizer_user_id,
    poster_key: row.poster_key ?? null,
    poster_url: resolvePublicAssetUrl(row.poster_key) ?? "",
    qris_image_key: row.qris_image_key ?? null,
    qris_image_url: qrisUrl,
    qris_demo_image: qrisUrl ?? undefined,
    category: row.category,
    schedule_start: row.schedule_start,
    schedule_end: row.schedule_end,
    location: row.location ?? "",
    public_terms: row.public_terms ?? "",
    benefits: asStringArray(row.benefits),
    whatsapp_group_url: row.whatsapp_group_url ?? null,
    visibility: row.visibility,
    ticket_visibility: row.ticket_visibility === "private" ? "private" : "public",
    invite_token: stripLeadUserId ? null : (row.invite_token ?? null),
    status: row.status,
    has_certificate: Boolean(row.has_certificate),
  };
}

function emptyBasePayload(
  authenticated: boolean,
  activeCabinetId: string | null,
): BootstrapPayload {
  return {
    authenticated,
    activeCabinetId,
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
    projectTasks: [],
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

/**
 * Build a strictly public-only bootstrap payload for anonymous/public portal views.
 * Never returns personal PII (emails, phones, NIMs, user IDs) or private operational records.
 */
export async function buildPublicBootstrapPayload(): Promise<BootstrapPayload> {
  const admin = createSupabaseAdminClient();

  const [
    facultiesRes,
    studyProgramsRes,
    cabinetsRes,
    leadershipRes,
    fieldsRes,
    compartmentsRes,
    assignmentsRes,
    projectsRes,
    progressNotesRes,
    calendarRes,
    eventsRes,
    ticketTypesRes,
    articlesRes,
    businessesRes,
    achievementsRes,
    achievementCadresRes,
    medpartPackagesRes,
    cmsRes,
  ] = await Promise.all([
    admin.from("faculties").select("id, code, name").order("id", { ascending: true }),
    admin.from("study_programs").select("id, faculty_id, code, name").order("id", { ascending: true }),
    admin
      .from("cabinets")
      .select(
        "id, name, period_label, logo_key, philosophy, vision, mission, logo_mindmap_items, period_start, period_end, status, archived_at",
      )
      .order("period_start", { ascending: false }),
    admin
      .from("cabinet_leadership_profiles")
      .select(
        "id, cabinet_id, profile_id, leader_role, display_name, role_title, sub_role, tag, faculty_name, study_program_name, photo_key, is_full_body_photo, quote, duties, achievements, official_email, linkedin_url",
      ),
    admin
      .from("fields")
      .select(
        "id, cabinet_id, code, name, description, mandate, focus_areas, theme_color, icon_key, sort_order",
      )
      .order("sort_order", { ascending: true }),
    admin
      .from("compartments")
      .select("id, cabinet_id, field_id, code, name, description, sort_order")
      .order("sort_order", { ascending: true }),
    admin
      .from("cabinet_assignments")
      .select(
        "id, cabinet_id, user_id, base_role, position_title, field_id, compartment_id, status",
      )
      .eq("status", "active"),
    admin
      .from("projects")
      .select(
        "id, cabinet_id, field_id, compartment_id, name, purpose, description, start_date, main_event_date, target_date, hide_main_event_date_public, location, logo_key, cover_key, tag, operational_status, publication_status",
      )
      .eq("publication_status", "published"),
    admin
      .from("project_progress_notes")
      .select("id, project_id, stage, achievements, obstacles, plans, created_at")
      .order("created_at", { ascending: false }),
    admin
      .from("calendar_events")
      .select(
        "id, cabinet_id, title, category, start_time, end_time, location, description, visibility, field_id, compartment_id, project_id, created_at",
      )
      .eq("visibility", "public"),
    admin
      .from("events")
      .select(
        "id, cabinet_id, project_id, field_id, compartment_id, title, description, organizer_unit, lead_organizer_user_id, poster_key, qris_image_key, category, schedule_start, schedule_end, location, public_terms, benefits, whatsapp_group_url, visibility, ticket_visibility, status, has_certificate",
      )
      .eq("visibility", "public")
      .in("status", ["published", "ongoing", "completed"]),
    admin
      .from("event_ticket_types")
      .select(
        "id, event_id, name, description, price, quota_total, quota_reserved, quota_sold, sales_start, sales_end, status",
      )
      .neq("status", "draft"),
    admin
      .from("articles")
      .select(
        "id, title, slug, excerpt, body, cover_key, source_url, category, read_time_label, author_name, status, published_at, created_at",
      )
      .eq("status", "published")
      .order("published_at", { ascending: false }),
    admin
      .from("cadre_businesses")
      .select(
        "id, owner_user_id, name, category, description, image_key, products_services, contact_public, social_links, review_status, publication_status, created_at",
      )
      .eq("review_status", "approved")
      .eq("publication_status", "published"),
    admin
      .from("achievements")
      .select(
        "id, title, category, level, year, medal_title, organizer, certificate_number, description, documentation_key, status, published_at",
      )
      .eq("status", "published")
      .order("year", { ascending: false }),
    admin
      .from("achievement_cadres")
      .select("id, achievement_id, cadre_name_snapshot"),
    admin
      .from("medpart_packages")
      .select(
        "id, name, type, price, description, benefits, requirements, requirement_items, qris_image_key, qris_note, is_active",
      )
      .eq("is_active", true),
    admin.from("cms_site_settings").select("key, payload"),
  ]);

  const rawFaculties = assertDbOk("faculties", facultiesRes) as Array<{
    id: string;
    code: string;
    name: string;
  }>;
  const rawStudyPrograms = assertDbOk("study_programs", studyProgramsRes) as StudyProgram[];
  const { faculties, facultyNameMap, studyProgramNameMap } = mapFaculties(
    rawFaculties,
    rawStudyPrograms,
  );

  const cabinets = mapCabinets(assertDbOk("cabinets", cabinetsRes) as RawCabinetRow[]);
  const activeCabinet = cabinets.find((c) => c.status === "active") ?? cabinets[0] ?? null;

  const rawAssignments = (assertDbOk(
    "cabinet_assignments",
    assignmentsRes,
  ) as RawAssignmentRow[]).filter(
    (a) => a.status === "active" && a.cabinet_id === activeCabinet?.id,
  );

  const rawBusinesses = (assertDbOk(
    "cadre_businesses",
    businessesRes,
  ) as Array<{
    id: string;
    owner_user_id: string;
    name: string;
    category: string;
    description: string | null;
    image_key: string | null;
    products_services: unknown;
    contact_public: string | null;
    social_links: unknown;
    review_status: CadreBusiness["review_status"];
    publication_status: CadreBusiness["publication_status"];
    created_at: string;
  }>).filter(
    (b) => b.review_status === "approved" && b.publication_status === "published",
  );

  const rawLeadershipRows = assertDbOk(
    "cabinet_leadership_profiles",
    leadershipRes,
  ) as RawLeadershipRow[];

  const profileIdsNeeded = Array.from(
    new Set([
      ...rawAssignments.map((a) => a.user_id),
      ...rawLeadershipRows.map((l) => l.profile_id ?? ""),
      ...rawBusinesses.map((b) => b.owner_user_id),
    ]),
  ).filter(Boolean);

  const publicProfileMap = new Map<
    string,
    {
      name: string;
      avatar_key: string | null;
      avatar_url: string;
      faculty_name: string;
      study_program_name: string;
    }
  >();

  if (profileIdsNeeded.length > 0) {
    const profilesRes = await admin
      .from("profiles")
      .select("id, name, avatar_key, faculty_id, study_program_id, study_program")
      .in("id", profileIdsNeeded);

    const rawPublicProfiles = assertDbOk("public profiles", profilesRes) as Array<{
      id: string;
      name: string;
      avatar_key: string | null;
      faculty_id: string | null;
      study_program_id: string | null;
      study_program?: string | null;
    }>;

    for (const p of rawPublicProfiles) {
      publicProfileMap.set(p.id, {
        name: p.name,
        avatar_key: p.avatar_key ?? null,
        avatar_url: resolvePublicAssetUrl(p.avatar_key) ?? "",
        faculty_name: p.faculty_id ? (facultyNameMap.get(p.faculty_id) ?? "") : "",
        study_program_name:
          p.study_program && p.study_program.trim() !== ""
            ? p.study_program.trim()
            : p.study_program_id
              ? (studyProgramNameMap.get(p.study_program_id) ?? "")
              : "",
      });
    }
  }

  const publicLeaderRoleUserMap = new Map<string, string>();
  for (const a of rawAssignments) {
    if (a.base_role === "ketum" || a.base_role === "waketum") {
      const k = `${a.cabinet_id}:${a.base_role}`;
      if (!publicLeaderRoleUserMap.has(k)) publicLeaderRoleUserMap.set(k, a.user_id);
    }
  }

  const publicLeadershipOverlay = new Map<string, LeadershipProfileOverlay>();
  const publicLeadershipPhotoByUser = new Map<string, string>();
  for (const row of rawLeadershipRows) {
    const key = `${row.cabinet_id}:${row.leader_role}`;
    const linkedUserId = row.profile_id ?? publicLeaderRoleUserMap.get(key) ?? null;
    if (linkedUserId) {
      if (row.photo_key && !publicLeadershipPhotoByUser.has(linkedUserId)) {
        publicLeadershipPhotoByUser.set(linkedUserId, row.photo_key);
      }
      const prof = publicProfileMap.get(linkedUserId);
      if (prof) {
        publicLeadershipOverlay.set(key, {
          display_name: prof.name,
          faculty_name: prof.faculty_name,
          study_program_name: prof.study_program_name,
          photo_key: prof.avatar_key ?? row.photo_key,
        });
      }
    }
  }

  const kabidLeaderByField = new Map<string, string>();
  const kakomLeaderByComp = new Map<string, string>();
  const publicAssignments: PublicCabinetAssignment[] = rawAssignments.map((a) => {
    const prof = publicProfileMap.get(a.user_id);
    const displayName = prof?.name ?? "";
    const fallbackLeaderPhoto =
      !prof?.avatar_url && (a.base_role === "ketum" || a.base_role === "waketum")
        ? (resolvePublicAssetUrl(publicLeadershipPhotoByUser.get(a.user_id)) ?? "")
        : "";
    if (a.base_role === "kabid" && a.field_id && !kabidLeaderByField.has(a.field_id)) {
      kabidLeaderByField.set(a.field_id, displayName);
    }
    if (
      a.base_role === "kakom" &&
      a.compartment_id &&
      !kakomLeaderByComp.has(a.compartment_id)
    ) {
      kakomLeaderByComp.set(a.compartment_id, displayName);
    }
    return {
      id: a.id,
      cabinet_id: a.cabinet_id,
      base_role: a.base_role,
      position_title: a.position_title,
      field_id: a.field_id ?? null,
      compartment_id: a.compartment_id ?? null,
      status: a.status,
      display_name: displayName,
      avatar_url: prof?.avatar_url || fallbackLeaderPhoto,
      faculty_name: prof?.faculty_name ?? "",
      study_program_name: prof?.study_program_name ?? "",
    };
  });

  const fields: BootstrapField[] = (
    assertDbOk("fields", fieldsRes) as RawFieldRow[]
  ).map((f) => {
    const leaderName = kabidLeaderByField.get(f.id) ?? "";
    return {
      id: f.id,
      cabinet_id: f.cabinet_id,
      name: f.name,
      code: f.code,
      leader_name: leaderName,
      lead_name: leaderName,
      leader_user_id: "",
      description: f.description ?? "",
      mandate: f.mandate ?? "",
      focus_areas: asStringArray(f.focus_areas),
      theme_color: f.theme_color ?? null,
      icon_key: f.icon_key ?? null,
      icon_path: resolvePublicAssetUrl(f.icon_key) ?? "",
      sort_order: Number(f.sort_order ?? 0),
    };
  });

  const compartments: BootstrapCompartment[] = (
    assertDbOk("compartments", compartmentsRes) as RawCompartmentRow[]
  ).map((c) => ({
    id: c.id,
    field_id: c.field_id,
    cabinet_id: c.cabinet_id,
    name: c.name,
    code: c.code,
    leader_name: kakomLeaderByComp.get(c.id) ?? "",
    leader_user_id: "",
    description: c.description ?? "",
    sort_order: Number(c.sort_order ?? 0),
  }));

  const rawPublishedProjects = (
    assertDbOk("projects", projectsRes) as RawProjectRow[]
  ).filter((p) => p.publication_status === "published");
  const publishedProjectIds = new Set(rawPublishedProjects.map((p) => p.id));

  const publicNotes = (
    assertDbOk("project_progress_notes", progressNotesRes) as Array<{
      id: string;
      project_id: string;
      stage: string;
      achievements: string | null;
      obstacles: string | null;
      plans: string | null;
      created_at: string;
    }>
  )
    .filter((n) => publishedProjectIds.has(n.project_id))
    .map<BootstrapProjectProgressNote>((n) => ({
      id: n.id,
      project_id: n.project_id,
      stage: n.stage,
      achievements: n.achievements ?? "",
      obstacles: n.obstacles ?? "",
      plans: n.plans ?? "",
      created_at: n.created_at,
    }));

  const notesByProject = new Map<string, BootstrapProjectProgressNote[]>();
  for (const note of publicNotes) {
    const list = notesByProject.get(note.project_id) ?? [];
    list.push(note);
    notesByProject.set(note.project_id, list);
  }

  const projects = rawPublishedProjects.map((p) =>
    mapProject(p, notesByProject.get(p.id) ?? [], { maskPublicDate: true }),
  );

  const calendarEvents: CalendarEvent[] = (
    assertDbOk("calendar_events", calendarRes) as Array<{
      id: string;
      cabinet_id: string;
      title: string;
      category: CalendarEvent["category"];
      start_time: string;
      end_time: string;
      location: string | null;
      description: string | null;
      visibility: CalendarEvent["visibility"];
      project_id: string | null;
      created_at: string;
    }>
  )
    .filter((ce) => ce.visibility === "public")
    .map((ce) => ({
      id: ce.id,
      cabinet_id: ce.cabinet_id,
      title: ce.title,
      category: ce.category,
      start_time: ce.start_time,
      end_time: ce.end_time,
      location: ce.location ?? "",
      description: ce.description ?? "",
      visibility: ce.visibility,
      related_project_id: ce.project_id ?? undefined,
      linked_project_id: ce.project_id ?? undefined,
      created_at: ce.created_at,
    }));

  const publicEvents = (
    assertDbOk("events", eventsRes) as RawEventRow[]
  )
    .filter(
      (e) =>
        e.visibility === "public" &&
        e.ticket_visibility !== "private" &&
        (e.status === "published" ||
          e.status === "ongoing" ||
          e.status === "completed"),
    )
    .map((e) => mapEvent(e, true));

  const publicEventIds = new Set(publicEvents.map((e) => e.id));
  const ticketTypes: EventTicketType[] = (
    assertDbOk("event_ticket_types", ticketTypesRes) as EventTicketType[]
  ).filter((tt) => publicEventIds.has(tt.event_id) && tt.status !== "draft");

  const articles: ArticleItem[] = (
    assertDbOk("articles", articlesRes) as Array<{
      id: string;
      title: string;
      slug: string;
      excerpt: string | null;
      body: string | null;
      cover_key: string | null;
      source_url: string | null;
      category: string;
      author_name: string;
      status: ArticleItem["status"];
      published_at: string | null;
      created_at: string;
    }>
  )
    .filter((a) => a.status === "published")
    .map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      excerpt: a.excerpt ?? "",
      body: a.body ?? "",
      cover_url: resolvePublicAssetUrl(a.cover_key) ?? "",
      source_url: a.source_url ?? undefined,
      category: a.category,
      author_name: a.author_name,
      status: a.status,
      published_at: a.published_at ?? undefined,
      created_at: a.created_at,
    }));

  const businesses: CadreBusiness[] = rawBusinesses.map((b) => ({
    id: b.id,
    owner_user_id: "",
    owner_name: publicProfileMap.get(b.owner_user_id)?.name ?? "",
    name: b.name,
    category: b.category,
    description: b.description ?? "",
    image_url: resolvePublicAssetUrl(b.image_key) ?? "",
    products_services: asStringArray(b.products_services),
    contact_public: b.contact_public ?? "",
    social_links: asObjectArray<{ platform: string; url: string }>(
      b.social_links,
    ).map((s) => ({
      platform: String(s.platform ?? ""),
      url: String(s.url ?? ""),
    })),
    review_status: b.review_status,
    publication_status: b.publication_status,
    created_at: b.created_at,
  }));

  const rawAchievements = (
    assertDbOk("achievements", achievementsRes) as Array<{
      id: string;
      title: string;
      category: string;
      level: AchievementItem["level"];
      year: string;
      description: string | null;
      documentation_key: string | null;
      status: AchievementItem["status"];
      published_at: string | null;
    }>
  ).filter((a) => a.status === "published");

  const rawAchievementCadres = assertDbOk(
    "achievement_cadres",
    achievementCadresRes,
  ) as Array<{
    id: string;
    achievement_id: string;
    cadre_name_snapshot: string;
  }>;

  const cadreNamesByAchievement = new Map<string, string[]>();
  for (const ac of rawAchievementCadres) {
    const names = cadreNamesByAchievement.get(ac.achievement_id) ?? [];
    names.push(ac.cadre_name_snapshot);
    cadreNamesByAchievement.set(ac.achievement_id, names);
  }

  const achievements: AchievementItem[] = rawAchievements.map((a) => ({
    id: a.id,
    title: a.title,
    category: a.category,
    level: a.level,
    year: a.year,
    description: a.description ?? "",
    linked_cadre_ids: [],
    cadre_names: cadreNamesByAchievement.get(a.id) ?? [],
    documentation_url: resolvePublicAssetUrl(a.documentation_key) ?? "",
    status: a.status,
    published_at: a.published_at ?? undefined,
  }));

  const medpartPackages: BootstrapMedpartPackage[] = (
    assertDbOk("medpart_packages", medpartPackagesRes) as Array<{
      id: string;
      name: string;
      type: MedpartPackageConfig["type"];
      price: number;
      description?: string | null;
      benefits: unknown;
      requirements: string | null;
      requirement_items?: unknown;
      qris_image_key: string | null;
      qris_note: string | null;
      is_active: boolean;
    }>
  )
    .filter((pkg) => pkg.is_active)
    .map((pkg) => {
      const requirementItems = parseRequirementItems(pkg.requirement_items, pkg.requirements);
      return {
        id: pkg.id,
        name: pkg.name,
        type: pkg.type,
        price: Number(pkg.price ?? 0),
        description: pkg.description ?? "",
        benefits: asStringArray(pkg.benefits),
        requirements: pkg.requirements || requirementItems.join("\n"),
        requirement_items: requirementItems,
        qris_note: pkg.qris_note ?? undefined,
        qris_image_key: pkg.qris_image_key ?? null,
        qris_image_url: resolvePublicAssetUrl(pkg.qris_image_key),
        active: Boolean(pkg.is_active),
      };
    });

  const cmsSettings = mapCmsSettings(
    assertDbOk("cms_site_settings", cmsRes) as Array<{
      key: string;
      payload: unknown;
    }>,
  );

  const payload = emptyBasePayload(false, activeCabinet?.id ?? null);
  payload.faculties = faculties;
  payload.cabinets = cabinets;
  payload.leadershipProfiles = mapLeadershipProfiles(
    rawLeadershipRows,
    true,
    publicLeadershipOverlay,
  );
  payload.fields = fields;
  payload.compartments = compartments;
  payload.cabinetAssignments = publicAssignments;
  payload.projects = projects;
  payload.projectProgressNotes = publicNotes;
  payload.calendarEvents = calendarEvents;
  payload.events = publicEvents;
  payload.ticketTypes = ticketTypes;
  payload.articles = articles;
  payload.businesses = businesses;
  payload.achievements = achievements;
  payload.medpartPackages = medpartPackages;
  payload.cmsSettings = cmsSettings;

  return payload;
}

/**
 * Build a strictly role-isolated bootstrap payload for an authenticated active user.
 * Enforces all Segregation of Duties invariants at query and projection layers.
 */
export async function buildAuthenticatedBootstrapPayload(
  perms: ServerPermissions,
): Promise<BootstrapPayload> {
  if (perms.accountStatus !== "active") {
    throw new ApiError(
      403,
      "ACCOUNT_INACTIVE: Account must be active to access bootstrap data",
      "ACCOUNT_INACTIVE",
    );
  }

  const admin = createSupabaseAdminClient();

  const isCabinetMember =
    perms.isTopManagement ||
    perms.isSekum ||
    perms.isBendum ||
    perms.isKabid ||
    perms.isKakom ||
    (perms.isStaff && perms.managedCompartmentIds.length > 0);
  const isOrgOrPm = perms.canAccessOrganization;
  const canReadAllProfiles =
    isCabinetMember || perms.canManageCadres || perms.isSystemAdmin;
  const canReadProjects =
    isCabinetMember || perms.isPureProjectManager || perms.isSystemAdmin;
  const canReadCompanies =
    perms.canAccessOrganization || perms.canManagePartnerships || perms.isSystemAdmin;
  const canReadFeedback = perms.canReadFeedback;
  const canReadAuditLogs = perms.canViewAuditLogs;
  const canReadCadreRegistry = perms.canVerifyCadres || perms.isSystemAdmin;
  const canReadMedpartSubmissions =
    perms.canReviewMedpart || perms.isTopManagement || perms.isBendum;
  const canReadOrgTicketOps =
    !perms.isBendum &&
    (perms.isTopManagement ||
      perms.isSekum ||
      perms.isKabid ||
      perms.canManageEvents ||
      perms.canVerifyTicketPayment ||
      perms.canScanAttendance);

  const managedProjectSet = new Set(perms.managedProjectIds);
  const managedCompartmentSet = new Set(perms.managedCompartmentIds);
  const managedFieldSet = new Set(perms.managedFieldIds);

  const emptyResult = <T>(data: T) =>
    Promise.resolve({ data, error: null as { message: string } | null });

  const [
    facultiesRes,
    studyProgramsRes,
    cabinetsRes,
    leadershipRes,
    fieldsRes,
    compartmentsRes,
    masterPositionsRes,
    assignmentsRes,
    unitLeaderAssignmentsRes,
    serviceAssignmentsRes,
    policiesRes,
    profilesRes,
    projectsRes,
    projectManagersRes,
    projectRosterRes,
    progressNotesRes,
    tasksRes,
    plenoNotesRes,
    calendarRes,
    eventsRes,
    ticketTypesRes,
    reservationsRes,
    corrTemplatesRes,
    corrActivitiesRes,
    correspondenceRes,
    checklistsRes,
    fundRequestsRes,
    fundItemsRes,
    tranchesRes,
    transactionsRes,
    documentsRes,
    docVersionsRes,
    lpjRes,
    businessesRes,
    companiesRes,
    partnershipHistoryRes,
    articlesRes,
    achievementsRes,
    achievementCadresRes,
    medpartPackagesRes,
    medpartSubmissionsRes,
    feedbackRes,
    cmsRes,
    mediaAssetsRes,
    notificationsRes,
    activityLogsRes,
    auditLogsRes,
    cadreRegistryRes,
  ] = await Promise.all([
    admin.from("faculties").select("id, code, name").order("id", { ascending: true }),
    admin.from("study_programs").select("id, faculty_id, code, name").order("id", { ascending: true }),
    admin
      .from("cabinets")
      .select(
        "id, name, period_label, logo_key, philosophy, vision, mission, logo_mindmap_items, period_start, period_end, status, archived_at",
      )
      .order("period_start", { ascending: false }),
    admin
      .from("cabinet_leadership_profiles")
      .select(
        "id, cabinet_id, profile_id, leader_role, display_name, role_title, sub_role, tag, faculty_name, study_program_name, photo_key, is_full_body_photo, quote, duties, achievements, official_email, linkedin_url",
      ),
    admin
      .from("fields")
      .select(
        "id, cabinet_id, code, name, description, mandate, focus_areas, theme_color, icon_key, sort_order",
      )
      .order("sort_order", { ascending: true }),
    admin
      .from("compartments")
      .select("id, cabinet_id, field_id, code, name, description, sort_order")
      .order("sort_order", { ascending: true }),
    admin
      .from("master_positions")
      .select("id, cabinet_id, title, base_role, level, description"),
    isCabinetMember || perms.isSystemAdmin
      ? admin
          .from("cabinet_assignments")
          .select(
            "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, assigned_by, sk_number, status, started_at, ended_at",
          )
      : admin
          .from("cabinet_assignments")
          .select(
            "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, assigned_by, sk_number, status, started_at, ended_at",
          )
          .eq("user_id", perms.userId),
    isCabinetMember || perms.isSystemAdmin
      ? emptyResult([])
      : admin
          .from("cabinet_assignments")
          .select("cabinet_id, user_id, base_role, field_id, compartment_id, status")
          .eq("status", "active")
          .in("base_role", ["kabid", "kakom"]),
    admin
      .from("cabinet_service_assignments")
      .select("cabinet_id, service_key, compartment_id, updated_at"),
    admin
      .from("cabinet_policies")
      .select(
        "cabinet_id, lpj_reviewer_scope, ticket_reservation_ttl_sec, updated_at",
      ),
    canReadAllProfiles
      ? admin.from("profiles").select(PROFILE_SELECT_COLUMNS)
      : admin
          .from("profiles")
          .select(PROFILE_SELECT_COLUMNS)
          .eq("id", perms.userId),
    canReadProjects
      ? admin
          .from("projects")
          .select(
            "id, cabinet_id, field_id, compartment_id, name, purpose, description, start_date, main_event_date, target_date, hide_main_event_date_public, location, logo_key, cover_key, tag, operational_status, publication_status",
          )
      : emptyResult([]),
    isCabinetMember || perms.isPureProjectManager
      ? admin
          .from("project_managers")
          .select("id, project_id, user_id, assigned_by, status, assigned_at, ended_at")
      : emptyResult([]),
    isCabinetMember || perms.isPureProjectManager
      ? admin
          .from("project_roster")
          .select(
            "id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at",
          )
      : admin
          .from("project_roster")
          .select(
            "id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at",
          )
          .eq("user_id", perms.userId),
    isCabinetMember || perms.isPureProjectManager
      ? admin
          .from("project_progress_notes")
          .select(
            "id, project_id, author_id, stage, achievements, obstacles, plans, created_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    isCabinetMember || perms.isPureProjectManager
      ? admin
          .from("project_tasks")
          .select(
            "id, project_id, title, description, status, created_by, created_at, updated_at",
          )
      : emptyResult([]),
    isCabinetMember
      ? admin
          .from("pleno_notes")
          .select(
            "id, cabinet_id, compartment_id, calendar_event_id, title, meeting_date, leader_name, summary, decisions, follow_ups, deadline, created_by, created_at",
          )
          .order("meeting_date", { ascending: false })
      : emptyResult([]),
    isCabinetMember || perms.isPureProjectManager || perms.isSystemAdmin
      ? admin
          .from("calendar_events")
          .select(
            "id, cabinet_id, title, category, start_time, end_time, location, description, visibility, field_id, compartment_id, project_id, owner_user_id, created_at",
          )
      : emptyResult([]),
    admin
      .from("events")
      .select(
        "id, cabinet_id, project_id, field_id, compartment_id, title, description, organizer_unit, lead_organizer_user_id, poster_key, qris_image_key, category, schedule_start, schedule_end, location, public_terms, benefits, whatsapp_group_url, visibility, ticket_visibility, invite_token, status, has_certificate",
      ),
    admin
      .from("event_ticket_types")
      .select(
        "id, event_id, name, description, price, quota_total, quota_reserved, quota_sold, sales_start, sales_end, status",
      ),
    canReadOrgTicketOps
      ? admin
          .from("ticket_reservations")
          .select(
            "id, order_code, event_id, ticket_type_id, user_id, participant_name, participant_nim, participant_email, participant_phone, participant_faculty, participant_study_program, amount, sale_channel, payment_method, reservation_expires_at, proof_object_key, proof_file_name, proof_submitted_at, rejection_reason, payment_status, registration_status, created_at",
          )
      : admin
          .from("ticket_reservations")
          .select(
            "id, order_code, event_id, ticket_type_id, user_id, participant_name, participant_nim, participant_email, participant_phone, participant_faculty, participant_study_program, amount, sale_channel, payment_method, reservation_expires_at, proof_object_key, proof_file_name, proof_submitted_at, rejection_reason, payment_status, registration_status, created_at",
          )
          .eq("user_id", perms.userId),
    isOrgOrPm
      ? admin
          .from("correspondence_templates")
          .select(
            "id, cabinet_id, name, template_url, description, created_by, created_at, updated_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    isOrgOrPm
      ? admin
          .from("correspondence_activities")
          .select(
            "id, cabinet_id, scope_type, project_id, compartment_id, field_id, unit_name, created_by, activity_name, activity_date, created_at, updated_at",
          )
          .order("activity_date", { ascending: true })
          .order("created_at", { ascending: false })
      : emptyResult([]),
    isOrgOrPm
      ? admin
          .from("correspondence_requests")
          .select(
            "id, cabinet_id, activity_id, document_type, compartment_id, field_id, project_id, submitter_user_id, unit_name, title, destination_scope, destination_target, event_name, routing, description, document_external_url, document_key, status, reviewer_user_id, reviewer_notes, completed_at, ditmawa_status, ditmawa_notes, reopen_reason, created_at, updated_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    isOrgOrPm
      ? admin
          .from("correspondence_checklists")
          .select("id, correspondence_id, item_label, is_checked, sort_order")
          .order("sort_order", { ascending: true })
      : emptyResult([]),
    isOrgOrPm
      ? admin
          .from("fund_requests")
          .select(
            "id, cabinet_id, project_id, submitter_user_id, unit_name, purpose, requested_amount, approved_amount, proposal_key, proposal_external_url, disbursement_bank, disbursement_account_number, status, reviewer_user_id, reviewer_notes, created_at, updated_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    isOrgOrPm
      ? admin
          .from("fund_request_items")
          .select("id, fund_request_id, description, amount, sort_order")
          .order("sort_order", { ascending: true })
      : emptyResult([]),
    isOrgOrPm
      ? admin
          .from("fund_disbursement_tranches")
          .select(
            "id, fund_request_id, tranche_number, amount, disbursement_status, proof_object_key, proof_file_name, transferred_at, confirmed_at",
          )
          .order("tranche_number", { ascending: true })
      : emptyResult([]),
    isOrgOrPm
      ? admin
          .from("finance_transactions")
          .select(
            "id, cabinet_id, field_id, compartment_id, project_id, tx_date, type, wallet_scope, transfer_kind, activity_name, category, amount, description, source_account, destination_account, status, reference_code, linked_transaction_id, proof_object_key, proof_file_name, proof_external_url, rejection_reason, recorded_by",
          )
          .order("tx_date", { ascending: false })
      : emptyResult([]),
    isCabinetMember || perms.isPureProjectManager
      ? admin
          .from("documents")
          .select(
            "id, cabinet_id, project_id, uploader_user_id, title, category, current_version, status, created_at, updated_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    isCabinetMember || perms.isPureProjectManager
      ? admin
          .from("document_versions")
          .select(
            "id, document_id, version_number, file_object_key, external_url, created_at",
          )
          .order("version_number", { ascending: false })
      : emptyResult([]),
    isCabinetMember || perms.isPureProjectManager
      ? admin
          .from("lpj_reports")
          .select(
            "id, cabinet_id, project_id, submitter_user_id, title, section_1_identity, section_2_summary, section_3_execution, section_4_attendance, section_5_finance, section_6_documentation, section_7_evaluation, attachment_key, status, reviewer_user_id, reviewer_notes, created_at, updated_at",
          )
      : emptyResult([]),
    admin
      .from("cadre_businesses")
      .select(
        "id, owner_user_id, name, category, description, image_key, products_services, contact_public, social_links, review_status, publication_status, reviewer_notes, created_at",
      ),
    canReadCompanies
      ? admin
          .from("company_partners")
          .select(
            "id, name, category, industry, social_media_url, email, whatsapp_number, address, official_contact, pic_private_name, pic_private_contact, relation_status",
          )
      : emptyResult([]),
    canReadCompanies
      ? admin
          .from("partnership_histories")
          .select(
            "id, company_id, project_id, project_name_snapshot, interaction_date, notes",
          )
          .order("interaction_date", { ascending: false })
      : emptyResult([]),
    admin
      .from("articles")
      .select(
        "id, title, slug, excerpt, body, cover_key, source_url, category, author_name, status, published_at, created_at",
      )
      .order("created_at", { ascending: false }),
    admin
      .from("achievements")
      .select(
        "id, title, category, level, year, description, documentation_key, status, published_at",
      )
      .order("year", { ascending: false }),
    admin
      .from("achievement_cadres")
      .select("id, achievement_id, profile_id, cadre_name_snapshot, cadre_nim_snapshot"),
    admin
      .from("medpart_packages")
      .select(
        "id, name, type, price, description, benefits, requirements, requirement_items, qris_image_key, qris_note, is_active",
      ),
    canReadMedpartSubmissions
      ? admin
          .from("medpart_submissions")
          .select(
            "id, package_id, tracking_code, applicant_name, organization, contact_email, contact_phone, event_instagram, event_name, package_type, package_name_snapshot, amount, requested_publish_date, proposal_link, poster_link, poster_object_key, event_description, requirement_proofs, payment_proof_key, payment_status, payment_reject_reason, requirement_status, requirement_reject_reason, document_status, document_revision_reason, status, reviewer_notes, resubmitted_at, published_at, created_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    canReadFeedback
      ? admin
          .from("feedback_submissions")
          .select(
            "id, receipt_code, category, title, message, sender_name_optional, sender_contact_optional, status, routed_compartment_id, routed_unit_label, followup_notes, created_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    admin.from("cms_site_settings").select("key, payload"),
    isCabinetMember ||
    perms.canManageArticles ||
    perms.canReviewMedpart ||
    perms.isSystemAdmin
      ? admin
          .from("media_assets")
          .select(
            "id, title, object_key, tag, mime_type, size_bytes, uploaded_by, created_at",
          )
          .order("created_at", { ascending: false })
      : emptyResult([]),
    admin
      .from("notifications")
      .select(
        "id, user_id, category, title, message, source_route, is_read, created_at",
      )
      .or(`user_id.is.null,user_id.eq.${perms.userId}`)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("activity_logs")
      .select(
        "id, actor_user_id, actor_name, action, target, module, project_id, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100),
    canReadAuditLogs
      ? admin
          .from("audit_logs")
          .select(
            "id, actor_id, actor_name, action, resource_type, resource_id, before_state, after_state, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(100)
      : emptyResult([]),
    canReadCadreRegistry
      ? admin
          .from("cadre_registry")
          .select(
            "id, nim, name, study_program, batch_year, cohort_label, preset_member_id, matched_profile_id, imported_by, imported_at",
          )
          .order("imported_at", { ascending: false })
      : emptyResult([]),
  ]);

  const rawFaculties = assertDbOk("faculties", facultiesRes) as Array<{
    id: string;
    code: string;
    name: string;
  }>;
  const rawStudyPrograms = assertDbOk(
    "study_programs",
    studyProgramsRes,
  ) as StudyProgram[];
  const { faculties, facultyNameMap, studyProgramNameMap } = mapFaculties(
    rawFaculties,
    rawStudyPrograms,
  );

  const cabinets = mapCabinets(
    assertDbOk("cabinets", cabinetsRes) as RawCabinetRow[],
  );
  const activeCabinet =
    cabinets.find((c) => c.status === "active") ?? cabinets[0] ?? null;
  const activeCabinetId = perms.activeCabinetId ?? activeCabinet?.id ?? null;
  const isInActiveCabinet = (cabinetId: string): boolean =>
    activeCabinetId !== null && cabinetId === activeCabinetId;

  const allRawAssignments = assertDbOk(
    "cabinet_assignments",
    assignmentsRes,
  ) as RawAssignmentRow[];
  const scopedAssignments =
    perms.isSystemAdmin
      ? allRawAssignments
      : isCabinetMember
        ? allRawAssignments.filter((a) => a.cabinet_id === activeCabinetId)
      : allRawAssignments.filter((a) => a.user_id === perms.userId);

  const unitLeaderRows = (
    isCabinetMember || perms.isSystemAdmin
      ? allRawAssignments
      : (assertDbOk(
          "unit leader assignments",
          unitLeaderAssignmentsRes,
        ) as Array<{
          cabinet_id: string;
          user_id: string;
          base_role: BaseRole;
          field_id: string | null;
          compartment_id: string | null;
          status: "active" | "ended";
        }>)
  );

  const activeRolesByUser = new Map<string, BaseRole[]>();
  for (const asg of scopedAssignments) {
    if (
      asg.status === "active" &&
      (!activeCabinetId || asg.cabinet_id === activeCabinetId)
    ) {
      const roles = activeRolesByUser.get(asg.user_id) ?? [];
      roles.push(asg.base_role);
      activeRolesByUser.set(asg.user_id, roles);
    }
  }

  const kabidUserByField = new Map<string, string>();
  const kakomUserByComp = new Map<string, string>();
  for (const asg of unitLeaderRows) {
    if (
      asg.status === "active" &&
      (!activeCabinetId || asg.cabinet_id === activeCabinetId)
    ) {
      if (asg.base_role === "kabid" && asg.field_id && !kabidUserByField.has(asg.field_id)) {
        kabidUserByField.set(asg.field_id, asg.user_id);
      }
      if (
        asg.base_role === "kakom" &&
        asg.compartment_id &&
        !kakomUserByComp.has(asg.compartment_id)
      ) {
        kakomUserByComp.set(asg.compartment_id, asg.user_id);
      }
    }
  }

  const rawLeadershipRows = assertDbOk(
    "cabinet_leadership_profiles",
    leadershipRes,
  ) as RawLeadershipRow[];
  const authLeaderRoleUserMap = new Map<string, string>();
  for (const asg of unitLeaderRows) {
    if (
      asg.status === "active" &&
      (asg.base_role === "ketum" || asg.base_role === "waketum")
    ) {
      const k = `${asg.cabinet_id}:${asg.base_role}`;
      if (!authLeaderRoleUserMap.has(k)) authLeaderRoleUserMap.set(k, asg.user_id);
    }
  }
  for (const asg of scopedAssignments) {
    if (
      asg.status === "active" &&
      (asg.base_role === "ketum" || asg.base_role === "waketum")
    ) {
      const k = `${asg.cabinet_id}:${asg.base_role}`;
      if (!authLeaderRoleUserMap.has(k)) authLeaderRoleUserMap.set(k, asg.user_id);
    }
  }
  const authLeadershipPhotoByUser = new Map<string, string>();
  for (const l of rawLeadershipRows) {
    const linkedId =
      l.profile_id ?? authLeaderRoleUserMap.get(`${l.cabinet_id}:${l.leader_role}`) ?? null;
    if (linkedId && l.photo_key && !authLeadershipPhotoByUser.has(linkedId)) {
      authLeadershipPhotoByUser.set(linkedId, l.photo_key);
    }
  }

  const rawProfiles = assertDbOk("profiles", profilesRes) as RawProfileRow[];
  const visibleProfileRows = canReadAllProfiles
    ? rawProfiles
    : rawProfiles.filter((p) => p.id === perms.userId);

  const mappedUsers: BootstrapUser[] = visibleProfileRows.map((p) => {
    const effectiveRow =
      !p.avatar_key && authLeadershipPhotoByUser.has(p.id)
        ? { ...p, avatar_key: authLeadershipPhotoByUser.get(p.id)! }
        : p;
    return mapProfileRowToUser(effectiveRow, {
      activeRoles: activeRolesByUser.get(p.id) ?? [],
      facultyNameMap,
      studyProgramNameMap,
    });
  });

  const rawProfileById = new Map<string, RawProfileRow>();
  for (const rp of rawProfiles) rawProfileById.set(rp.id, rp);
  const authLeadershipOverlay = new Map<string, LeadershipProfileOverlay>();
  for (const l of rawLeadershipRows) {
    const key = `${l.cabinet_id}:${l.leader_role}`;
    const linkedId = l.profile_id ?? authLeaderRoleUserMap.get(key) ?? null;
    if (!linkedId) continue;
    const rp = rawProfileById.get(linkedId);
    if (!rp) continue;
    const facName = rp.faculty_id ? (facultyNameMap.get(rp.faculty_id) ?? "") : "";
    const spName =
      rp.study_program && rp.study_program.trim() !== ""
        ? rp.study_program.trim()
        : rp.study_program_id
          ? (studyProgramNameMap.get(rp.study_program_id) ?? "")
          : "";
    authLeadershipOverlay.set(key, {
      profile_id: linkedId,
      display_name: rp.name,
      faculty_name: facName,
      study_program_name: spName,
      photo_key: rp.avatar_key ?? l.photo_key,
    });
  }

  const profileById = new Map<string, BootstrapUser>();
  for (const u of mappedUsers) {
    profileById.set(u.id, u);
  }

  const currentUser = profileById.get(perms.userId) ?? null;
  const ownNimRaw = currentUser?.nim ?? null;
  const ownNimLower = ownNimRaw?.toLowerCase() ?? null;

  const allFieldRows = assertDbOk("fields", fieldsRes) as RawFieldRow[];
  const allCompartmentRows = assertDbOk("compartments", compartmentsRes) as RawCompartmentRow[];
  const rawFieldRows = perms.isSystemAdmin
    ? allFieldRows
    : allFieldRows.filter((field) => field.cabinet_id === activeCabinetId);
  const rawCompartmentRows = perms.isSystemAdmin
    ? allCompartmentRows
    : allCompartmentRows.filter((compartment) => compartment.cabinet_id === activeCabinetId);

  const cabinetAssignments: CabinetAssignment[] = scopedAssignments.map((a) => ({
    id: a.id,
    user_id: a.user_id,
    cabinet_id: a.cabinet_id,
    master_position_id: a.master_position_id,
    base_role: a.base_role,
    position_title: a.position_title,
    field_id: a.field_id ?? null,
    compartment_id: a.compartment_id ?? null,
    assigned_by: a.assigned_by ?? "",
    sk_number: a.sk_number ?? undefined,
    status: a.status,
    started_at: a.started_at,
    ended_at: a.ended_at ?? null,
  }));

  const rawServiceRows = assertDbOk(
    "cabinet_service_assignments",
    serviceAssignmentsRes,
  ) as Array<{
    cabinet_id: string;
    service_key: SpecialServiceKey;
    compartment_id: string;
    updated_at: string;
  }>;
  const rawPolicies = assertDbOk("cabinet_policies", policiesRes) as Array<{
    cabinet_id: string;
    lpj_reviewer_scope: LpjReviewerScope;
    updated_at: string;
  }>;

  const serviceByCabinet = new Map<string, CabinetServiceAssignment>();
  for (const cab of cabinets.filter((item) => perms.isSystemAdmin || item.id === activeCabinetId)) {
    serviceByCabinet.set(cab.id, {
      cabinet_id: cab.id,
      service_owners: {} as Record<SpecialServiceKey, string>,
      lpj_reviewer_scope: "both",
    });
  }
  for (const sa of rawServiceRows) {
    if (!perms.isSystemAdmin && sa.cabinet_id !== activeCabinetId) continue;
    const entry = serviceByCabinet.get(sa.cabinet_id) ?? {
      cabinet_id: sa.cabinet_id,
      service_owners: {} as Record<SpecialServiceKey, string>,
      lpj_reviewer_scope: "both",
    };
    entry.service_owners[sa.service_key] = sa.compartment_id;
    entry.updated_at = sa.updated_at;
    serviceByCabinet.set(sa.cabinet_id, entry);
  }
  for (const pol of rawPolicies) {
    if (!perms.isSystemAdmin && pol.cabinet_id !== activeCabinetId) continue;
    const entry = serviceByCabinet.get(pol.cabinet_id);
    if (entry) {
      entry.lpj_reviewer_scope = pol.lpj_reviewer_scope ?? "both";
      entry.updated_at = pol.updated_at;
    }
  }

  // Projects & project-scoped helpers
  const rawAllProjects = assertDbOk("projects", projectsRes) as RawProjectRow[];
  const projectFieldMap = new Map<string, string>();
  const projectCompMap = new Map<string, string>();
  for (const p of rawAllProjects) {
    projectFieldMap.set(p.id, p.field_id);
    projectCompMap.set(p.id, p.compartment_id);
  }
  const compFieldMap = new Map<string, string>();
  for (const c of allCompartmentRows) {
    compFieldMap.set(c.id, c.field_id);
  }

  const visibleRawProjects = !canReadProjects
    ? []
    : isCabinetMember || perms.isSystemAdmin
      ? rawAllProjects.filter((p) => perms.isSystemAdmin || isInActiveCabinet(p.cabinet_id))
      : rawAllProjects.filter((p) => managedProjectSet.has(p.id));

  const rawProgressNotes = (
    assertDbOk("project_progress_notes", progressNotesRes) as BootstrapProjectProgressNote[]
  ).filter((n) =>
    isCabinetMember
      ? visibleRawProjects.some((p) => p.id === n.project_id)
      : perms.isPureProjectManager
        ? managedProjectSet.has(n.project_id)
        : false,
  );
  const notesByProject = new Map<string, BootstrapProjectProgressNote[]>();
  for (const note of rawProgressNotes) {
    const list = notesByProject.get(note.project_id) ?? [];
    list.push(note);
    notesByProject.set(note.project_id, list);
  }

  const projects = visibleRawProjects.map((p) =>
    mapProject(p, notesByProject.get(p.id) ?? [], {
      maskPublicDate: !isCabinetMember && !managedProjectSet.has(p.id),
    }),
  );

  const projectManagers = (
    assertDbOk("project_managers", projectManagersRes) as BootstrapProjectManager[]
  ).filter((pm) =>
    isCabinetMember
      ? visibleRawProjects.some((p) => p.id === pm.project_id)
      : perms.isPureProjectManager
        ? managedProjectSet.has(pm.project_id)
        : false,
  );

  const projectRoster = (
    assertDbOk("project_roster", projectRosterRes) as RosterMember[]
  ).filter((r) => {
    if (isCabinetMember) return visibleRawProjects.some((p) => p.id === r.project_id);
    if (perms.isPureProjectManager && managedProjectSet.has(r.project_id)) {
      return true;
    }
    return (
      r.user_id === perms.userId ||
      (ownNimLower !== null &&
        typeof r.nim === "string" &&
        r.nim.toLowerCase() === ownNimLower)
    );
  });

  const projectTasks = (
    assertDbOk("project_tasks", tasksRes) as ProjectTask[]
  ).filter((t) =>
    isCabinetMember
      ? visibleRawProjects.some((p) => p.id === t.project_id)
      : perms.isPureProjectManager
        ? managedProjectSet.has(t.project_id)
        : false,
  );

  const plenoNotes: PlenoNote[] = !isCabinetMember
    ? []
    : (
        assertDbOk("pleno_notes", plenoNotesRes) as Array<{
          id: string;
          cabinet_id: string;
          compartment_id: string;
          calendar_event_id: string | null;
          title: string;
          meeting_date: string;
          leader_name: string;
          summary: string | null;
          decisions: unknown;
          follow_ups: unknown;
          deadline: string | null;
          created_at: string;
        }>
      ).filter((pn) => isInActiveCabinet(pn.cabinet_id)).map((pn) => ({
        id: pn.id,
        workspace_id: pn.compartment_id,
        title: pn.title,
        date: pn.meeting_date,
        leader: pn.leader_name,
        summary: pn.summary ?? "",
        decisions: asStringArray(pn.decisions),
        follow_ups: asStringArray(pn.follow_ups),
        deadline: pn.deadline ?? undefined,
        calendar_event_id: pn.calendar_event_id ?? undefined,
        created_at: pn.created_at,
      }));

  const calendarEvents: CalendarEvent[] = (
    assertDbOk("calendar_events", calendarRes) as Array<{
      id: string;
      cabinet_id: string;
      title: string;
      category: CalendarEvent["category"];
      start_time: string;
      end_time: string;
      location: string | null;
      description: string | null;
      visibility: CalendarEvent["visibility"];
      field_id: string | null;
      compartment_id: string | null;
      project_id: string | null;
      owner_user_id: string;
      created_at: string;
    }>
  )
    .filter((ce) => {
      if (isCabinetMember) return isInActiveCabinet(ce.cabinet_id);
      if (perms.isPureProjectManager) {
        return (
          ce.visibility === "public" ||
          (ce.project_id !== null && managedProjectSet.has(ce.project_id))
        );
      }
      if (perms.isSystemAdmin) {
        return ce.visibility === "public";
      }
      return false;
    })
    .map((ce) => ({
      id: ce.id,
      cabinet_id: ce.cabinet_id,
      title: ce.title,
      category: ce.category,
      start_time: ce.start_time,
      end_time: ce.end_time,
      location: ce.location ?? "",
      description: ce.description ?? "",
      visibility: ce.visibility,
      related_project_id: ce.project_id ?? undefined,
      linked_project_id: ce.project_id ?? undefined,
      owner_user_id:
        isCabinetMember || perms.isPureProjectManager
          ? ce.owner_user_id
          : undefined,
      created_at: ce.created_at,
    }));

  // Events & ticket types
  const rawAllEvents = assertDbOk("events", eventsRes) as RawEventRow[];
  const eventById = new Map<string, RawEventRow>();
  for (const ev of rawAllEvents) {
    eventById.set(ev.id, ev);
  }

  const isPublicEvent = (e: RawEventRow) =>
    e.visibility === "public" &&
    e.ticket_visibility !== "private" &&
    (e.status === "published" || e.status === "ongoing" || e.status === "completed");

  const canManageEventRow = (e: RawEventRow): boolean => {
    if (!isInActiveCabinet(e.cabinet_id)) return false;
    if (perms.isTopManagement || perms.isSekum) return true;
    if (e.lead_organizer_user_id === perms.userId) return true;
    if (e.project_id && managedProjectSet.has(e.project_id)) return true;
    if (
      perms.isKabid &&
      !e.project_id &&
      !e.compartment_id &&
      e.field_id &&
      managedFieldSet.has(e.field_id)
    ) {
      return true;
    }
    if (e.compartment_id && (perms.isKakom || perms.isStaff) && managedCompartmentSet.has(e.compartment_id)) {
      return true;
    }
    if (
      (perms.isKakom || (perms.isStaff && perms.canScanAttendance)) &&
      e.project_id
    ) {
      const compId = projectCompMap.get(e.project_id);
      if (compId && managedCompartmentSet.has(compId)) return true;
    }
    return false;
  };

  const canViewEventOpsRow = (e: RawEventRow): boolean => {
    if (canManageEventRow(e)) return true;
    if (!isInActiveCabinet(e.cabinet_id) || !perms.isKabid) return false;
    if (e.field_id && managedFieldSet.has(e.field_id)) return true;
    if (e.compartment_id) {
      const compField = compFieldMap.get(e.compartment_id);
      if (compField && managedFieldSet.has(compField)) return true;
    }
    if (e.project_id) {
      const projField = projectFieldMap.get(e.project_id);
      if (projField && managedFieldSet.has(projField)) return true;
    }
    return false;
  };

  const events = rawAllEvents
    .filter((e) => {
      if (isCabinetMember) return isInActiveCabinet(e.cabinet_id) || isPublicEvent(e);
      if (perms.isPureProjectManager) {
        return isPublicEvent(e) || canManageEventRow(e);
      }
      return isPublicEvent(e);
    })
    .map((e) =>
      mapEvent(e, !isCabinetMember || !isInActiveCabinet(e.cabinet_id) || !canManageEventRow(e)),
    );

  const visibleEventIds = new Set(events.map((e) => e.id));
  const ticketTypes = (
    assertDbOk("event_ticket_types", ticketTypesRes) as EventTicketType[]
  ).filter((tt) => {
    if (!visibleEventIds.has(tt.event_id)) return false;
    const event = eventById.get(tt.event_id);
    if (isCabinetMember && event && isInActiveCabinet(event.cabinet_id)) return true;
    const ev = event;
    if (ev && perms.isPureProjectManager && canManageEventRow(ev)) return true;
    return tt.status !== "draft";
  });

  // Ticket reservations & issued tickets (STRICT Bendum PII isolation!)
  type RawReservation = TicketReservation & {
    user_id?: string | null;
    proof_object_key?: string | null;
  };
  const rawReservations = assertDbOk(
    "ticket_reservations",
    reservationsRes,
  ) as RawReservation[];

  const isOwnReservation = (r: RawReservation): boolean => {
    return r.user_id === perms.userId;
  };

  const reservations: TicketReservation[] = rawReservations
    .filter((r) => {
      if (isOwnReservation(r)) return true;
      if (perms.isBendum) return false;
      if (!canReadOrgTicketOps) return false;
      const ev = eventById.get(r.event_id);
      return ev ? canViewEventOpsRow(ev) : false;
    })
    .map(({ proof_object_key: _proofObjectKey, ...reservation }) => reservation);

  const ownReservationIds = new Set(
    rawReservations.filter(isOwnReservation).map((r) => r.id),
  );
  const ownReservationIdList = Array.from(ownReservationIds);
  const managedEventIds = rawAllEvents
    .filter((e) => canManageEventRow(e))
    .map((e) => e.id);

  // Project-scope helper and pre-filtered correspondence / fund / business rows (needed to resolve missing display names)
  const canAccessProjectScope = (projectId: string | null | undefined): boolean => {
    if (!projectId) return false;
    if (!rawAllProjects.some((p) => p.id === projectId && isInActiveCabinet(p.cabinet_id))) return false;
    if (managedProjectSet.has(projectId)) return true;
    if (perms.isKabid) {
      const fId = projectFieldMap.get(projectId);
      if (fId && managedFieldSet.has(fId)) return true;
    }
    if (perms.isKakom || perms.isStaff) {
      const cId = projectCompMap.get(projectId);
      if (cId && managedCompartmentSet.has(cId)) return true;
    }
    return false;
  };

  type RawCorrActivityRow = {
    id: string;
    cabinet_id: string;
    scope_type: CorrespondenceActivity["scope_type"];
    project_id: string | null;
    compartment_id: string | null;
    field_id: string | null;
    unit_name: string;
    created_by: string;
    activity_name: string;
    activity_date: string;
    created_at: string;
    updated_at: string;
  };

  type RawCorrRow = {
    id: string;
    cabinet_id: string;
    activity_id: string | null;
    document_type: CorrespondenceDocType | null;
    compartment_id: string | null;
    field_id: string | null;
    project_id: string | null;
    submitter_user_id: string;
    unit_name: string;
    title: string;
    destination_scope: string;
    destination_target: string;
    event_name: string;
    routing: CorrespondenceRequest["routing"];
    description: string | null;
    document_external_url: string | null;
    document_key: string | null;
    status: CorrespondenceRequest["status"];
    reviewer_notes: string | null;
    completed_at: string | null;
    ditmawa_status: CorrespondenceRequest["ditmawa_status"];
    ditmawa_notes: string | null;
    reopen_reason: string | null;
    created_at: string;
    updated_at: string;
  };

  const canAccessCorrespondenceUnit = (row: {
    cabinet_id: string;
    project_id: string | null;
    compartment_id: string | null;
    field_id: string | null;
    ownerId: string;
  }): boolean => {
    if (!isInActiveCabinet(row.cabinet_id)) return false;
    if (perms.isTopManagement || perms.isSekum) return true;
    if (row.ownerId === perms.userId) return true;
    if (perms.isBendum) return false;
    if (canAccessProjectScope(row.project_id)) return true;
    if (row.compartment_id) {
      if (managedCompartmentSet.has(row.compartment_id)) return true;
      const compField = compFieldMap.get(row.compartment_id);
      if (perms.isKabid && compField && managedFieldSet.has(compField)) return true;
    }
    if (row.field_id && perms.isKabid && managedFieldSet.has(row.field_id)) return true;
    return false;
  };

  const rawVisibleCorrActivities: RawCorrActivityRow[] = !isOrgOrPm
    ? []
    : (assertDbOk("correspondence_activities", corrActivitiesRes) as RawCorrActivityRow[]).filter(
        (act) =>
          canAccessCorrespondenceUnit({
            cabinet_id: act.cabinet_id,
            project_id: act.project_id,
            compartment_id: act.compartment_id,
            field_id: act.field_id,
            ownerId: act.created_by,
          }),
      );

  const rawVisibleCorrRows: RawCorrRow[] = !isOrgOrPm
    ? []
    : (assertDbOk("correspondence_requests", correspondenceRes) as RawCorrRow[]).filter(
        (cr) =>
          canAccessCorrespondenceUnit({
            cabinet_id: cr.cabinet_id,
            project_id: cr.project_id,
            compartment_id: cr.compartment_id,
            field_id: cr.field_id,
            ownerId: cr.submitter_user_id,
          }),
      );

  type RawFundRow = {
    id: string;
    cabinet_id: string;
    project_id: string | null;
    submitter_user_id: string;
    unit_name: string;
    purpose: string;
    requested_amount: number;
    approved_amount: number | null;
    proposal_key: string | null;
    proposal_external_url: string | null;
    disbursement_bank: string | null;
    disbursement_account_number: string | null;
    status: FundRequest["status"];
    reviewer_notes: string | null;
    created_at: string;
    updated_at: string;
  };

  const rawVisibleFundRows: RawFundRow[] = !isOrgOrPm
    ? []
    : (assertDbOk("fund_requests", fundRequestsRes) as RawFundRow[]).filter((fr) => {
        if (!isInActiveCabinet(fr.cabinet_id)) return false;
        if (perms.isTopManagement || perms.isBendum || perms.isSekum) {
          return true;
        }
        if (fr.submitter_user_id === perms.userId) return true;
        return canAccessProjectScope(fr.project_id);
      });

  type RawBusinessRow = {
    id: string;
    owner_user_id: string;
    name: string;
    category: string;
    description: string | null;
    image_key: string | null;
    products_services: unknown;
    contact_public: string | null;
    social_links: unknown;
    review_status: CadreBusiness["review_status"];
    publication_status: CadreBusiness["publication_status"];
    reviewer_notes: string | null;
    created_at: string;
  };

  const rawVisibleBusinesses: RawBusinessRow[] = (
    assertDbOk("cadre_businesses", businessesRes) as RawBusinessRow[]
  ).filter((b) => {
    if (b.owner_user_id === perms.userId) return true;
    if (perms.canManageBusinesses || perms.isTopManagement) return true;
    return b.review_status === "approved" && b.publication_status === "published";
  });

  const missingDisplayNameIds = canReadAllProfiles
    ? []
    : Array.from(
        new Set([
          ...kabidUserByField.values(),
          ...kakomUserByComp.values(),
          ...rawVisibleBusinesses.map((b) => b.owner_user_id),
          ...rawVisibleCorrActivities.map((act) => act.created_by),
          ...rawVisibleCorrRows.map((cr) => cr.submitter_user_id),
          ...rawVisibleFundRows.map((fr) => fr.submitter_user_id),
        ]),
      ).filter((id) => typeof id === "string" && id.length > 0 && !profileById.has(id));

  const issuedTicketsSelectCols =
    "id, reservation_id, event_id, ticket_type_id, ticket_token, participant_name, participant_nim, participant_email, issued_at, is_checked_in, checked_in_at, check_in_operator_id";

  const buildScopedIssuedTicketsQuery = () => {
    if (canReadOrgTicketOps) {
      if (perms.isTopManagement || perms.isSekum) {
        return admin.from("issued_tickets").select(issuedTicketsSelectCols);
      }
      if (managedEventIds.length > 0 && ownReservationIdList.length > 0) {
        return admin
          .from("issued_tickets")
          .select(issuedTicketsSelectCols)
          .or(
            `event_id.in.(${managedEventIds.join(",")}),reservation_id.in.(${ownReservationIdList.join(",")})`,
          );
      }
      if (managedEventIds.length > 0) {
        return admin
          .from("issued_tickets")
          .select(issuedTicketsSelectCols)
          .in("event_id", managedEventIds);
      }
      if (ownReservationIdList.length > 0) {
        return admin
          .from("issued_tickets")
          .select(issuedTicketsSelectCols)
          .in("reservation_id", ownReservationIdList);
      }
      return emptyResult([]);
    }

    if (ownReservationIdList.length > 0) {
      return admin
        .from("issued_tickets")
        .select(issuedTicketsSelectCols)
        .in("reservation_id", ownReservationIdList);
    }
    return emptyResult([]);
  };

  const [missingDisplayProfilesRes, issuedTicketsRes] = await Promise.all([
    !canReadAllProfiles && missingDisplayNameIds.length > 0
      ? admin
          .from("profiles")
          .select("id, name")
          .in("id", missingDisplayNameIds)
      : emptyResult([]),
    buildScopedIssuedTicketsQuery(),
  ]);

  const displayNameById = new Map<string, string>();
  for (const [id, user] of profileById.entries()) {
    displayNameById.set(id, user.name);
  }
  for (const row of assertDbOk(
    "display name profiles",
    missingDisplayProfilesRes,
  ) as Array<{ id: string; name: string }>) {
    displayNameById.set(row.id, row.name);
  }

  const fields: BootstrapField[] = rawFieldRows.map((f) => {
    const leaderUserId = kabidUserByField.get(f.id) ?? "";
    const leaderName = leaderUserId ? (displayNameById.get(leaderUserId) ?? "") : "";
    return {
      id: f.id,
      cabinet_id: f.cabinet_id,
      name: f.name,
      code: f.code,
      leader_name: leaderName,
      lead_name: leaderName,
      leader_user_id: isCabinetMember || perms.isSystemAdmin ? leaderUserId : "",
      description: f.description ?? "",
      mandate: f.mandate ?? "",
      focus_areas: asStringArray(f.focus_areas),
      theme_color: f.theme_color ?? null,
      icon_key: f.icon_key ?? null,
      icon_path: resolvePublicAssetUrl(f.icon_key) ?? "",
      sort_order: Number(f.sort_order ?? 0),
    };
  });

  const compartments: BootstrapCompartment[] = rawCompartmentRows.map((c) => {
    const leaderUserId = kakomUserByComp.get(c.id) ?? "";
    const leaderName = leaderUserId ? (displayNameById.get(leaderUserId) ?? "") : "";
    return {
      id: c.id,
      field_id: c.field_id,
      cabinet_id: c.cabinet_id,
      name: c.name,
      code: c.code,
      leader_name: leaderName,
      leader_user_id: isCabinetMember || perms.isSystemAdmin ? leaderUserId : "",
      description: c.description ?? "",
      sort_order: Number(c.sort_order ?? 0),
    };
  });

  const rawIssuedTickets = assertDbOk(
    "issued_tickets",
    issuedTicketsRes,
  ) as IssuedTicket[];

  const isOwnIssuedTicket = (t: IssuedTicket): boolean => {
    return ownReservationIds.has(t.reservation_id);
  };

  const issuedTickets = rawIssuedTickets.filter((t) => {
    if (isOwnIssuedTicket(t)) return true;
    if (perms.isBendum) return false;
    if (!canReadOrgTicketOps) return false;
    const ev = eventById.get(t.event_id);
    return ev ? canViewEventOpsRow(ev) : false;
  });

  // Correspondence
  const rawChecklists = assertDbOk(
    "correspondence_checklists",
    checklistsRes,
  ) as Array<{
    id: string;
    correspondence_id: string;
    item_label: string;
    is_checked: boolean;
  }>;
  const checklistsByCorr = new Map<
    string,
    Array<{ id: string; item: string; checked: boolean }>
  >();
  for (const cl of rawChecklists) {
    const list = checklistsByCorr.get(cl.correspondence_id) ?? [];
    list.push({ id: cl.id, item: cl.item_label, checked: Boolean(cl.is_checked) });
    checklistsByCorr.set(cl.correspondence_id, list);
  }

  const correspondenceTemplates: CorrespondenceTemplate[] = !isOrgOrPm
    ? []
    : (
        assertDbOk("correspondence_templates", corrTemplatesRes) as CorrespondenceTemplate[]
      ).filter((t) => isInActiveCabinet(t.cabinet_id));

  const correspondenceActivities: CorrespondenceActivity[] =
    rawVisibleCorrActivities.map((act) => ({
      id: act.id,
      cabinet_id: act.cabinet_id,
      scope_type: act.scope_type,
      project_id: act.project_id ?? undefined,
      compartment_id: act.compartment_id ?? undefined,
      field_id: act.field_id ?? undefined,
      unit_name: act.unit_name,
      created_by: act.created_by,
      creator_name: displayNameById.get(act.created_by) ?? "",
      activity_name: act.activity_name,
      activity_date: act.activity_date,
      created_at: act.created_at,
      updated_at: act.updated_at,
    }));

  const correspondenceRequests: CorrespondenceRequest[] = rawVisibleCorrRows.map(
    (cr) => {
      const submitterName = displayNameById.get(cr.submitter_user_id) ?? "";
      return {
        id: cr.id,
        cabinet_id: cr.cabinet_id,
        activity_id: cr.activity_id ?? undefined,
        document_type: cr.document_type ?? undefined,
        compartment_id: cr.compartment_id ?? undefined,
        field_id: cr.field_id ?? undefined,
        submitter_user_id: cr.submitter_user_id,
        submitter_name: submitterName,
        unit_name: cr.unit_name,
        title: cr.title,
        purpose: cr.event_name,
        routing: cr.routing,
        description: cr.description ?? "",
        document_url: cr.document_external_url ?? cr.document_key ?? "",
        document_key: cr.document_key ?? undefined,
        document_external_url: cr.document_external_url ?? undefined,
        destination_scope: cr.destination_scope as "internal" | "external" | undefined,
        destination_target: cr.destination_target ?? undefined,
        event_name: cr.event_name ?? undefined,
        status: cr.status,
        checklist: checklistsByCorr.get(cr.id) ?? [],
        reviewer_notes: cr.reviewer_notes ?? undefined,
        issued_at: cr.completed_at ?? undefined,
        ditmawa_status: cr.ditmawa_status,
        ditmawa_notes: cr.ditmawa_notes ?? undefined,
        reopen_reason: cr.reopen_reason ?? undefined,
        created_at: cr.created_at,
        updated_at: cr.updated_at,
        subject: cr.title,
        requester_name: submitterName,
        destination: cr.destination_target,
        project_id: cr.project_id ?? undefined,
      };
    },
  );

  // Fund requests
  const rawFundItems = assertDbOk(
    "fund_request_items",
    fundItemsRes,
  ) as Array<{
    fund_request_id: string;
    description: string;
    amount: number;
  }>;
  const itemsByFund = new Map<
    string,
    Array<{ description: string; amount: number }>
  >();
  for (const item of rawFundItems) {
    const list = itemsByFund.get(item.fund_request_id) ?? [];
    list.push({
      description: item.description,
      amount: Number(item.amount ?? 0),
    });
    itemsByFund.set(item.fund_request_id, list);
  }

  const rawTranches = assertDbOk(
    "fund_disbursement_tranches",
    tranchesRes,
  ) as Array<{
    id: string;
    fund_request_id: string;
    tranche_number: number;
    amount: number;
    disbursement_status: FundRequest["tranches"][number]["disbursement_status"];
    proof_object_key: string | null;
    proof_file_name: string | null;
    transferred_at: string | null;
    confirmed_at: string | null;
  }>;
  const tranchesByFund = new Map<string, FundRequest["tranches"]>();
  for (const tr of rawTranches) {
    const list = tranchesByFund.get(tr.fund_request_id) ?? [];
    list.push({
      id: tr.id,
      tranche_number: tr.tranche_number,
      amount: Number(tr.amount ?? 0),
      disbursement_status: tr.disbursement_status,
      proof_object_key: tr.proof_object_key ?? undefined,
      proof_file_name: tr.proof_file_name ?? undefined,
      transferred_at: tr.transferred_at ?? undefined,
      confirmed_at: tr.confirmed_at ?? undefined,
    });
    tranchesByFund.set(tr.fund_request_id, list);
  }

  const fundRequests: FundRequest[] = rawVisibleFundRows.map((fr) => {
    const submitterName = displayNameById.get(fr.submitter_user_id) ?? "";
    return {
      id: fr.id,
      cabinet_id: fr.cabinet_id,
      submitter_user_id: fr.submitter_user_id,
      submitter_name: submitterName,
      unit_name: fr.unit_name,
      project_id: fr.project_id ?? undefined,
      purpose: fr.purpose,
      requested_amount: Number(fr.requested_amount ?? 0),
      approved_amount:
        fr.approved_amount !== null && fr.approved_amount !== undefined
          ? Number(fr.approved_amount)
          : undefined,
      items: itemsByFund.get(fr.id) ?? [],
      proposal_url: fr.proposal_external_url ?? fr.proposal_key ?? "",
      status: fr.status,
      reviewer_notes: fr.reviewer_notes ?? undefined,
      tranches: tranchesByFund.get(fr.id) ?? [],
      created_at: fr.created_at,
      updated_at: fr.updated_at,
      title: fr.purpose,
      amount_requested: Number(fr.requested_amount ?? 0),
      requester_name: submitterName,
      disbursement_bank: fr.disbursement_bank ?? undefined,
      disbursement_account_number: fr.disbursement_account_number ?? undefined,
    };
  });

  // Finance transactions
  const transactions: FinanceTransaction[] = !isOrgOrPm
    ? []
    : (
        assertDbOk("finance_transactions", transactionsRes) as Array<{
          id: string;
          cabinet_id: string;
          field_id: string | null;
          compartment_id: string | null;
          project_id: string | null;
          tx_date: string;
          type: FinanceTransaction["type"];
          wallet_scope?: FinanceTransaction["wallet_scope"] | null;
          transfer_kind?: FinanceTransaction["transfer_kind"] | null;
          activity_name?: string | null;
          category: string;
          amount: number;
          description: string | null;
          source_account: string;
          destination_account: string | null;
          status: FinanceTransaction["status"];
          reference_code: string | null;
          linked_transaction_id?: string | null;
          proof_object_key: string | null;
          proof_file_name: string | null;
          proof_external_url?: string | null;
          rejection_reason?: string | null;
          recorded_by: string;
        }>
      )
        .filter((tx) => {
          if (!isInActiveCabinet(tx.cabinet_id)) return false;
          if (perms.isTopManagement || perms.isBendum || perms.isSekum) {
            return true;
          }
          if (tx.recorded_by === perms.userId) return true;
          if (
            perms.isKabid &&
            ((tx.field_id && managedFieldSet.has(tx.field_id)) ||
              (tx.compartment_id &&
                compFieldMap.has(tx.compartment_id) &&
                managedFieldSet.has(compFieldMap.get(tx.compartment_id)!)))
          ) {
            return true;
          }
          if (
            (perms.isKakom || perms.isStaff) &&
            tx.compartment_id &&
            managedCompartmentSet.has(tx.compartment_id)
          ) {
            return true;
          }
          return canAccessProjectScope(tx.project_id);
        })
        .map((tx) => {
          const inferredScope: FinanceTransaction["wallet_scope"] =
            tx.wallet_scope === "unit" || tx.wallet_scope === "cabinet"
              ? tx.wallet_scope
              : (tx.project_id || tx.compartment_id || tx.field_id) &&
                  tx.source_account !== "Kas Pusat"
                ? "unit"
                : "cabinet";
          return {
            id: tx.id,
            cabinet_id: tx.cabinet_id,
            unit_id: tx.compartment_id ?? tx.field_id ?? undefined,
            field_id: tx.field_id ?? undefined,
            compartment_id: tx.compartment_id ?? undefined,
            project_id: tx.project_id ?? undefined,
            date: tx.tx_date,
            type: tx.type,
            wallet_scope: inferredScope,
            transfer_kind: tx.transfer_kind ?? "standard",
            activity_name: tx.activity_name ?? "",
            category: tx.category,
            amount: Number(tx.amount ?? 0),
            description: tx.description ?? "",
            source_account: tx.source_account,
            destination_account: tx.destination_account ?? undefined,
            status: tx.status,
            reference_id: tx.reference_code ?? undefined,
            linked_transaction_id: tx.linked_transaction_id ?? undefined,
            proof_object_key: tx.proof_object_key ?? undefined,
            proof_file_name: tx.proof_file_name ?? undefined,
            proof_external_url: tx.proof_external_url ?? undefined,
            rejection_reason: tx.rejection_reason ?? undefined,
          };
        });

  // Documents & LPJ
  const rawDocVersions = assertDbOk(
    "document_versions",
    docVersionsRes,
  ) as Array<{
    document_id: string;
    version_number: number;
    file_object_key: string | null;
    external_url: string | null;
  }>;
  const latestVersionByDoc = new Map<
    string,
    { file_object_key: string | null; external_url: string | null }
  >();
  for (const dv of rawDocVersions) {
    if (!latestVersionByDoc.has(dv.document_id)) {
      latestVersionByDoc.set(dv.document_id, dv);
    }
  }

  const documents: DocumentItem[] =
    !isCabinetMember && !perms.isPureProjectManager
      ? []
      : (
          assertDbOk("documents", documentsRes) as Array<{
            id: string;
            cabinet_id: string;
            project_id: string | null;
            uploader_user_id: string;
            title: string;
            category: DocumentItem["category"];
            current_version: number;
            status: DocumentItem["status"];
            created_at: string;
            updated_at: string;
          }>
        )
          .filter((d) =>
            isInActiveCabinet(d.cabinet_id) &&
            (isCabinetMember ||
              (d.project_id !== null && managedProjectSet.has(d.project_id))),
          )
          .map((d) => {
            const ver = latestVersionByDoc.get(d.id);
            return {
              id: d.id,
              cabinet_id: d.cabinet_id,
              uploader_user_id: d.uploader_user_id,
              title: d.title,
              category: d.category,
              file_or_url: ver?.external_url ?? ver?.file_object_key ?? "",
              version: d.current_version,
              status: d.status,
              related_project_id: d.project_id ?? undefined,
              created_at: d.created_at,
              updated_at: d.updated_at,
            };
          });

  const lpjReports: LPJItem[] =
    !isCabinetMember && !perms.isPureProjectManager
      ? []
      : (assertDbOk("lpj_reports", lpjRes) as LPJItem[]).filter((l) =>
          isInActiveCabinet(l.cabinet_id) &&
          (isCabinetMember || managedProjectSet.has(l.project_id)),
        );

  // Businesses (own + published+approved, or all for curator / top management)
  const businesses: CadreBusiness[] = rawVisibleBusinesses.map((b) => {
    const canSeeReviewNotes =
      b.owner_user_id === perms.userId ||
      perms.canManageBusinesses ||
      perms.isTopManagement;
    const maskedOwnerUserId =
      !canReadAllProfiles && b.owner_user_id !== perms.userId
        ? ""
        : b.owner_user_id;
    return {
      id: b.id,
      owner_user_id: maskedOwnerUserId,
      owner_name: displayNameById.get(b.owner_user_id) ?? "",
      name: b.name,
      category: b.category,
      description: b.description ?? "",
      image_url: resolvePublicAssetUrl(b.image_key) ?? "",
      products_services: asStringArray(b.products_services),
      contact_public: b.contact_public ?? "",
      social_links: asObjectArray<{ platform: string; url: string }>(
        b.social_links,
      ).map((s) => ({
        platform: String(s.platform ?? ""),
        url: String(s.url ?? ""),
      })),
      review_status: b.review_status,
      publication_status: b.publication_status,
      reviewer_notes: canSeeReviewNotes
        ? (b.reviewer_notes ?? undefined)
        : undefined,
      created_at: b.created_at,
    };
  });

  // Companies (strictly masked PIC unless canReadPrivatePartnerPic)
  const rawHistories = assertDbOk(
    "partnership_histories",
    partnershipHistoryRes,
  ) as Array<{
    company_id: string;
    project_id: string | null;
    project_name_snapshot: string | null;
    interaction_date: string;
    notes: string;
  }>;
  const historiesByCompany = new Map<
    string,
    Array<{ date: string; notes: string; project_name?: string }>
  >();
  for (const h of rawHistories) {
    const canSeeHistory =
      perms.canReadPrivatePartnerPic ||
      perms.isTopManagement ||
      (h.project_id !== null && canAccessProjectScope(h.project_id));
    if (!canSeeHistory) continue;
    const list = historiesByCompany.get(h.company_id) ?? [];
    list.push({
      date: h.interaction_date,
      notes: h.notes,
      project_name: h.project_name_snapshot ?? undefined,
    });
    historiesByCompany.set(h.company_id, list);
  }

  const companies: BootstrapCompanyPartner[] = !canReadCompanies
    ? []
    : (
        assertDbOk("company_partners", companiesRes) as Array<{
          id: string;
          name: string;
          category: CompanyPartner["category"];
          industry: string | null;
          social_media_url?: string | null;
          email?: string | null;
          whatsapp_number?: string | null;
          address?: string | null;
          official_contact: string | null;
          pic_private_name: string | null;
          pic_private_contact: string | null;
          relation_status: CompanyPartner["relation_status"];
        }>
      ).map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        industry: c.industry ?? "",
        social_media_url: c.social_media_url ?? "",
        email: c.email ?? "",
        whatsapp_number: c.whatsapp_number ?? "",
        address: c.address ?? "",
        official_contact: c.official_contact ?? "",
        pic_private_name: perms.canReadPrivatePartnerPic
          ? (c.pic_private_name ?? "")
          : null,
        pic_private_contact: perms.canReadPrivatePartnerPic
          ? (c.pic_private_contact ?? "")
          : null,
        relation_status: c.relation_status,
        history_notes: historiesByCompany.get(c.id) ?? [],
      }));

  // Articles
  const canReadAllArticles =
    perms.canManageArticles || perms.isTopManagement || perms.isSekum;
  const articles: ArticleItem[] = (
    assertDbOk("articles", articlesRes) as Array<{
      id: string;
      title: string;
      slug: string;
      excerpt: string | null;
      body: string | null;
      cover_key: string | null;
      source_url: string | null;
      category: string;
      author_name: string;
      status: ArticleItem["status"];
      published_at: string | null;
      created_at: string;
    }>
  )
    .filter((a) => canReadAllArticles || a.status === "published")
    .map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      excerpt: a.excerpt ?? "",
      body: a.body ?? "",
      cover_url: resolvePublicAssetUrl(a.cover_key) ?? "",
      source_url: a.source_url ?? undefined,
      category: a.category,
      author_name: a.author_name,
      status: a.status,
      published_at: a.published_at ?? undefined,
      created_at: a.created_at,
    }));

  // Achievements
  const canReadAllAchievements =
    perms.canManageAchievements ||
    perms.canManageCadres ||
    perms.isTopManagement;
  const rawAchCadres = assertDbOk(
    "achievement_cadres",
    achievementCadresRes,
  ) as Array<{
    id?: string;
    achievement_id: string;
    profile_id: string | null;
    cadre_name_snapshot: string;
    cadre_nim_snapshot?: string | null;
  }>;
  const achCadreMap = new Map<
    string,
    {
      ids: string[];
      names: string[];
      nims: string[];
      cadres: Array<{
        id?: string;
        profile_id: string | null;
        cadre_name_snapshot: string;
        cadre_nim_snapshot: string;
      }>;
      hasSelf: boolean;
    }
  >();
  for (const ac of rawAchCadres) {
    const entry = achCadreMap.get(ac.achievement_id) ?? {
      ids: [],
      names: [],
      nims: [],
      cadres: [],
      hasSelf: false,
    };
    if (ac.profile_id) entry.ids.push(ac.profile_id);
    if (ac.profile_id === perms.userId) entry.hasSelf = true;
    entry.names.push(ac.cadre_name_snapshot);
    const nimSnap = ac.cadre_nim_snapshot?.trim() || "";
    if (nimSnap) entry.nims.push(nimSnap);
    entry.cadres.push({
      id: ac.id,
      profile_id: ac.profile_id ?? null,
      cadre_name_snapshot: ac.cadre_name_snapshot,
      cadre_nim_snapshot: nimSnap,
    });
    achCadreMap.set(ac.achievement_id, entry);
  }

  const achievements: AchievementItem[] = (
    assertDbOk("achievements", achievementsRes) as Array<{
      id: string;
      title: string;
      category: string;
      level: AchievementItem["level"];
      year: string;
      description: string | null;
      documentation_key: string | null;
      status: AchievementItem["status"];
      published_at: string | null;
    }>
  )
    .filter(
      (a) =>
        canReadAllAchievements ||
        a.status === "published" ||
        Boolean(achCadreMap.get(a.id)?.hasSelf),
    )
    .map((a) => {
      const meta = achCadreMap.get(a.id);
      const canSeeProfileIds =
        canReadAllAchievements || perms.isSystemAdmin;
      return {
        id: a.id,
        title: a.title,
        category: a.category,
        level: a.level,
        year: a.year,
        description: a.description ?? "",
        linked_cadre_ids: canSeeProfileIds
          ? (meta?.ids ?? [])
          : meta?.hasSelf
            ? [perms.userId]
            : [],
        cadre_names: meta?.names ?? [],
        cadre_nims: canSeeProfileIds ? (meta?.nims ?? []) : [],
        achievement_cadres: canSeeProfileIds ? (meta?.cadres ?? []) : undefined,
        documentation_url: resolvePublicAssetUrl(a.documentation_key) ?? "",
        status: a.status,
        published_at: a.published_at ?? undefined,
      };
    });

  // Medpart packages & submissions
  const canReadAllMedpartPackages =
    perms.canReviewMedpart || perms.isTopManagement;
  const medpartPackages: BootstrapMedpartPackage[] = (
    assertDbOk("medpart_packages", medpartPackagesRes) as Array<{
      id: string;
      name: string;
      type: MedpartPackageConfig["type"];
      price: number;
      description?: string | null;
      benefits: unknown;
      requirements: string | null;
      requirement_items?: unknown;
      qris_image_key: string | null;
      qris_note: string | null;
      is_active: boolean;
    }>
  )
    .filter((pkg) => canReadAllMedpartPackages || pkg.is_active)
    .map((pkg) => {
      const requirementItems = parseRequirementItems(pkg.requirement_items, pkg.requirements);
      return {
        id: pkg.id,
        name: pkg.name,
        type: pkg.type,
        price: Number(pkg.price ?? 0),
        description: pkg.description ?? "",
        benefits: asStringArray(pkg.benefits),
        requirements: pkg.requirements || requirementItems.join("\n"),
        requirement_items: requirementItems,
        qris_note: pkg.qris_note ?? undefined,
        qris_image_key: pkg.qris_image_key ?? null,
        qris_image_url: resolvePublicAssetUrl(pkg.qris_image_key),
        active: Boolean(pkg.is_active),
      };
    });

  const medpartSubmissions: MedpartSubmission[] = !canReadMedpartSubmissions
    ? []
    : (
        assertDbOk("medpart_submissions", medpartSubmissionsRes) as Array<{
          id: string;
          package_id?: string | null;
          tracking_code: string;
          applicant_name: string;
          organization: string;
          contact_email: string;
          contact_phone: string;
          event_instagram?: string | null;
          event_name: string;
          package_type: MedpartSubmission["package_type"];
          package_name_snapshot: string;
          amount: number;
          requested_publish_date: string;
          proposal_link?: string | null;
          poster_link?: string | null;
          poster_object_key: string | null;
          event_description?: string | null;
          requirement_proofs?: unknown;
          payment_proof_key: string | null;
          payment_status?: string | null;
          payment_reject_reason?: string | null;
          requirement_status?: string | null;
          requirement_reject_reason?: string | null;
          document_status?: string | null;
          document_revision_reason?: string | null;
          status: MedpartSubmission["status"];
          reviewer_notes: string | null;
          resubmitted_at?: string | null;
          published_at: string | null;
          created_at: string;
        }>
      ).map((mp) => {
        const posterVal = mp.poster_link?.trim() || mp.poster_object_key || "";
        return {
          id: mp.id,
          package_id: mp.package_id ?? null,
          tracking_code: mp.tracking_code,
          applicant_name: mp.applicant_name,
          organization: mp.organization,
          contact_email: mp.contact_email,
          contact_phone: mp.contact_phone,
          event_instagram: mp.event_instagram ?? "",
          event_name: mp.event_name,
          package_type: mp.package_type,
          package_name: mp.package_name_snapshot,
          amount: Number(mp.amount ?? 0),
          requested_publish_date: mp.requested_publish_date,
          proposal_link: mp.proposal_link ?? "",
          poster_url: posterVal,
          event_description: mp.event_description ?? "",
          requirement_proofs: parseRequirementProofs(mp.requirement_proofs),
          payment_proof_url: mp.payment_proof_key ?? undefined,
          payment_status:
            mp.package_type === "Berbayar"
              ? resolveGate1Status(mp)
              : "not_required",
          payment_reject_reason: mp.payment_reject_reason ?? undefined,
          requirement_status:
            mp.package_type === "Gratis"
              ? resolveGate1Status(mp)
              : "not_required",
          requirement_reject_reason: mp.requirement_reject_reason ?? undefined,
          document_status: resolveDocumentGateStatus(mp),
          document_revision_reason: mp.document_revision_reason ?? undefined,
          status: mp.status,
          reviewer_notes: mp.reviewer_notes ?? undefined,
          resubmitted_at: mp.resubmitted_at ?? undefined,
          published_at: mp.published_at ?? undefined,
          created_at: mp.created_at,
        };
      });

  // Feedback (Service Owner, Top Management, Sekum, or System Admin monitoring/handling)
  const feedbackSubmissions: FeedbackItem[] = !canReadFeedback
    ? []
    : (
        assertDbOk("feedback_submissions", feedbackRes) as Array<{
          id: string;
          receipt_code: string;
          category: FeedbackItem["category"];
          title: string;
          message: string;
          sender_name_optional: string | null;
          sender_contact_optional: string | null;
          status: FeedbackItem["status"];
          routed_unit_label: string | null;
          followup_notes: string | null;
          created_at: string;
        }>
      ).map((fb) => ({
        id: fb.id,
        receipt_code: fb.receipt_code,
        category: fb.category,
        title: fb.title,
        message: fb.message,
        sender_name_optional: fb.sender_name_optional ?? undefined,
        sender_contact_optional: fb.sender_contact_optional ?? undefined,
        status: fb.status,
        routed_to_unit: fb.routed_unit_label ?? undefined,
        followup_notes: fb.followup_notes ?? undefined,
        created_at: fb.created_at,
      }));

  // CMS & Media
  const cmsSettings = mapCmsSettings(
    assertDbOk("cms_site_settings", cmsRes) as Array<{
      key: string;
      payload: unknown;
    }>,
  );

  const mediaAssets: BootstrapMediaAsset[] =
    !isCabinetMember &&
    !perms.canManageArticles &&
    !perms.canReviewMedpart &&
    !perms.isSystemAdmin
      ? []
      : (
          assertDbOk("media_assets", mediaAssetsRes) as Array<{
            id: string;
            title: string;
            object_key: string;
            tag: string;
            mime_type: string;
            size_bytes: number;
            uploaded_by: string | null;
            created_at: string;
          }>
        ).map((m) => ({
          id: m.id,
          title: m.title,
          object_key: m.object_key,
          url: resolvePublicAssetUrl(m.object_key) ?? "",
          tag: m.tag,
          mime_type: m.mime_type,
          size_bytes: Number(m.size_bytes ?? 0),
          uploaded_by: m.uploaded_by ?? null,
          created_at: m.created_at,
        }));

  // Notifications (always own + global)
  const notifications: AppNotification[] = (
    assertDbOk("notifications", notificationsRes) as Array<{
      id: string;
      user_id: string | null;
      category: AppNotification["category"];
      title: string;
      message: string;
      source_route: string;
      is_read: boolean;
      created_at: string;
    }>
  )
    .filter((n) => n.user_id === null || n.user_id === perms.userId)
    .map((n) => ({
      id: n.id,
      user_id: n.user_id ?? undefined,
      category: n.category,
      title: n.title,
      message: n.message,
      source_route: n.source_route,
      read: Boolean(n.is_read),
      created_at: n.created_at,
    }));

  // Activity logs
  const activityLogs: ActivityHistory[] = (
    assertDbOk("activity_logs", activityLogsRes) as Array<{
      id: string;
      actor_user_id: string | null;
      actor_name: string;
      action: string;
      target: string;
      module: string;
      project_id: string | null;
      created_at: string;
    }>
  )
    .filter((al) => {
      if (perms.isSystemAdmin || al.actor_user_id === perms.userId) return true;
      return al.project_id !== null && visibleRawProjects.some((project) => project.id === al.project_id);
    })
    .map((al) => ({
      id: al.id,
      actor_user_id: al.actor_user_id,
      project_id: al.project_id,
      actor_name: al.actor_name,
      action: al.action,
      target: al.target,
      module: al.module,
      timestamp: al.created_at,
    }));

  // Audit logs (STRICT SoD: ONLY perms.canViewAuditLogs === true)
  const auditLogs: AuditEvent[] = !canReadAuditLogs
    ? []
    : (
        assertDbOk("audit_logs", auditLogsRes) as Array<{
          id: string;
          actor_id: string | null;
          actor_name: string;
          action: string;
          resource_type: string;
          resource_id: string;
          before_state: unknown;
          after_state: unknown;
          created_at: string;
        }>
      ).map((au) => ({
        id: au.id,
        actor_id: au.actor_id ?? "",
        actor_name: au.actor_name,
        action: au.action,
        resource_type: au.resource_type,
        resource_id: au.resource_id,
        before_state:
          au.before_state === null || au.before_state === undefined
            ? undefined
            : typeof au.before_state === "string"
              ? au.before_state
              : JSON.stringify(au.before_state),
        after_state:
          au.after_state === null || au.after_state === undefined
            ? undefined
            : typeof au.after_state === "string"
              ? au.after_state
              : JSON.stringify(au.after_state),
        timestamp: au.created_at,
      }));

  // Cadre registry (STRICT SoD: ONLY perms.canVerifyCadres || perms.isSystemAdmin)
  const cadreRegistry: CadreRegistryEntry[] = !canReadCadreRegistry
    ? []
    : (
        assertDbOk("cadre_registry", cadreRegistryRes) as Array<{
          id: string;
          nim: string;
          name: string;
          study_program: string | null;
          batch_year: string | null;
          cohort_label: string | null;
          preset_member_id: string | null;
          imported_by: string | null;
          imported_at: string;
        }>
      ).map((cr) => ({
        id: cr.id,
        nim: cr.nim,
        name: cr.name ?? "",
        study_program: cr.study_program ?? undefined,
        batch_year: cr.batch_year ?? undefined,
        cohort_label: cr.cohort_label ?? undefined,
        member_id: cr.preset_member_id ?? undefined,
        imported_by: cr.imported_by ?? "",
        imported_at: cr.imported_at,
      }));

  const payload = emptyBasePayload(true, activeCabinetId);
  payload.currentUser = currentUser;
  payload.permissions = perms;
  payload.faculties = faculties;
  payload.cabinets = cabinets;
  payload.leadershipProfiles = mapLeadershipProfiles(
    rawLeadershipRows,
    true,
    authLeadershipOverlay,
  );
  payload.fields = fields;
  payload.compartments = compartments;
  const masterPositionRows = assertDbOk(
    "master_positions",
    masterPositionsRes,
  ) as MasterPositionItem[];
  payload.masterPositions = perms.isSystemAdmin
    ? masterPositionRows
    : masterPositionRows.filter((position) => position.cabinet_id === activeCabinetId);
  payload.cabinetAssignments = cabinetAssignments;
  payload.cabinetServiceAssignments = Array.from(serviceByCabinet.values());
  payload.projects = projects;
  payload.projectManagers = projectManagers;
  payload.projectRoster = projectRoster;
  payload.projectProgressNotes = rawProgressNotes;
  payload.projectTasks = projectTasks;
  payload.plenoNotes = plenoNotes;
  payload.calendarEvents = calendarEvents;
  payload.events = events;
  payload.ticketTypes = ticketTypes;
  payload.reservations = reservations;
  payload.issuedTickets = issuedTickets;
  payload.correspondenceTemplates = correspondenceTemplates;
  payload.correspondenceActivities = correspondenceActivities;
  payload.correspondenceRequests = correspondenceRequests;
  payload.fundRequests = fundRequests;
  payload.transactions = transactions;
  payload.documents = documents;
  payload.lpjReports = lpjReports;
  payload.businesses = businesses;
  payload.companies = companies;
  payload.articles = articles;
  payload.achievements = achievements;
  payload.medpartPackages = medpartPackages;
  payload.medpartSubmissions = medpartSubmissions;
  payload.feedbackSubmissions = feedbackSubmissions;
  payload.cmsSettings = cmsSettings;
  payload.mediaAssets = mediaAssets;
  payload.notifications = notifications;
  payload.activityLogs = activityLogs;
  payload.auditLogs = auditLogs;
  payload.cadreRegistry = cadreRegistry;
  const canReadPrivateProfiles = perms.canManageUsers || perms.canManageCadres;
  const currentCabinetUserIds = new Set(
    scopedAssignments
      .filter((assignment) => assignment.status === "active" && isInActiveCabinet(assignment.cabinet_id))
      .map((assignment) => assignment.user_id),
  );
  payload.users = mappedUsers
    .filter((user) =>
      canReadPrivateProfiles || user.id === perms.userId || currentCabinetUserIds.has(user.id),
    )
    .map((user) =>
      canReadPrivateProfiles || user.id === perms.userId
        ? user
        : {
            ...user,
            email: "",
            nim: null,
            phone: "",
            member_id: undefined,
            account_status: "active" as const,
            is_system_admin: false,
            notif_in_app: false,
            notif_email: false,
            notif_event: false,
            two_factor_enabled: false,
          },
    );

  const primaryOfficerRole = pickPrimaryOfficerAssignment(
    perms.activeAssignments,
    activeCabinetId,
  );
  if (activeCabinetId && primaryOfficerRole) {
    try {
      const [cfgRes, termsRes, ownPayRes] = await Promise.all([
        admin
          .from("cabinet_dues_configs")
          .select("id, cabinet_id, annual_amounts, qris_image_key, payment_note, updated_by, updated_at")
          .eq("cabinet_id", activeCabinetId)
          .maybeSingle(),
        admin
          .from("cabinet_dues_terms")
          .select("id, cabinet_id, term_number, title, due_at, role_amounts, created_at, updated_at")
          .eq("cabinet_id", activeCabinetId)
          .order("term_number", { ascending: true }),
        admin
          .from("cabinet_dues_payments")
          .select(
            "id, cabinet_id, term_id, user_id, role_at_payment, expected_amount, paid_amount, proof_object_key, proof_file_name, status, rejection_reason, submitted_at, is_late, reviewed_by, reviewed_at, finance_transaction_id, created_at, updated_at",
          )
          .eq("cabinet_id", activeCabinetId)
          .eq("user_id", perms.userId),
      ]);

      if (!cfgRes.error && !termsRes.error && !ownPayRes.error) {
        const cfg = serializeDuesConfig(
          activeCabinetId,
          (cfgRes.data as Record<string, unknown> | null) ?? null,
        );
        const terms = ((termsRes.data ?? []) as Record<string, unknown>[]).map(
          serializeDuesTerm,
        );
        const ownPayments = (
          (ownPayRes.data ?? []) as Record<string, unknown>[]
        ).map(serializeDuesPayment);

        payload.duesSummary = computePersonalDuesSummary({
          cabinetId: activeCabinetId,
          role: primaryOfficerRole.baseRole,
          positionTitle: primaryOfficerRole.positionTitle,
          config: cfg,
          terms,
          ownPayments,
        });
      }
    } catch {
      // Non-fatal if dues tables unavailable in isolated mocks
    }
  }

  return payload;
}

/**
 * Load a single user profile along with active cabinet roles and academic labels.
 */
export async function fetchMappedUserProfile(
  userId: string,
): Promise<BootstrapUser | null> {
  const admin = createSupabaseAdminClient();

  const [profileRes, activeCabRes, facultiesRes, studyProgramsRes, assignmentsRes, linkedLeadRes] =
    await Promise.all([
      admin
        .from("profiles")
        .select(PROFILE_SELECT_COLUMNS)
        .eq("id", userId)
        .maybeSingle(),
      admin
        .from("cabinets")
        .select("id")
        .eq("status", "active")
        .maybeSingle(),
      admin.from("faculties").select("id, name"),
      admin.from("study_programs").select("id, name"),
      admin
        .from("cabinet_assignments")
        .select("cabinet_id, base_role, status")
        .eq("user_id", userId)
        .eq("status", "active"),
      admin
        .from("cabinet_leadership_profiles")
        .select("cabinet_id, leader_role, photo_key")
        .eq("profile_id", userId),
    ]);

  if (profileRes.error) {
    throw new Error(`Failed to load user profile: ${profileRes.error.message}`);
  }
  const rawProfile = profileRes.data as RawProfileRow | null;
  if (!rawProfile) {
    return null;
  }

  const activeCabinet = activeCabRes.data as { id: string } | null;
  const activeAssignments = (assignmentsRes.data ?? []) as Array<{
    cabinet_id: string;
    base_role: BaseRole;
    status: string;
  }>;
  const activeRoles = activeAssignments
    .filter(
      (a) =>
        a.status === "active" &&
        (!activeCabinet?.id || a.cabinet_id === activeCabinet.id),
    )
    .map((a) => a.base_role);

  const facultyNameMap = new Map<string, string>();
  for (const f of (facultiesRes.data ?? []) as Array<{
    id: string;
    name: string;
  }>) {
    facultyNameMap.set(f.id, f.name);
  }
  const studyProgramNameMap = new Map<string, string>();
  for (const sp of (studyProgramsRes.data ?? []) as Array<{
    id: string;
    name: string;
  }>) {
    studyProgramNameMap.set(sp.id, sp.name);
  }

  let effectiveProfile = rawProfile;
  if (!effectiveProfile.avatar_key) {
    const linkedPhoto = (
      (linkedLeadRes.data ?? []) as Array<{ photo_key?: string | null }>
    ).find((l) => Boolean(l.photo_key))?.photo_key;
    if (linkedPhoto) {
      effectiveProfile = { ...effectiveProfile, avatar_key: linkedPhoto };
    }
  }

  return mapProfileRowToUser(effectiveProfile, {
    activeRoles,
    facultyNameMap,
    studyProgramNameMap,
  });
}
