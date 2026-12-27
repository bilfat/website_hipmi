// ============================================================================
// HIPMI CENTRAL — DOMAIN TYPES & STATUS DEFINITIONS
// Based on PRD_frontend.md Section 11 & 11.8
// ============================================================================

export type AccountStatus = "active" | "verification_pending" | "inactive" | "suspended";

export type BaseRole = 
  | "mahasiswa" 
  | "kader" 
  | "staff" 
  | "kakom" 
  | "kabid" 
  | "ketum" 
  | "waketum" 
  | "sekjen" 
  | "sekum" 
  | "bendum" 
  | "system_admin";

export type DuesRoleKey =
  | "ketum"
  | "waketum"
  | "sekjen"
  | "sekum"
  | "bendum"
  | "kabid"
  | "kakom"
  | "staff";

export type DuesPaymentStatus = "pending_review" | "approved" | "rejected";
export type DuesPaymentEffectiveStatus =
  | "unpaid"
  | "overdue"
  | "pending_review"
  | "approved"
  | "rejected";

export interface CabinetDuesConfig {
  id: string;
  cabinet_id: string;
  annual_amounts: Record<DuesRoleKey, number>;
  qris_image_key: string | null;
  qris_image_url: string | null;
  payment_note: string;
  updated_by: string | null;
  updated_at: string;
}

export interface CabinetDuesTerm {
  id: string;
  cabinet_id: string;
  term_number: number;
  title: string;
  due_at: string;
  role_amounts: Record<DuesRoleKey, number>;
  created_at: string;
  updated_at: string;
}

export interface CabinetDuesPayment {
  id: string;
  cabinet_id: string;
  term_id: string;
  user_id: string;
  role_at_payment: DuesRoleKey;
  expected_amount: number;
  paid_amount: number;
  proof_object_key: string | null;
  proof_file_name: string | null;
  status: DuesPaymentStatus;
  rejection_reason: string | null;
  submitted_at: string | null;
  is_late: boolean;
  reviewed_by: string | null;
  reviewed_at: string | null;
  finance_transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CabinetDuesOfficerRow {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  base_role: DuesRoleKey;
  position_title: string;
  expected_amount: number;
  payment: CabinetDuesPayment | null;
  effective_status: DuesPaymentEffectiveStatus;
  is_late: boolean;
}

export interface PersonalDuesSummary {
  cabinet_id: string | null;
  role: DuesRoleKey | null;
  position_title: string | null;
  annual_target: number;
  paid_total: number;
  approved_terms_count: number;
  total_terms_count: number;
  pending_review_count: number;
  rejected_count: number;
  next_due_at: string | null;
  next_due_title: string | null;
}

export type CadreStatus = "not_verified" | "candidate" | "pending_verification" | "verified" | "rejected";

export type WorkspaceType = "field" | "compartment" | "project";

export type ProjectOperationalStatus = "draft" | "planned" | "ongoing" | "post_event" | "cancelled" | "archived";
export type ProjectPublicationStatus = "unpublished" | "draft" | "review" | "published";

export type TaskStatus = "To Do" | "In Progress" | "Blocked" | "Done";

export type CorrespondenceType = "Surat Umum" | "Untuk Ditmawa";
export type CorrespondenceDocType = "justifikasi" | "proposal" | "lpj" | "tak";
export type CorrespondenceActivityScope = "project" | "compartment" | "field";
export type CorrespondenceStatus = 
  | "draft" 
  | "submitted" 
  | "in_review"
  | "revision_needed"
  | "approved"
  | "issued"
  | "completed"
  | "rejected"
  | "reopened"
  | "archived";

export type DitmawaDispatchStatus = 
  | "not_applicable"
  | "pending_submission"
  | "not_required" 
  | "not_dispatched" 
  | "pending" 
  | "submitted_to_ditmawa" 
  | "under_review_ditmawa" 
  | "sent" 
  | "follow_up" 
  | "approved_by_ditmawa" 
  | "revision_requested" 
  | "completed";

export type FundRequestStatus = 
  | "draft" 
  | "submitted" 
  | "in_review"
  | "revision_needed"
  | "approved"
  | "partially_disbursed"
  | "fully_disbursed"
  | "settled"
  | "rejected";

export type DisbursementStatus = 
  | "pending" 
  | "transferred" 
  | "received" 
  | "confirmed" 
  | "disputed";

export type EventVisibility = "public" | "internal";
export type TicketVisibility = "public" | "private";
export type EventStatus = "draft" | "published" | "cancelled" | "completed" | "ongoing" | "archived" | string;
export type TicketCategory = "gratis" | "berbayar";

export type TicketTypeStatus = 
  | "scheduled" 
  | "open"
  | "closed"
  | "sold_out"
  | "draft";

export type RegistrationStatus = 
  | "registered" 
  | "reserved" 
  | "expired" 
  | "pending_verification" 
  | "approved" 
  | "confirmed"
  | "cancelled"
  | "rejected" 
  | "issued" 
  | "checked_in" 
  | "absent";

export type PaymentStatus = 
  | "not_required" 
  | "unpaid"
  | "pending_verification"
  | "paid"
  | "rejected"
  | "failed"
  | "expired";

export type LPJStatus =
  | "draft"
  | "submitted"
  | "in_review"
  | "revision_needed"
  | "approved"
  | "rejected"
  | "archived";

export type BusinessReviewStatus =
  | "draft"
  | "in_review"
  | "revision_needed"
  | "approved"
  | "rejected";

export type BusinessPublicationStatus =
  | "unpublished"
  | "draft"
  | "published"
  | "archived";

export type MedpartStatus =
  | "submitted"
  | "payment_pending"
  | "payment_verified"
  | "pending_review"
  | "revision_needed"
  | "approved"
  | "rejected"
  | "published";

export type FeedbackStatus =
  | "submitted"
  | "under_review"
  | "routed_to_unit"
  | "in_progress"
  | "closed";

// ----------------------------------------------------------------------------
// Entity Models
// ----------------------------------------------------------------------------

export interface User {
  id: string; // e.g. "usr-01"
  demo_id: string; // e.g. "DEMO-01"
  name: string;
  full_name?: string;
  email: string;
  nim: string | null;
  phone: string;
  faculty_id: string;
  study_program_id: string;
  study_program?: string;
  batch_year?: string;
  cadre_level?: string;
  member_id?: string;
  avatar_url?: string;
  account_status: AccountStatus;
  cadre_status: CadreStatus;
  base_role: BaseRole;
  is_system_admin?: boolean;
  additional_permissions: string[];
  created_at: string;
}

export interface Faculty {
  id: string;
  code: string;
  name: string;
  study_programs?: { id: string; name: string }[];
}

export interface StudyProgram {
  id: string;
  faculty_id: string;
  code: string;
  name: string;
}

export interface Cabinet {
  id: string; // e.g. "cab-arthakarsa-2627"
  name: string;
  period?: string;
  logo: string;
  philosophy: string;
  vision: string;
  mission: string[];
  period_start: string;
  period_end: string;
  status: "active" | "archived";
}

export interface Field {
  id: string; // e.g. "field-demo-01"
  cabinet_id: string;
  name: string;
  code: string;
  leader_name: string;
  lead_name?: string;
  leader_user_id: string;
  description: string;
  icon_path: string;
}

export interface Compartment {
  id: string; // e.g. "coMP-01"
  field_id: string;
  cabinet_id: string;
  name: string;
  code: string;
  leader_name: string;
  leader_user_id: string;
  description: string;
}

export interface ManagerAssignment {
  user_id: string;
  assigned_by: string; // Kakom user_id
  assigned_at: string;
  status: "active" | "ended" | "revoked";
}

export interface RosterMember {
  id: string;
  project_id: string;
  user_id?: string | null;
  name: string;
  nim: string | null;
  role_title: string; // e.g. "Ketua Pelaksana", "Staff Acara"
  access_level: "Manager" | "Member";
  status: "active" | "ended";
  is_cadre: boolean;
  joined_at: string;
  ended_at?: string | null;
}

export interface ProjectTask {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string; // e.g. "proj-business-expo"
  compartment_id: string;
  field_id: string;
  cabinet_id: string;
  name: string;
  purpose: string;
  description: string;
  lead_name?: string;
  start_date: string;
  main_event_date: string;
  target_date: string;
  hide_main_event_date_public: boolean;
  location: string;
  logo_url?: string;
  operational_status: ProjectOperationalStatus;
  publication_status: ProjectPublicationStatus;
  managers?: ManagerAssignment[];
  progress_notes?: {
    id: string;
    stage: string;
    achievements: string;
    obstacles: string;
    plans: string;
    created_at: string;
  }[];
}

export interface CalendarEvent {
  id: string; // e.g. "cal-01"
  cabinet_id: string;
  title: string;
  category: "Rapat" | "Pleno" | "Radiv" | "Event Formal" | "Main Event Proker" | "Lainnya";
  start_time: string; // ISO
  end_time: string;   // ISO
  location: string;
  description: string;
  visibility: EventVisibility;
  field_id?: string | null;
  compartment_id?: string | null;
  project_id?: string | null;
  related_project_id?: string;
  linked_event_id?: string;
  linked_project_id?: string;
  owner_user_id?: string;
  owner_name?: string;
  workspace_context?: {
    type: string;
    id: string;
    name: string;
  } | string;
  created_at?: string;
}

export type TicketSalesPhase = "coming_soon" | "open" | "closed";

export interface EventTicketType {
  id: string;
  event_id: string;
  name: string;
  description: string;
  price: number;
  quota_total: number;
  quota_reserved: number;
  quota_sold: number;
  sales_start?: string;
  sales_end?: string;
  sales_phase?: TicketSalesPhase;
  status: TicketTypeStatus;
}

export interface AppEvent {
  id: string; // e.g. "evt-business-expo"
  project_id?: string;
  field_id?: string;
  compartment_id?: string;
  title: string;
  description: string;
  organizer_unit: string;
  lead_organizer_user_id: string;
  poster_url: string;
  category: TicketCategory; // gratis | berbayar
  schedule_start: string;
  schedule_end: string;
  location: string;
  public_terms: string;
  benefits?: string[];
  whatsapp_group_url?: string | null;
  visibility: "public" | "internal";
  ticket_visibility?: "public" | "private";
  invite_token?: string | null;
  status: EventStatus;
  qris_image_key?: string | null;
  qris_image_url?: string | null;
  qris_demo_image?: string;
}

export interface TicketReservation {
  id: string;
  order_code?: string;
  event_id: string;
  ticket_type_id: string;
  user_id?: string | null;
  participant_name: string;
  participant_nim: string;
  participant_email: string;
  participant_phone: string;
  participant_faculty: string;
  participant_study_program: string;
  amount: number;
  sale_channel?: "online" | "walk_in";
  payment_method?: "free" | "qris" | "cash";
  reservation_expires_at: string; // ISO (300s from creation)
  proof_file_name?: string;
  proof_submitted_at?: string;
  rejection_reason?: string;
  payment_status: PaymentStatus;
  registration_status: RegistrationStatus;
  created_at: string;
}

export interface IssuedTicket {
  id: string;
  reservation_id: string;
  event_id: string;
  ticket_type_id: string;
  ticket_token: string; // e.g. "EVT-0001"
  participant_name: string;
  participant_nim: string;
  participant_email: string;
  issued_at: string;
  is_checked_in: boolean;
  checked_in_at?: string | null;
  check_in_operator_id?: string | null;
}

export interface CorrespondenceTemplate {
  id: string;
  cabinet_id: string;
  name: string;
  template_url: string;
  description: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CorrespondenceActivity {
  id: string;
  cabinet_id: string;
  scope_type: CorrespondenceActivityScope;
  project_id?: string | null;
  compartment_id?: string | null;
  field_id?: string | null;
  unit_name: string;
  created_by: string;
  creator_name?: string;
  activity_name: string;
  activity_date: string; // YYYY-MM-DD
  created_at: string;
  updated_at: string;
}

export interface CorrespondenceRequest {
  id: string; // e.g. "corr-demo-001"
  cabinet_id: string;
  activity_id?: string;
  document_type?: CorrespondenceDocType;
  compartment_id?: string;
  field_id?: string;
  submitter_user_id: string;
  submitter_name: string;
  unit_name: string;
  title: string;
  purpose: string;
  routing: CorrespondenceType;
  description: string;
  document_url: string;
  document_key?: string;
  document_external_url?: string;
  destination_scope?: "internal" | "external";
  destination_target?: string;
  event_name?: string;
  status: CorrespondenceStatus;
  checklist: { id?: string; item: string; checked: boolean }[];
  reviewer_notes?: string;
  generated_letter_number?: string;
  issued_at?: string;
  ditmawa_status?: DitmawaDispatchStatus;
  ditmawa_notes?: string;
  reopen_reason?: string;
  created_at: string;
  updated_at: string;

  // Compatibility helper fields for action-center & legacy views
  subject?: string;
  requester_name?: string;
  destination?: string;
  reference_number_preview?: string;
  project_id?: string;
}

export interface FundRequest {
  id: string; // e.g. "fund-demo-001"
  cabinet_id: string;
  submitter_user_id: string;
  submitter_name: string;
  unit_name: string;
  project_id?: string;
  purpose: string;
  requested_amount: number;
  approved_amount?: number;
  items: { description: string; amount: number }[];
  proposal_url: string;
  status: FundRequestStatus;
  reviewer_notes?: string;
  tranches: {
    id?: string;
    tranche_number: number;
    amount: number;
    disbursement_status: DisbursementStatus;
    proof_object_key?: string;
    proof_file_name?: string;
    transferred_at?: string;
    confirmed_at?: string;
  }[];
  created_at: string;
  updated_at: string;

  // Compatibility helper fields for action-center & legacy views
  title?: string;
  amount_requested?: number;
  requester_name?: string;
  disbursement_bank?: string;
  disbursement_account_number?: string;
  disbursement_status?: string;
}

export type FinanceWalletScope = "cabinet" | "unit";
export type FinanceTransferKind =
  | "standard"
  | "bendum_to_unit"
  | "unit_claim_from_bendum"
  | "unit_to_bendum";

export interface FinanceTransaction {
  id: string;
  cabinet_id: string;
  unit_id?: string;
  field_id?: string;
  compartment_id?: string;
  project_id?: string;
  event_id?: string;
  tranche_id?: string;
  date: string;
  type: "income" | "expense" | "transfer";
  wallet_scope?: FinanceWalletScope;
  transfer_kind?: FinanceTransferKind;
  activity_name?: string;
  category: string;
  amount: number;
  description: string;
  source_account: string;
  destination_account?: string;
  status: "draft" | "pending_confirmation" | "posted" | "rejected";
  reference_id?: string;
  linked_transaction_id?: string;
  proof_object_key?: string;
  proof_file_name?: string;
  proof_external_url?: string;
  proof_preview_url?: string;
  rejection_reason?: string;
}

export interface DocumentItem {
  id: string; // e.g. "doc-demo-001"
  cabinet_id: string;
  uploader_user_id: string;
  title: string;
  category: "Proposal" | "Surat" | "LPJ" | "Dokumentasi" | "Lainnya";
  file_or_url: string;
  version: number;
  status: "draft" | "active" | "archived";
  related_project_id?: string;
  created_at: string;
  updated_at: string;
}

export interface LPJItem {
  id: string; // e.g. "lpj-demo-001"
  project_id: string;
  cabinet_id: string;
  submitter_user_id: string;
  title: string;
  // 7 sections per DOC-05
  section_1_identity: string;
  section_2_summary: string;
  section_3_execution: string;
  section_4_attendance: string;
  section_5_finance: string;
  section_6_documentation: string;
  section_7_evaluation: string;
  status: LPJStatus;
  reviewer_user_id?: string;
  reviewer_notes?: string;
  created_at: string;
  updated_at: string;
}

export interface CadreBusiness {
  id: string; // e.g. "business-demo-001"
  owner_user_id: string;
  owner_name: string;
  name: string;
  category: string;
  description: string;
  image_url: string;
  products_services: string[];
  contact_public: string;
  social_links: { platform: string; url: string }[];
  review_status: BusinessReviewStatus;
  publication_status: BusinessPublicationStatus;
  reviewer_notes?: string;
  created_at: string;
}

export interface CompanyPartner {
  id: string; // e.g. "company-demo-001"
  name: string;
  category: string;
  industry: string;
  social_media_url?: string;
  email?: string;
  whatsapp_number?: string;
  address?: string;
  official_contact: string;
  pic_private_name: string;
  pic_private_contact: string;
  relation_status: "Aktif" | "Penjajakan" | "Selesai";
  history_notes: { date: string; notes: string; project_name?: string }[];
}

export interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  cover_url: string;
  source_url?: string;
  category: string;
  author_name: string;
  status: "draft" | "review" | "published" | "archived";
  published_at?: string;
  created_at: string;
}

export interface AchievementCadreRef {
  id?: string;
  profile_id?: string | null;
  cadre_name_snapshot: string;
  cadre_nim_snapshot?: string | null;
}

export interface AchievementItem {
  id: string;
  title: string;
  category: string;
  level: "Nasional" | "Internasional" | "Regional" | "Universitas";
  year: string;
  description: string;
  linked_cadre_ids: string[]; // Support multi-cadre
  cadre_names: string[];
  cadre_nims?: string[];
  achievement_cadres?: AchievementCadreRef[];
  documentation_url: string;
  status: "draft" | "review" | "published";
  published_at?: string;
}

export type MedpartGateStatus = "not_required" | "pending" | "approved" | "rejected";
export type MedpartDocumentStatus = "pending" | "approved" | "revision_needed" | "rejected";

export interface MedpartRequirementProof {
  requirement_label: string;
  proof_url: string;
}

export interface MedpartSubmission {
  id: string; // e.g. "medpart-demo-001"
  package_id?: string | null;
  tracking_code: string; // e.g. "MP-0001"
  applicant_name: string;
  organization: string;
  contact_email: string;
  contact_phone: string;
  event_instagram?: string;
  event_name: string;
  package_type: "Gratis" | "Berbayar";
  package_name: string;
  amount: number;
  requested_publish_date: string;
  proposal_link?: string;
  poster_url: string;
  event_description?: string;
  requirement_proofs?: MedpartRequirementProof[];
  payment_proof_url?: string;
  payment_status?: MedpartGateStatus;
  payment_reject_reason?: string;
  requirement_status?: MedpartGateStatus;
  requirement_reject_reason?: string;
  document_status?: MedpartDocumentStatus;
  document_revision_reason?: string;
  status: MedpartStatus;
  reviewer_notes?: string;
  resubmitted_at?: string;
  published_at?: string;
  created_at: string;
}

export interface FeedbackItem {
  id: string; // e.g. "feedback-demo-001"
  category: "Aspirasi" | "Kritik" | "Saran" | "Pertanyaan";
  title: string;
  message: string;
  sender_name_optional?: string;
  sender_contact_optional?: string;
  receipt_code: string;
  status: FeedbackStatus;
  routed_to_unit?: string;
  followup_notes?: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id?: string; // If undefined, global/shared
  category: "correspondence" | "finance" | "event" | "task" | "lpj" | "cadre" | "cms" | "system";
  title: string;
  message: string;
  source_route: string;
  read: boolean;
  created_at: string;
}

export interface ActivityHistory {
  id: string;
  actor_user_id?: string | null;
  project_id?: string | null;
  actor_name: string;
  action: string;
  target: string;
  module: string;
  timestamp: string;
}

export interface AuditEvent {
  id: string;
  actor_id: string;
  actor_name: string;
  action: string;
  resource_type: string;
  resource_id: string;
  before_state?: string;
  after_state?: string;
  timestamp: string;
}

export interface PlenoNote {
  id: string;
  workspace_id: string;
  title: string;
  date: string;
  leader: string;
  summary: string;
  decisions: string[];
  follow_ups?: string[];
  deadline?: string;
  calendar_event_id?: string;
  created_at: string;
}

export interface MedpartPackageConfig {
  id: string;
  name: string;
  type: "Gratis" | "Berbayar";
  price: number;
  description?: string;
  benefits: string[];
  requirements: string;
  requirement_items?: string[];
  qris_note?: string;
  qris_image_url?: string | null;
  active: boolean;
}

export type SpecialServiceKey =
  | "cadres"
  | "achievements"
  | "medpart"
  | "articles"
  | "feedback"
  | "businesses"
  | "companies";

export interface CabinetServiceAssignment {
  cabinet_id: string;
  service_owners: Record<SpecialServiceKey, string>; // compartment_id
  lpj_reviewer_scope: "top_management" | "sekum" | "both";
  updated_at?: string;
}

export interface MasterPositionItem {
  id: string;
  cabinet_id: string;
  title: string;
  base_role: BaseRole;
  level: "BPH" | "Bidang" | "Kompartemen" | "Staff";
  description: string;
}

export interface CabinetAssignment {
  id: string;
  user_id: string;
  cabinet_id: string;
  master_position_id: string;
  base_role: BaseRole;
  position_title: string;
  field_id?: string | null;
  compartment_id?: string | null;
  assigned_by: string;
  sk_number?: string;
  status: "active" | "ended";
  started_at: string;
  ended_at?: string | null;
}

export interface CadreRegistryEntry {
  id: string;
  nim: string;
  name: string;
  study_program?: string;
  batch_year?: string;
  cohort_label?: string; // e.g. "DPO 2026"
  member_id?: string;
  imported_by: string;
  imported_at: string;
}

// Full Store Structure
export interface MockStoreData {
  schema_version: string;
  current_user_id: string;
  users: User[];
  faculties: Faculty[];
  cabinets: Cabinet[];
  fields: Field[];
  compartments: Compartment[];
  projects: Project[];
  tasks: ProjectTask[];
  roster: RosterMember[];
  pleno_notes?: PlenoNote[];
  cabinet_service_assignments?: CabinetServiceAssignment[];
  master_positions?: MasterPositionItem[];
  cabinet_assignments?: CabinetAssignment[];
  cadre_registry?: CadreRegistryEntry[];
  calendar_events?: CalendarEvent[];
  events: AppEvent[];
  ticket_types: EventTicketType[];
  reservations: TicketReservation[];
  tickets: IssuedTicket[];
  correspondence_templates?: CorrespondenceTemplate[];
  correspondence_activities?: CorrespondenceActivity[];
  correspondence: CorrespondenceRequest[];
  fund_requests: FundRequest[];
  finance_transactions: FinanceTransaction[];
  documents: DocumentItem[];
  lpjs: LPJItem[];
  businesses: CadreBusiness[];
  companies: CompanyPartner[];
  articles: ArticleItem[];
  achievements: AchievementItem[];
  medpart_submissions: MedpartSubmission[];
  medpart_packages?: MedpartPackageConfig[];
  feedback: FeedbackItem[];
  notifications: AppNotification[];
  activity_history: ActivityHistory[];
  audit_events: AuditEvent[];
}
