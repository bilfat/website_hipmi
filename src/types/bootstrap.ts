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
  TicketReservation,
  User,
} from "@/types/domain";

export type LpjReviewerScope = "top_management" | "sekum" | "both";

export type ServerOrgRoleProfile =
  | "top_management"
  | "sekum"
  | "bendum"
  | "kabid"
  | "kakom"
  | "staff"
  | "project_manager"
  | "none";

export interface ServerCabinetAssignment {
  id: string;
  user_id: string;
  cabinet_id: string;
  master_position_id: string | null;
  base_role: BaseRole;
  position_title: string;
  field_id: string | null;
  compartment_id: string | null;
  status: "active" | "ended";
}

export interface ServerPermissions {
  userId: string;
  email: string | null;
  accountStatus: AccountStatus;
  cadreStatus: CadreStatus;
  isSystemAdmin: boolean;
  activeCabinetId: string | null;
  activeAssignments: ServerCabinetAssignment[];
  managedFieldId: string | null;
  managedFieldIds: string[];
  managedCompartmentId: string | null;
  managedCompartmentIds: string[];
  managedProjectIds: string[];
  assignedSpecialServices: SpecialServiceKey[];
  lpjReviewerScope: LpjReviewerScope;
  orgRoleProfile: ServerOrgRoleProfile;
  isPureProjectManager: boolean;
  isTopManagement: boolean;
  isSekum: boolean;
  isBendum: boolean;
  isKabid: boolean;
  isKakom: boolean;
  isStaff: boolean;
  canAccessPersonal: boolean;
  canAccessKeanggotaan: boolean;
  canAccessOrganization: boolean;
  canAccessWorkspace: boolean;
  canAccessAdmin: boolean;
  canManageCabinets: boolean;
  canAssignLeadership: boolean;
  canManageMasterPositions: boolean;
  canViewAuditLogs: boolean;
  canManageUsers: boolean;
  canManageLetters: boolean;
  canCreateLetter: boolean;
  canReviewLetter: boolean;
  canManageFinance: boolean;
  canCreateFundRequest: boolean;
  canApproveFundRequest: boolean;
  canDisburseFund: boolean;
  canManageEvents: boolean;
  canVerifyTicketPayment: boolean;
  canScanAttendance: boolean;
  canReviewMedpart: boolean;
  canPublishMedpart: boolean;
  canCreateContent: boolean;
  canPublishContent: boolean;
  canManageArticles: boolean;
  canManageAchievements: boolean;
  canManageCadres: boolean;
  canVerifyCadres: boolean;
  canManageBusinesses: boolean;
  canManagePartnerships: boolean;
  canReadSponsors: boolean;
  canReadPrivatePartnerPic: boolean;
  canManageFeedback: boolean;
  canReadFeedback: boolean;
  canReviewLPJ: boolean;
}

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
