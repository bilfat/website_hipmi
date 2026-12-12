-- ============================================================================
-- HIPMI CENTRAL — Migration 0001: Canonical Enums, 48 Core Tables & Triggers
-- PostgreSQL 15+ / Supabase compatible
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. CANONICAL ENUMS (Spec Bagian 3.1)
-- ============================================================================

CREATE TYPE public.account_status_enum AS ENUM (
  'active',
  'verification_pending',
  'inactive',
  'suspended'
);

CREATE TYPE public.cadre_status_enum AS ENUM (
  'not_verified',
  'candidate',
  'pending_verification',
  'verified',
  'rejected'
);

CREATE TYPE public.base_role_enum AS ENUM (
  'mahasiswa',
  'kader',
  'staff',
  'kakom',
  'kabid',
  'ketum',
  'waketum',
  'sekjen',
  'sekum',
  'bendum',
  'system_admin'
);

CREATE TYPE public.position_level_enum AS ENUM (
  'BPH',
  'Bidang',
  'Kompartemen',
  'Staff'
);

CREATE TYPE public.cabinet_status_enum AS ENUM (
  'active',
  'archived'
);

CREATE TYPE public.assignment_status_enum AS ENUM (
  'active',
  'ended'
);

CREATE TYPE public.special_service_key_enum AS ENUM (
  'cadres',
  'achievements',
  'medpart',
  'articles',
  'feedback',
  'businesses',
  'companies'
);

CREATE TYPE public.lpj_reviewer_scope_enum AS ENUM (
  'top_management',
  'sekum',
  'both'
);

CREATE TYPE public.project_operational_status_enum AS ENUM (
  'draft',
  'planned',
  'ongoing',
  'post_event',
  'cancelled',
  'archived'
);

CREATE TYPE public.project_publication_status_enum AS ENUM (
  'unpublished',
  'draft',
  'review',
  'published'
);

CREATE TYPE public.manager_assignment_status_enum AS ENUM (
  'active',
  'ended',
  'revoked'
);

CREATE TYPE public.roster_access_level_enum AS ENUM (
  'Manager',
  'Member'
);

CREATE TYPE public.task_status_enum AS ENUM (
  'To Do',
  'In Progress',
  'Blocked',
  'Done'
);

CREATE TYPE public.calendar_category_enum AS ENUM (
  'Rapat',
  'Pleno',
  'Event Formal',
  'Main Event Proker',
  'Lainnya'
);

CREATE TYPE public.visibility_enum AS ENUM (
  'public',
  'internal'
);

CREATE TYPE public.event_category_enum AS ENUM (
  'gratis',
  'berbayar'
);

CREATE TYPE public.event_status_enum AS ENUM (
  'draft',
  'published',
  'ongoing',
  'completed',
  'cancelled',
  'archived'
);

CREATE TYPE public.ticket_type_status_enum AS ENUM (
  'draft',
  'scheduled',
  'open',
  'closed',
  'sold_out'
);

CREATE TYPE public.registration_status_enum AS ENUM (
  'registered',
  'reserved',
  'expired',
  'pending_verification',
  'approved',
  'confirmed',
  'cancelled',
  'rejected',
  'issued',
  'checked_in',
  'absent'
);

CREATE TYPE public.payment_status_enum AS ENUM (
  'not_required',
  'unpaid',
  'pending_verification',
  'paid',
  'rejected',
  'failed',
  'expired'
);

CREATE TYPE public.checkin_method_enum AS ENUM (
  'qr_scan',
  'manual'
);

CREATE TYPE public.correspondence_scope_enum AS ENUM (
  'internal',
  'external'
);

CREATE TYPE public.correspondence_routing_enum AS ENUM (
  'Surat Umum',
  'Untuk Ditmawa'
);

CREATE TYPE public.correspondence_status_enum AS ENUM (
  'draft',
  'submitted',
  'in_review',
  'revision_needed',
  'approved',
  'completed',
  'rejected',
  'reopened',
  'archived'
);

CREATE TYPE public.ditmawa_status_enum AS ENUM (
  'not_required',
  'not_dispatched',
  'submitted_to_ditmawa',
  'under_review_ditmawa',
  'approved_by_ditmawa',
  'revision_requested',
  'completed'
);

CREATE TYPE public.fund_request_status_enum AS ENUM (
  'draft',
  'submitted',
  'in_review',
  'revision_needed',
  'approved',
  'partially_disbursed',
  'fully_disbursed',
  'settled',
  'rejected'
);

CREATE TYPE public.disbursement_status_enum AS ENUM (
  'pending',
  'transferred',
  'confirmed',
  'disputed'
);

CREATE TYPE public.finance_tx_type_enum AS ENUM (
  'income',
  'expense',
  'transfer'
);

CREATE TYPE public.finance_tx_status_enum AS ENUM (
  'draft',
  'pending_confirmation',
  'posted',
  'rejected'
);

CREATE TYPE public.document_category_enum AS ENUM (
  'Proposal',
  'Surat',
  'LPJ',
  'Dokumentasi',
  'Lainnya'
);

CREATE TYPE public.document_status_enum AS ENUM (
  'draft',
  'active',
  'archived'
);

CREATE TYPE public.lpj_status_enum AS ENUM (
  'draft',
  'submitted',
  'in_review',
  'revision_needed',
  'approved',
  'rejected',
  'archived'
);

CREATE TYPE public.business_review_status_enum AS ENUM (
  'draft',
  'in_review',
  'revision_needed',
  'approved',
  'rejected'
);

CREATE TYPE public.business_publication_status_enum AS ENUM (
  'unpublished',
  'draft',
  'published',
  'archived'
);

CREATE TYPE public.company_category_enum AS ENUM (
  'Sponsor',
  'Mitra Strategis',
  'Media Partner',
  'Vendor'
);

CREATE TYPE public.company_relation_status_enum AS ENUM (
  'Penjajakan',
  'Aktif',
  'Selesai'
);

CREATE TYPE public.article_status_enum AS ENUM (
  'draft',
  'review',
  'published',
  'archived'
);

CREATE TYPE public.achievement_level_enum AS ENUM (
  'Universitas',
  'Regional',
  'Nasional',
  'Internasional'
);

CREATE TYPE public.achievement_status_enum AS ENUM (
  'draft',
  'review',
  'published'
);

CREATE TYPE public.medpart_package_type_enum AS ENUM (
  'Gratis',
  'Berbayar'
);

CREATE TYPE public.medpart_status_enum AS ENUM (
  'submitted',
  'payment_pending',
  'payment_verified',
  'pending_review',
  'revision_needed',
  'approved',
  'rejected',
  'published'
);

CREATE TYPE public.feedback_category_enum AS ENUM (
  'Aspirasi',
  'Kritik',
  'Saran',
  'Pertanyaan'
);

CREATE TYPE public.feedback_status_enum AS ENUM (
  'submitted',
  'under_review',
  'routed_to_unit',
  'in_progress',
  'closed'
);

-- ============================================================================
-- 2. TRIGGER HELPER FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. GRUP A — AKADEMIK, PENGGUNA & VERIFIKASI KADER (4 TABEL)
-- ============================================================================

CREATE TABLE public.faculties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.study_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES public.faculties(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (faculty_id, code)
);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  nim text,
  phone text,
  faculty_id uuid REFERENCES public.faculties(id) ON DELETE SET NULL,
  study_program_id uuid REFERENCES public.study_programs(id) ON DELETE SET NULL,
  batch_year text,
  avatar_key text,
  account_status public.account_status_enum NOT NULL DEFAULT 'active',
  cadre_status public.cadre_status_enum NOT NULL DEFAULT 'not_verified',
  cadre_level smallint CHECK (cadre_level IS NULL OR (cadre_level >= 1 AND cadre_level <= 3)),
  member_id text,
  is_system_admin boolean NOT NULL DEFAULT false,
  notif_in_app boolean NOT NULL DEFAULT true,
  notif_email boolean NOT NULL DEFAULT true,
  notif_event boolean NOT NULL DEFAULT true,
  two_factor_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (nim IS NULL OR btrim(nim) <> ''),
  CHECK (member_id IS NULL OR btrim(member_id) <> '')
);

CREATE UNIQUE INDEX idx_profiles_email_lower_unique
  ON public.profiles (lower(email));

CREATE UNIQUE INDEX idx_profiles_nim_unique
  ON public.profiles (lower(nim))
  WHERE nim IS NOT NULL;

CREATE UNIQUE INDEX idx_profiles_member_id_unique
  ON public.profiles (member_id)
  WHERE member_id IS NOT NULL;

CREATE INDEX idx_profiles_cadre_status
  ON public.profiles (cadre_status, account_status);

CREATE TABLE public.cadre_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nim text NOT NULL CHECK (btrim(nim) <> ''),
  name text NOT NULL,
  study_program text,
  batch_year text,
  cohort_label text,
  preset_member_id text,
  matched_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  imported_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_cadre_registry_nim_lower_unique
  ON public.cadre_registry (lower(nim));

CREATE INDEX idx_cadre_registry_matched_profile
  ON public.cadre_registry (matched_profile_id)
  WHERE matched_profile_id IS NOT NULL;

-- ============================================================================
-- 4. GRUP B — KABINET, STRUKTUR, MASTER JABATAN & PENEMPATAN (8 TABEL)
-- ============================================================================

CREATE TABLE public.cabinets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  period_label text NOT NULL,
  logo_key text,
  philosophy text NOT NULL DEFAULT '',
  vision text NOT NULL DEFAULT '',
  mission jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(mission) = 'array'),
  logo_mindmap_items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(logo_mindmap_items) = 'array'),
  period_start date NOT NULL,
  period_end date NOT NULL,
  status public.cabinet_status_enum NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CHECK (period_end >= period_start)
);

CREATE UNIQUE INDEX idx_cabinets_single_active
  ON public.cabinets (status)
  WHERE status = 'active';

CREATE TABLE public.cabinet_leadership_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  leader_role text NOT NULL CHECK (leader_role IN ('ketum', 'waketum')),
  display_name text NOT NULL,
  role_title text NOT NULL,
  sub_role text NOT NULL DEFAULT '',
  tag text NOT NULL DEFAULT '',
  faculty_name text NOT NULL DEFAULT '',
  study_program_name text NOT NULL DEFAULT '',
  photo_key text,
  is_full_body_photo boolean NOT NULL DEFAULT false,
  quote text NOT NULL DEFAULT '',
  duties jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(duties) = 'array'),
  achievements jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(achievements) = 'array'),
  official_email text,
  linkedin_url text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cabinet_id, leader_role)
);

CREATE TABLE public.fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  mandate text NOT NULL DEFAULT '',
  focus_areas jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(focus_areas) = 'array'),
  theme_color text,
  icon_key text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cabinet_id, code)
);

CREATE INDEX idx_fields_cabinet_sort
  ON public.fields (cabinet_id, sort_order);

CREATE TABLE public.compartments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cabinet_id, code)
);

CREATE INDEX idx_compartments_field_sort
  ON public.compartments (field_id, sort_order);

CREATE TABLE public.master_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  title text NOT NULL,
  base_role public.base_role_enum NOT NULL,
  level public.position_level_enum NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cabinet_id, title)
);

CREATE TABLE public.cabinet_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  master_position_id uuid NOT NULL REFERENCES public.master_positions(id) ON DELETE RESTRICT,
  base_role public.base_role_enum NOT NULL,
  position_title text NOT NULL,
  field_id uuid REFERENCES public.fields(id) ON DELETE RESTRICT,
  compartment_id uuid REFERENCES public.compartments(id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sk_number text,
  status public.assignment_status_enum NOT NULL DEFAULT 'active',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CHECK (
    (base_role <> 'kabid' OR field_id IS NOT NULL)
    AND (base_role NOT IN ('kakom', 'staff') OR compartment_id IS NOT NULL)
  )
);

CREATE INDEX idx_cabinet_assignments_user_cab_status
  ON public.cabinet_assignments (user_id, cabinet_id, status);

CREATE INDEX idx_cabinet_assignments_comp_role_status
  ON public.cabinet_assignments (compartment_id, base_role, status);

CREATE TABLE public.cabinet_service_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  service_key public.special_service_key_enum NOT NULL,
  compartment_id uuid NOT NULL REFERENCES public.compartments(id) ON DELETE RESTRICT,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cabinet_id, service_key)
);

CREATE TABLE public.cabinet_policies (
  cabinet_id uuid PRIMARY KEY REFERENCES public.cabinets(id) ON DELETE CASCADE,
  lpj_reviewer_scope public.lpj_reviewer_scope_enum NOT NULL DEFAULT 'both',
  ticket_reservation_ttl_sec integer NOT NULL DEFAULT 180 CHECK (ticket_reservation_ttl_sec >= 60),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5. GRUP C & D — WORKSPACE PROKER, KALENDER, PLENO, EVENT & TICKETING (13 TABEL)
-- (calendar_events created after projects and before pleno_notes for FK order)
-- ============================================================================

CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  compartment_id uuid NOT NULL REFERENCES public.compartments(id) ON DELETE RESTRICT,
  name text NOT NULL,
  purpose text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  start_date date NOT NULL,
  main_event_date date,
  target_date date,
  hide_main_event_date_public boolean NOT NULL DEFAULT false,
  location text NOT NULL DEFAULT '',
  logo_key text,
  cover_key text,
  tag text,
  operational_status public.project_operational_status_enum NOT NULL DEFAULT 'draft',
  publication_status public.project_publication_status_enum NOT NULL DEFAULT 'unpublished',
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  closed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (logo_key IS NULL OR btrim(logo_key) <> ''),
  CHECK (NOT ((operational_status = 'ongoing' OR publication_status = 'published') AND logo_key IS NULL))
);

CREATE INDEX idx_projects_cabinet_status
  ON public.projects (cabinet_id, operational_status, publication_status);

CREATE INDEX idx_projects_compartment
  ON public.projects (compartment_id);

CREATE TABLE public.project_managers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status public.manager_assignment_status_enum NOT NULL DEFAULT 'active',
  assigned_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE UNIQUE INDEX idx_project_managers_active_unique
  ON public.project_managers (project_id, user_id)
  WHERE status = 'active';

CREATE TABLE public.project_roster (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL,
  nim text,
  role_title text NOT NULL,
  access_level public.roster_access_level_enum NOT NULL DEFAULT 'Member',
  is_cadre boolean NOT NULL DEFAULT false,
  status public.assignment_status_enum NOT NULL DEFAULT 'active',
  joined_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_project_roster_project
  ON public.project_roster (project_id);

CREATE INDEX idx_project_roster_user
  ON public.project_roster (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX idx_project_roster_nim
  ON public.project_roster (lower(nim))
  WHERE nim IS NOT NULL;

CREATE TABLE public.project_progress_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  stage text NOT NULL,
  achievements text NOT NULL DEFAULT '',
  obstacles text NOT NULL DEFAULT '',
  plans text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_project_progress_notes_project_created
  ON public.project_progress_notes (project_id, created_at DESC);

CREATE TABLE public.project_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status public.task_status_enum NOT NULL DEFAULT 'To Do',
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_project_tasks_project_status
  ON public.project_tasks (project_id, status);

CREATE TABLE public.calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  title text NOT NULL,
  category public.calendar_category_enum NOT NULL DEFAULT 'Lainnya',
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  location text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  visibility public.visibility_enum NOT NULL DEFAULT 'internal',
  field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
  compartment_id uuid REFERENCES public.compartments(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time >= start_time)
);

CREATE INDEX idx_calendar_events_cabinet_start
  ON public.calendar_events (cabinet_id, start_time);

CREATE TABLE public.pleno_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  compartment_id uuid NOT NULL REFERENCES public.compartments(id) ON DELETE CASCADE,
  calendar_event_id uuid REFERENCES public.calendar_events(id) ON DELETE SET NULL,
  title text NOT NULL,
  meeting_date date NOT NULL,
  leader_name text NOT NULL,
  summary text NOT NULL DEFAULT '',
  decisions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(decisions) = 'array'),
  follow_ups jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(follow_ups) = 'array'),
  deadline date,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_pleno_notes_comp_date
  ON public.pleno_notes (compartment_id, meeting_date DESC);

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  calendar_event_id uuid REFERENCES public.calendar_events(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  organizer_unit text NOT NULL,
  lead_organizer_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  poster_key text,
  qris_image_key text,
  category public.event_category_enum NOT NULL DEFAULT 'gratis',
  schedule_start timestamptz NOT NULL,
  schedule_end timestamptz NOT NULL,
  location text NOT NULL DEFAULT '',
  public_terms text NOT NULL DEFAULT '',
  visibility public.visibility_enum NOT NULL DEFAULT 'public',
  status public.event_status_enum NOT NULL DEFAULT 'draft',
  has_certificate boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (schedule_end >= schedule_start)
);

CREATE INDEX idx_events_visibility_status_start
  ON public.events (visibility, status, schedule_start);

CREATE TABLE public.event_ticket_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price bigint NOT NULL DEFAULT 0 CHECK (price >= 0),
  quota_total integer NOT NULL CHECK (quota_total >= 0),
  quota_reserved integer NOT NULL DEFAULT 0,
  quota_sold integer NOT NULL DEFAULT 0,
  sales_start timestamptz NOT NULL,
  sales_end timestamptz NOT NULL,
  status public.ticket_type_status_enum NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quota_reserved >= 0 AND quota_sold >= 0 AND quota_reserved + quota_sold <= quota_total),
  CHECK (sales_end >= sales_start)
);

CREATE INDEX idx_event_ticket_types_event
  ON public.event_ticket_types (event_id, status);

CREATE TABLE public.ticket_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  ticket_type_id uuid NOT NULL REFERENCES public.event_ticket_types(id) ON DELETE RESTRICT,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  participant_name text NOT NULL,
  participant_nim text NOT NULL CHECK (btrim(participant_nim) <> ''),
  participant_email text NOT NULL,
  participant_phone text NOT NULL,
  participant_faculty text NOT NULL DEFAULT '',
  participant_study_program text NOT NULL DEFAULT '',
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  reservation_expires_at timestamptz NOT NULL,
  proof_object_key text,
  proof_file_name text,
  proof_submitted_at timestamptz,
  rejection_reason text,
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  payment_status public.payment_status_enum NOT NULL DEFAULT 'unpaid',
  registration_status public.registration_status_enum NOT NULL DEFAULT 'reserved',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ticket_reservations_event_payment
  ON public.ticket_reservations (event_id, payment_status);

CREATE INDEX idx_ticket_reservations_nim
  ON public.ticket_reservations (lower(participant_nim));

CREATE INDEX idx_ticket_reservations_expires_reserved
  ON public.ticket_reservations (reservation_expires_at)
  WHERE registration_status = 'reserved';

CREATE UNIQUE INDEX idx_ticket_reservations_active_nim_per_event
  ON public.ticket_reservations (event_id, lower(participant_nim))
  WHERE registration_status NOT IN ('expired', 'cancelled', 'rejected');

CREATE TABLE public.issued_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL UNIQUE REFERENCES public.ticket_reservations(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  ticket_type_id uuid NOT NULL REFERENCES public.event_ticket_types(id) ON DELETE RESTRICT,
  ticket_token text NOT NULL UNIQUE,
  participant_name text NOT NULL,
  participant_nim text NOT NULL,
  participant_email text NOT NULL,
  certificate_number text UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  is_checked_in boolean NOT NULL DEFAULT false,
  checked_in_at timestamptz,
  check_in_operator_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  check_in_method public.checkin_method_enum,
  check_in_notes text
);

CREATE INDEX idx_issued_tickets_event_checkin
  ON public.issued_tickets (event_id, is_checked_in);

CREATE INDEX idx_issued_tickets_nim
  ON public.issued_tickets (lower(participant_nim));

CREATE TABLE public.ticket_delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.issued_tickets(id) ON DELETE CASCADE,
  recipient_email text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'failed')),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  last_error text,
  sent_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ticket_delivery_logs_ticket_sent
  ON public.ticket_delivery_logs (ticket_id, sent_at DESC);

CREATE TABLE public.public_ticket_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nim text NOT NULL,
  target_email text NOT NULL,
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_public_ticket_otps_nim_created
  ON public.public_ticket_otps (lower(nim), created_at DESC);

-- ============================================================================
-- 6. GRUP E & MEDPART — PERSURATAN, DANA, MEDPART, BUKU KAS, DOKUMEN & LPJ
-- (medpart_packages & medpart_submissions created before finance_transactions)
-- ============================================================================

CREATE TABLE public.correspondence_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  submitter_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  unit_name text NOT NULL,
  title text NOT NULL,
  destination_scope public.correspondence_scope_enum NOT NULL,
  destination_target text NOT NULL,
  event_name text NOT NULL,
  routing public.correspondence_routing_enum NOT NULL DEFAULT 'Surat Umum',
  description text NOT NULL DEFAULT '',
  document_external_url text,
  document_key text,
  status public.correspondence_status_enum NOT NULL DEFAULT 'draft',
  reviewer_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes text,
  completed_at timestamptz,
  ditmawa_status public.ditmawa_status_enum NOT NULL DEFAULT 'not_required',
  ditmawa_notes text,
  reopen_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_correspondence_requests_cabinet_status_created
  ON public.correspondence_requests (cabinet_id, status, created_at DESC);

CREATE INDEX idx_correspondence_requests_cabinet_scope
  ON public.correspondence_requests (cabinet_id, destination_scope);

CREATE TABLE public.correspondence_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  correspondence_id uuid NOT NULL REFERENCES public.correspondence_requests(id) ON DELETE CASCADE,
  item_label text NOT NULL,
  is_checked boolean NOT NULL DEFAULT false,
  checked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_correspondence_checklists_corr_sort
  ON public.correspondence_checklists (correspondence_id, sort_order);

CREATE TABLE public.fund_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  submitter_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  unit_name text NOT NULL,
  purpose text NOT NULL,
  requested_amount bigint NOT NULL CHECK (requested_amount > 0),
  approved_amount bigint CHECK (approved_amount IS NULL OR approved_amount >= 0),
  proposal_key text,
  proposal_external_url text,
  disbursement_bank text,
  disbursement_account_number text,
  status public.fund_request_status_enum NOT NULL DEFAULT 'draft',
  reviewer_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes text,
  settled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fund_requests_cabinet_status
  ON public.fund_requests (cabinet_id, status);

CREATE INDEX idx_fund_requests_project_status
  ON public.fund_requests (project_id, status);

CREATE TABLE public.fund_request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fund_request_id uuid NOT NULL REFERENCES public.fund_requests(id) ON DELETE CASCADE,
  description text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  sort_order integer NOT NULL DEFAULT 0
);

CREATE INDEX idx_fund_request_items_request_sort
  ON public.fund_request_items (fund_request_id, sort_order);

CREATE TABLE public.fund_disbursement_tranches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fund_request_id uuid NOT NULL REFERENCES public.fund_requests(id) ON DELETE CASCADE,
  tranche_number integer NOT NULL CHECK (tranche_number >= 1),
  amount bigint NOT NULL CHECK (amount > 0),
  disbursement_status public.disbursement_status_enum NOT NULL DEFAULT 'pending',
  proof_object_key text,
  proof_file_name text,
  transferred_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  transferred_at timestamptz,
  confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fund_request_id, tranche_number)
);

CREATE TABLE public.medpart_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type public.medpart_package_type_enum NOT NULL,
  price bigint NOT NULL DEFAULT 0 CHECK (price >= 0),
  benefits jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(benefits) = 'array'),
  requirements text NOT NULL DEFAULT '',
  qris_image_key text,
  qris_note text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.medpart_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code text NOT NULL UNIQUE,
  package_id uuid REFERENCES public.medpart_packages(id) ON DELETE SET NULL,
  applicant_name text NOT NULL,
  organization text NOT NULL,
  contact_email text NOT NULL,
  contact_phone text NOT NULL,
  event_name text NOT NULL,
  package_type public.medpart_package_type_enum NOT NULL,
  package_name_snapshot text NOT NULL,
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  requested_publish_date date NOT NULL,
  poster_object_key text,
  payment_proof_key text,
  status public.medpart_status_enum NOT NULL DEFAULT 'submitted',
  reviewer_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_medpart_submissions_status_created
  ON public.medpart_submissions (status, created_at DESC);

CREATE TABLE public.finance_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
  compartment_id uuid REFERENCES public.compartments(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  medpart_submission_id uuid REFERENCES public.medpart_submissions(id) ON DELETE SET NULL,
  tranche_id uuid REFERENCES public.fund_disbursement_tranches(id) ON DELETE SET NULL,
  tx_date date NOT NULL,
  type public.finance_tx_type_enum NOT NULL,
  category text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  description text NOT NULL DEFAULT '',
  source_account text NOT NULL,
  destination_account text,
  status public.finance_tx_status_enum NOT NULL DEFAULT 'draft',
  reference_code text,
  proof_object_key text,
  proof_file_name text,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  confirmed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_finance_transactions_unique_tranche
  ON public.finance_transactions (tranche_id)
  WHERE tranche_id IS NOT NULL;

CREATE INDEX idx_finance_transactions_cabinet_date
  ON public.finance_transactions (cabinet_id, tx_date DESC);

CREATE INDEX idx_finance_transactions_status
  ON public.finance_transactions (status);

CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  uploader_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL,
  category public.document_category_enum NOT NULL,
  current_version integer NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  status public.document_status_enum NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_documents_cabinet_category_status
  ON public.documents (cabinet_id, category, status);

CREATE TABLE public.document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  file_object_key text,
  external_url text,
  change_notes text NOT NULL DEFAULT '',
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version_number)
);

CREATE TABLE public.lpj_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  project_id uuid NOT NULL UNIQUE REFERENCES public.projects(id) ON DELETE CASCADE,
  submitter_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL,
  section_1_identity text NOT NULL DEFAULT '',
  section_2_summary text NOT NULL DEFAULT '',
  section_3_execution text NOT NULL DEFAULT '',
  section_4_attendance text NOT NULL DEFAULT '',
  section_5_finance text NOT NULL DEFAULT '',
  section_6_documentation text NOT NULL DEFAULT '',
  section_7_evaluation text NOT NULL DEFAULT '',
  attachment_key text,
  status public.lpj_status_enum NOT NULL DEFAULT 'draft',
  reviewer_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_lpj_reports_cabinet_status
  ON public.lpj_reports (cabinet_id, status);

-- ============================================================================
-- 7. GRUP F — 7 LAYANAN KHUSUS, CMS & SISTEM BERSAMA (REMAINING 10 TABEL)
-- ============================================================================

CREATE TABLE public.cadre_businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL DEFAULT '',
  image_key text,
  products_services jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(products_services) = 'array'),
  contact_public text NOT NULL DEFAULT '',
  social_links jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(social_links) = 'array'),
  review_status public.business_review_status_enum NOT NULL DEFAULT 'draft',
  publication_status public.business_publication_status_enum NOT NULL DEFAULT 'unpublished',
  reviewer_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT (publication_status = 'published' AND review_status <> 'approved'))
);

CREATE INDEX idx_cadre_businesses_status
  ON public.cadre_businesses (publication_status, review_status);

CREATE INDEX idx_cadre_businesses_owner
  ON public.cadre_businesses (owner_user_id);

CREATE TABLE public.company_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category public.company_category_enum NOT NULL,
  industry text NOT NULL DEFAULT '',
  official_contact text NOT NULL DEFAULT '',
  pic_private_name text NOT NULL DEFAULT '',
  pic_private_contact text NOT NULL DEFAULT '',
  relation_status public.company_relation_status_enum NOT NULL DEFAULT 'Penjajakan',
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_company_partners_category_status
  ON public.company_partners (category, relation_status);

CREATE TABLE public.partnership_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.company_partners(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  project_name_snapshot text,
  interaction_date date NOT NULL,
  notes text NOT NULL,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_partnership_histories_company_date
  ON public.partnership_histories (company_id, interaction_date DESC);

CREATE TABLE public.articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  excerpt text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  cover_key text,
  category text NOT NULL,
  read_time_label text NOT NULL DEFAULT '3 menit baca',
  author_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  author_name text NOT NULL,
  status public.article_status_enum NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_articles_status_published
  ON public.articles (status, published_at DESC);

CREATE TABLE public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL,
  level public.achievement_level_enum NOT NULL,
  year text NOT NULL,
  medal_title text,
  organizer text NOT NULL DEFAULT '',
  certificate_number text,
  description text NOT NULL DEFAULT '',
  documentation_key text,
  status public.achievement_status_enum NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_achievements_status_level_year
  ON public.achievements (status, level, year DESC);

CREATE TABLE public.achievement_cadres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  achievement_id uuid NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  cadre_name_snapshot text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_achievement_cadres_unique_profile
  ON public.achievement_cadres (achievement_id, profile_id)
  WHERE profile_id IS NOT NULL;

CREATE INDEX idx_achievement_cadres_achievement
  ON public.achievement_cadres (achievement_id);

CREATE INDEX idx_achievement_cadres_profile
  ON public.achievement_cadres (profile_id)
  WHERE profile_id IS NOT NULL;

CREATE TABLE public.feedback_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code text NOT NULL UNIQUE,
  category public.feedback_category_enum NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  sender_name_optional text,
  sender_contact_optional text,
  status public.feedback_status_enum NOT NULL DEFAULT 'submitted',
  routed_compartment_id uuid REFERENCES public.compartments(id) ON DELETE SET NULL,
  routed_unit_label text,
  followup_notes text,
  handled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_feedback_submissions_status_created
  ON public.feedback_submissions (status, created_at DESC);

CREATE TABLE public.cms_site_settings (
  key text PRIMARY KEY,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  object_key text NOT NULL UNIQUE,
  tag text NOT NULL DEFAULT 'general',
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_media_assets_tag_created
  ON public.media_assets (tag, created_at DESC);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  source_route text NOT NULL DEFAULT '/',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_read_created
  ON public.notifications (user_id, is_read, created_at DESC);

CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  module text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_logs_module_created
  ON public.activity_logs (module, created_at DESC);

CREATE INDEX idx_activity_logs_project_created
  ON public.activity_logs (project_id, created_at DESC)
  WHERE project_id IS NOT NULL;

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_resource_created
  ON public.audit_logs (resource_type, created_at DESC);

CREATE INDEX idx_audit_logs_actor_created
  ON public.audit_logs (actor_id, created_at DESC)
  WHERE actor_id IS NOT NULL;

-- ============================================================================
-- 8. AUTH.USERS -> PUBLIC.PROFILES SYNC + CADRE REGISTRY AUTO-MATCH TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_name text;
  v_nim text;
  v_phone text;
  v_batch_year text;
  v_raw_faculty_id text;
  v_raw_study_program_id text;
  v_faculty_id uuid;
  v_study_program_id uuid;
  v_matched_registry_id uuid;
  v_cadre_status public.cadre_status_enum := 'not_verified';
  v_account_status public.account_status_enum;
BEGIN
  v_email := COALESCE(NULLIF(btrim(NEW.email), ''), NEW.id::text || '@no-email.local');
  v_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(split_part(v_email, '@', 1), ''),
    'Pengguna'
  );
  v_nim := NULLIF(btrim(NEW.raw_user_meta_data->>'nim'), '');
  v_phone := NULLIF(btrim(NEW.raw_user_meta_data->>'phone'), '');
  v_batch_year := NULLIF(btrim(NEW.raw_user_meta_data->>'batch_year'), '');

  v_raw_faculty_id := NULLIF(btrim(NEW.raw_user_meta_data->>'faculty_id'), '');
  IF v_raw_faculty_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT id INTO v_faculty_id
    FROM public.faculties
    WHERE id = v_raw_faculty_id::uuid;
  END IF;

  v_raw_study_program_id := NULLIF(btrim(NEW.raw_user_meta_data->>'study_program_id'), '');
  IF v_raw_study_program_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT id INTO v_study_program_id
    FROM public.study_programs
    WHERE id = v_raw_study_program_id::uuid;
  END IF;

  v_account_status := CASE
    WHEN NEW.email_confirmed_at IS NOT NULL THEN 'active'::public.account_status_enum
    ELSE 'verification_pending'::public.account_status_enum
  END;

  IF v_nim IS NOT NULL THEN
    SELECT id INTO v_matched_registry_id
    FROM public.cadre_registry
    WHERE lower(nim) = lower(v_nim)
      AND (matched_profile_id IS NULL OR matched_profile_id = NEW.id)
    LIMIT 1;

    IF v_matched_registry_id IS NOT NULL THEN
      v_cadre_status := 'pending_verification'::public.cadre_status_enum;
    END IF;
  END IF;

  INSERT INTO public.profiles (
    id,
    name,
    email,
    nim,
    phone,
    faculty_id,
    study_program_id,
    batch_year,
    account_status,
    cadre_status
  )
  VALUES (
    NEW.id,
    v_name,
    v_email,
    v_nim,
    v_phone,
    v_faculty_id,
    v_study_program_id,
    v_batch_year,
    v_account_status,
    v_cadre_status
  )
  ON CONFLICT (id) DO NOTHING;

  IF v_matched_registry_id IS NOT NULL THEN
    UPDATE public.cadre_registry
    SET matched_profile_id = NEW.id
    WHERE id = v_matched_registry_id
      AND matched_profile_id IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION public.handle_auth_user_email_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.profiles
    SET account_status = 'active',
        updated_at = now()
    WHERE id = NEW.id
      AND account_status = 'verification_pending';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_user_email_confirmed();

-- ============================================================================
-- 9. ATTACH set_updated_at() TRIGGERS TO ALL MUTABLE TABLES
-- ============================================================================

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cabinets_updated_at
  BEFORE UPDATE ON public.cabinets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cabinet_leadership_profiles_updated_at
  BEFORE UPDATE ON public.cabinet_leadership_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_fields_updated_at
  BEFORE UPDATE ON public.fields
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_compartments_updated_at
  BEFORE UPDATE ON public.compartments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cabinet_service_assignments_updated_at
  BEFORE UPDATE ON public.cabinet_service_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cabinet_policies_updated_at
  BEFORE UPDATE ON public.cabinet_policies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_project_roster_updated_at
  BEFORE UPDATE ON public.project_roster
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_project_tasks_updated_at
  BEFORE UPDATE ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_calendar_events_updated_at
  BEFORE UPDATE ON public.calendar_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_pleno_notes_updated_at
  BEFORE UPDATE ON public.pleno_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_event_ticket_types_updated_at
  BEFORE UPDATE ON public.event_ticket_types
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_ticket_reservations_updated_at
  BEFORE UPDATE ON public.ticket_reservations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_correspondence_requests_updated_at
  BEFORE UPDATE ON public.correspondence_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_fund_requests_updated_at
  BEFORE UPDATE ON public.fund_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_fund_disbursement_tranches_updated_at
  BEFORE UPDATE ON public.fund_disbursement_tranches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_medpart_packages_updated_at
  BEFORE UPDATE ON public.medpart_packages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_medpart_submissions_updated_at
  BEFORE UPDATE ON public.medpart_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_finance_transactions_updated_at
  BEFORE UPDATE ON public.finance_transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_lpj_reports_updated_at
  BEFORE UPDATE ON public.lpj_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cadre_businesses_updated_at
  BEFORE UPDATE ON public.cadre_businesses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_company_partners_updated_at
  BEFORE UPDATE ON public.company_partners
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_articles_updated_at
  BEFORE UPDATE ON public.articles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_achievements_updated_at
  BEFORE UPDATE ON public.achievements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_feedback_submissions_updated_at
  BEFORE UPDATE ON public.feedback_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cms_site_settings_updated_at
  BEFORE UPDATE ON public.cms_site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
