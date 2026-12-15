-- ============================================================================
-- HIPMI CENTRAL — CORRESPONDENCE ACTIVITIES & 4-DOC PACKAGE SUPPORT
-- Adds activity anchors (Surat Utama Kegiatan) & document types:
--   justifikasi | proposal | lpj | tak
-- Plus unit-level visibility columns (compartment_id, field_id)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'correspondence_doc_type_enum'
      AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.correspondence_doc_type_enum AS ENUM (
      'justifikasi',
      'proposal',
      'lpj',
      'tak'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.correspondence_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  scope_type text NOT NULL CHECK (scope_type IN ('project', 'compartment', 'field')),
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  compartment_id uuid REFERENCES public.compartments(id) ON DELETE SET NULL,
  field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
  unit_name text NOT NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  activity_name text NOT NULL,
  activity_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_corr_activities_cabinet_date
  ON public.correspondence_activities (cabinet_id, activity_date ASC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_corr_activities_project
  ON public.correspondence_activities (project_id)
  WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_corr_activities_compartment
  ON public.correspondence_activities (compartment_id)
  WHERE compartment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_corr_activities_field
  ON public.correspondence_activities (field_id)
  WHERE field_id IS NOT NULL;

DROP TRIGGER IF EXISTS set_correspondence_activities_updated_at ON public.correspondence_activities;
CREATE TRIGGER set_correspondence_activities_updated_at
  BEFORE UPDATE ON public.correspondence_activities
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.correspondence_requests
  ADD COLUMN IF NOT EXISTS activity_id uuid REFERENCES public.correspondence_activities(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS document_type public.correspondence_doc_type_enum,
  ADD COLUMN IF NOT EXISTS compartment_id uuid REFERENCES public.compartments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_corr_requests_activity_doc_unique
  ON public.correspondence_requests (activity_id, document_type)
  WHERE activity_id IS NOT NULL AND document_type IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_corr_requests_compartment
  ON public.correspondence_requests (compartment_id)
  WHERE compartment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_corr_requests_field
  ON public.correspondence_requests (field_id)
  WHERE field_id IS NOT NULL;

-- ============================================================================
-- RLS POLICIES FOR CORRESPONDENCE ACTIVITIES & UNIT-SCOPED REQUESTS
-- ============================================================================

ALTER TABLE public.correspondence_activities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS correspondence_activities_select_authorized ON public.correspondence_activities;
CREATE POLICY correspondence_activities_select_authorized
  ON public.correspondence_activities FOR SELECT
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_access_project(project_id))
    OR (
      compartment_id IS NOT NULL
      AND (
        public.is_kakom_of_compartment(compartment_id)
        OR public.is_member_of_compartment(compartment_id)
      )
    )
    OR (field_id IS NOT NULL AND public.is_kabid_of_field(field_id))
  );

DROP POLICY IF EXISTS correspondence_activities_insert_authorized ON public.correspondence_activities;
CREATE POLICY correspondence_activities_insert_authorized
  ON public.correspondence_activities FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (
      public.has_active_role(ARRAY['sekum', 'kabid', 'kakom', 'staff']::public.base_role_enum[])
      OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
    )
  );

DROP POLICY IF EXISTS correspondence_activities_update_authorized ON public.correspondence_activities;
CREATE POLICY correspondence_activities_update_authorized
  ON public.correspondence_activities FOR UPDATE
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
    OR (compartment_id IS NOT NULL AND public.is_kakom_of_compartment(compartment_id))
    OR (field_id IS NOT NULL AND public.is_kabid_of_field(field_id))
  )
  WITH CHECK (
    created_by = auth.uid()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
    OR (compartment_id IS NOT NULL AND public.is_kakom_of_compartment(compartment_id))
    OR (field_id IS NOT NULL AND public.is_kabid_of_field(field_id))
  );

DROP POLICY IF EXISTS correspondence_activities_delete_authorized ON public.correspondence_activities;
CREATE POLICY correspondence_activities_delete_authorized
  ON public.correspondence_activities FOR DELETE
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
    OR (compartment_id IS NOT NULL AND public.is_kakom_of_compartment(compartment_id))
    OR (field_id IS NOT NULL AND public.is_kabid_of_field(field_id))
  );

-- Broaden SELECT visibility on correspondence_requests & checklists to unit Kakom/Kabid
DROP POLICY IF EXISTS correspondence_requests_select_authorized ON public.correspondence_requests;
CREATE POLICY correspondence_requests_select_authorized
  ON public.correspondence_requests FOR SELECT
  TO authenticated
  USING (
    submitter_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_access_project(project_id))
    OR (
      compartment_id IS NOT NULL
      AND (
        public.is_kakom_of_compartment(compartment_id)
        OR public.is_member_of_compartment(compartment_id)
      )
    )
    OR (field_id IS NOT NULL AND public.is_kabid_of_field(field_id))
  );

DROP POLICY IF EXISTS correspondence_checklists_select_authorized ON public.correspondence_checklists;
CREATE POLICY correspondence_checklists_select_authorized
  ON public.correspondence_checklists FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.correspondence_requests cr
      WHERE cr.id = correspondence_id
        AND (
          cr.submitter_user_id = auth.uid()
          OR public.is_top_management()
          OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
          OR (cr.project_id IS NOT NULL AND public.can_access_project(cr.project_id))
          OR (
            cr.compartment_id IS NOT NULL
            AND (
              public.is_kakom_of_compartment(cr.compartment_id)
              OR public.is_member_of_compartment(cr.compartment_id)
            )
          )
          OR (cr.field_id IS NOT NULL AND public.is_kabid_of_field(cr.field_id))
        )
    )
  );
