-- ============================================================================
-- HIPMI CENTRAL — Migration 0002: Security Helpers & Row-Level Security (RLS)
-- PostgreSQL 15+ / Supabase compatible
-- ============================================================================

-- ============================================================================
-- 1. SECURITY DEFINER HELPER FUNCTIONS (SET search_path = public)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.active_cabinet_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.cabinets
  WHERE status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.account_status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_system_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.account_status = 'active'
        AND p.is_system_admin = true
    );
$$;

CREATE OR REPLACE FUNCTION public.has_active_role(roles public.base_role_enum[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.cabinet_assignments ca
      JOIN public.cabinets c ON c.id = ca.cabinet_id
      JOIN public.profiles p ON p.id = ca.user_id
      WHERE ca.user_id = auth.uid()
        AND c.status = 'active'
        AND ca.status = 'active'
        AND p.account_status = 'active'
        AND ca.base_role = ANY(roles)
    );
$$;

CREATE OR REPLACE FUNCTION public.is_cabinet_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_active_role(
    ARRAY['ketum', 'waketum', 'sekjen', 'sekum', 'bendum', 'kabid', 'kakom', 'staff']::public.base_role_enum[]
  );
$$;

CREATE OR REPLACE FUNCTION public.is_top_management()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_active_role(
    ARRAY['ketum', 'waketum', 'sekjen']::public.base_role_enum[]
  );
$$;

CREATE OR REPLACE FUNCTION public.is_kabid_of_field(p_field_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND p_field_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.cabinet_assignments ca
      JOIN public.cabinets c ON c.id = ca.cabinet_id
      JOIN public.profiles p ON p.id = ca.user_id
      WHERE ca.user_id = auth.uid()
        AND c.status = 'active'
        AND ca.status = 'active'
        AND p.account_status = 'active'
        AND ca.base_role = 'kabid'
        AND ca.field_id = p_field_id
    );
$$;

CREATE OR REPLACE FUNCTION public.is_kakom_of_compartment(p_compartment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND p_compartment_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.cabinet_assignments ca
      JOIN public.cabinets c ON c.id = ca.cabinet_id
      JOIN public.profiles p ON p.id = ca.user_id
      WHERE ca.user_id = auth.uid()
        AND c.status = 'active'
        AND ca.status = 'active'
        AND p.account_status = 'active'
        AND ca.base_role = 'kakom'
        AND ca.compartment_id = p_compartment_id
    );
$$;

CREATE OR REPLACE FUNCTION public.is_member_of_compartment(p_compartment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND p_compartment_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.cabinet_assignments ca
      JOIN public.cabinets c ON c.id = ca.cabinet_id
      JOIN public.profiles p ON p.id = ca.user_id
      WHERE ca.user_id = auth.uid()
        AND c.status = 'active'
        AND ca.status = 'active'
        AND p.account_status = 'active'
        AND ca.base_role IN ('kakom', 'staff')
        AND ca.compartment_id = p_compartment_id
    );
$$;

CREATE OR REPLACE FUNCTION public.owns_special_service(svc public.special_service_key_enum)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.cabinet_service_assignments csa
      JOIN public.cabinets c ON c.id = csa.cabinet_id
      JOIN public.cabinet_assignments ca ON ca.cabinet_id = csa.cabinet_id
        AND ca.compartment_id = csa.compartment_id
      JOIN public.profiles p ON p.id = ca.user_id
      WHERE c.status = 'active'
        AND csa.service_key = svc
        AND ca.user_id = auth.uid()
        AND ca.status = 'active'
        AND ca.base_role IN ('kakom', 'staff')
        AND p.account_status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.manages_project(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND p_project_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.account_status = 'active'
    )
    AND (
      EXISTS (
        SELECT 1
        FROM public.project_managers pm
        JOIN public.projects pr ON pr.id = pm.project_id
        JOIN public.cabinets c ON c.id = pr.cabinet_id
        WHERE pm.project_id = p_project_id
          AND pm.user_id = auth.uid()
          AND pm.status = 'active'
          AND c.status = 'active'
      )
      OR EXISTS (
        SELECT 1
        FROM public.projects pr
        JOIN public.cabinets c ON c.id = pr.cabinet_id
        JOIN public.cabinet_assignments ca ON ca.cabinet_id = pr.cabinet_id
          AND ca.compartment_id = pr.compartment_id
        WHERE pr.id = p_project_id
          AND c.status = 'active'
          AND ca.user_id = auth.uid()
          AND ca.status = 'active'
          AND ca.base_role = 'kakom'
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_project_kakom(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND p_project_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.projects pr
      JOIN public.cabinets c ON c.id = pr.cabinet_id
      JOIN public.cabinet_assignments ca ON ca.cabinet_id = pr.cabinet_id
        AND ca.compartment_id = pr.compartment_id
      JOIN public.profiles p ON p.id = ca.user_id
      WHERE pr.id = p_project_id
        AND c.status = 'active'
        AND ca.user_id = auth.uid()
        AND ca.status = 'active'
        AND ca.base_role = 'kakom'
        AND p.account_status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_project_mutable(p_project_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_cabinet_member() OR public.manages_project(p_project_id)) THEN
    RETURN false;
  END IF;

  RETURN (
    p_project_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.projects pr
      JOIN public.cabinets c ON c.id = pr.cabinet_id
      WHERE pr.id = p_project_id
        AND c.status = 'active'
        AND pr.operational_status <> 'archived'
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.can_mutate_project(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.manages_project(p_project_id)
    AND public.is_project_mutable(p_project_id);
$$;

CREATE OR REPLACE FUNCTION public.can_kakom_mutate_project(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_project_kakom(p_project_id)
    AND public.is_project_mutable(p_project_id);
$$;

CREATE OR REPLACE FUNCTION public.is_active_project_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND public.is_active_user()
    AND EXISTS (
      SELECT 1
      FROM public.project_managers pm
      JOIN public.projects pr ON pr.id = pm.project_id
      JOIN public.cabinets c ON c.id = pr.cabinet_id
      WHERE pm.user_id = auth.uid()
        AND pm.status = 'active'
        AND c.status = 'active'
        AND pr.operational_status <> 'archived'
    );
$$;

CREATE OR REPLACE FUNCTION public.can_access_project(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND p_project_id IS NOT NULL
    AND public.is_active_user()
    AND (
      public.has_active_role(ARRAY['ketum', 'waketum', 'sekjen', 'sekum', 'bendum']::public.base_role_enum[])
      OR public.manages_project(p_project_id)
      OR EXISTS (
        SELECT 1
        FROM public.projects pr
        JOIN public.cabinets c ON c.id = pr.cabinet_id
        JOIN public.cabinet_assignments ca ON ca.cabinet_id = pr.cabinet_id
        WHERE pr.id = p_project_id
          AND c.status = 'active'
          AND ca.user_id = auth.uid()
          AND ca.status = 'active'
          AND (
            (ca.base_role = 'kabid' AND ca.field_id = pr.field_id)
            OR (ca.base_role IN ('kakom', 'staff') AND ca.compartment_id = pr.compartment_id)
          )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_review_lpj()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND public.is_active_user()
    AND NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1
      FROM public.cabinets c
      LEFT JOIN public.cabinet_policies cp ON cp.cabinet_id = c.id
      WHERE c.status = 'active'
        AND (
          (
            COALESCE(cp.lpj_reviewer_scope, 'both'::public.lpj_reviewer_scope_enum) IN ('top_management', 'both')
            AND public.has_active_role(ARRAY['ketum', 'waketum', 'sekjen']::public.base_role_enum[])
          )
          OR (
            COALESCE(cp.lpj_reviewer_scope, 'both'::public.lpj_reviewer_scope_enum) IN ('sekum', 'both')
            AND public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_self_update_profile(
  p_id uuid,
  p_nim text,
  p_account_status public.account_status_enum,
  p_cadre_status public.cadre_status_enum,
  p_cadre_level smallint,
  p_member_id text,
  p_is_system_admin boolean
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles cur
    WHERE cur.id = p_id
      AND cur.id = auth.uid()
      AND cur.nim IS NOT DISTINCT FROM p_nim
      AND cur.account_status = p_account_status
      AND cur.cadre_status = p_cadre_status
      AND cur.cadre_level IS NOT DISTINCT FROM p_cadre_level
      AND cur.member_id IS NOT DISTINCT FROM p_member_id
      AND cur.is_system_admin = p_is_system_admin
  );
$$;

CREATE OR REPLACE FUNCTION public.is_profile_admin_flag_unchanged(
  p_id uuid,
  p_is_system_admin boolean
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.owns_special_service('cadres') OR public.is_system_admin()) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles cur
    WHERE cur.id = p_id
      AND cur.is_system_admin = p_is_system_admin
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.can_cadre_service_update_profile(
  p_id uuid,
  p_nim text,
  p_email text,
  p_account_status public.account_status_enum,
  p_is_system_admin boolean,
  p_two_factor_enabled boolean
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.owns_special_service('cadres') THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles cur
    WHERE cur.id = p_id
      AND cur.nim IS NOT DISTINCT FROM p_nim
      AND cur.email IS NOT DISTINCT FROM p_email
      AND cur.account_status IS NOT DISTINCT FROM p_account_status
      AND cur.is_system_admin IS NOT DISTINCT FROM p_is_system_admin
      AND cur.two_factor_enabled IS NOT DISTINCT FROM p_two_factor_enabled
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_achievement_recipient(p_achievement_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.achievement_cadres ac
      WHERE ac.achievement_id = p_achievement_id
        AND ac.profile_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.no_bendum_sekum_conflict(
  p_user_id uuid,
  p_cabinet_id uuid,
  p_base_role public.base_role_enum,
  p_status public.assignment_status_enum
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_system_admin() THEN
    RETURN false;
  END IF;

  RETURN (
    p_status <> 'active'
    OR p_base_role NOT IN ('bendum', 'sekum')
    OR NOT EXISTS (
      SELECT 1
      FROM public.cabinet_assignments ca
      WHERE ca.user_id = p_user_id
        AND ca.cabinet_id = p_cabinet_id
        AND ca.status = 'active'
        AND (
          (p_base_role = 'bendum' AND ca.base_role = 'sekum')
          OR (p_base_role = 'sekum' AND ca.base_role = 'bendum')
        )
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.can_update_project_immutable_fields(
  p_id uuid,
  p_cabinet_id uuid,
  p_field_id uuid,
  p_compartment_id uuid,
  p_created_by uuid,
  p_closed_by uuid,
  p_closed_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_mutate_project(p_id) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.projects cur
    WHERE cur.id = p_id
      AND cur.cabinet_id IS NOT DISTINCT FROM p_cabinet_id
      AND cur.field_id IS NOT DISTINCT FROM p_field_id
      AND cur.compartment_id IS NOT DISTINCT FROM p_compartment_id
      AND cur.created_by IS NOT DISTINCT FROM p_created_by
      AND cur.closed_by IS NOT DISTINCT FROM p_closed_by
      AND cur.closed_at IS NOT DISTINCT FROM p_closed_at
  );
END;
$$;

-- ============================================================================
-- 2. ENABLE ROW LEVEL SECURITY ON ALL 48 TABLES
-- ============================================================================

-- Grup A (4)
ALTER TABLE public.faculties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cadre_registry ENABLE ROW LEVEL SECURITY;

-- Grup B (8)
ALTER TABLE public.cabinets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabinet_leadership_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compartments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabinet_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabinet_service_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabinet_policies ENABLE ROW LEVEL SECURITY;

-- Grup C (6)
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_managers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_roster ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_progress_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pleno_notes ENABLE ROW LEVEL SECURITY;

-- Grup D (7)
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_ticket_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issued_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_delivery_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_ticket_otps ENABLE ROW LEVEL SECURITY;

-- Grup E (9)
ALTER TABLE public.correspondence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.correspondence_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_disbursement_tranches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lpj_reports ENABLE ROW LEVEL SECURITY;

-- Grup F & Medpart (14)
ALTER TABLE public.medpart_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medpart_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cadre_businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partnership_histories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_cadres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. RLS POLICIES — GRUP A (AKADEMIK, PROFIL & REGISTRY KADER)
-- ============================================================================

CREATE POLICY faculties_select_public
  ON public.faculties FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY faculties_manage_admin
  ON public.faculties FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY study_programs_select_public
  ON public.study_programs FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY study_programs_manage_admin
  ON public.study_programs FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY profiles_select_authorized
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id
    OR (
      public.is_active_user()
      AND (
        public.is_cabinet_member()
        OR public.owns_special_service('cadres')
        OR public.is_system_admin()
      )
    )
  );

CREATE POLICY profiles_insert_admin
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_system_admin());

CREATE POLICY profiles_update_self
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    public.can_self_update_profile(
      id,
      nim,
      account_status,
      cadre_status,
      cadre_level,
      member_id,
      is_system_admin
    )
  );

CREATE POLICY profiles_update_cadre_service
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.owns_special_service('cadres'))
  WITH CHECK (
    public.owns_special_service('cadres')
    AND public.can_cadre_service_update_profile(
      id,
      nim,
      email,
      account_status,
      is_system_admin,
      two_factor_enabled
    )
  );

CREATE POLICY profiles_update_admin
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY profiles_delete_admin
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_system_admin());

CREATE POLICY cadre_registry_select_authorized
  ON public.cadre_registry FOR SELECT
  TO authenticated
  USING (
    public.owns_special_service('cadres')
    OR public.is_system_admin()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
  );

CREATE POLICY cadre_registry_insert_authorized
  ON public.cadre_registry FOR INSERT
  TO authenticated
  WITH CHECK (public.owns_special_service('cadres') OR public.is_system_admin());

CREATE POLICY cadre_registry_update_authorized
  ON public.cadre_registry FOR UPDATE
  TO authenticated
  USING (public.owns_special_service('cadres') OR public.is_system_admin())
  WITH CHECK (public.owns_special_service('cadres') OR public.is_system_admin());

CREATE POLICY cadre_registry_delete_authorized
  ON public.cadre_registry FOR DELETE
  TO authenticated
  USING (public.owns_special_service('cadres') OR public.is_system_admin());

-- ============================================================================
-- 4. RLS POLICIES — GRUP B (KABINET, STRUKTUR, MASTER JABATAN & PENEMPATAN)
-- ============================================================================

CREATE POLICY cabinets_select_public
  ON public.cabinets FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY cabinets_manage_admin
  ON public.cabinets FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY cabinet_leadership_profiles_select_public
  ON public.cabinet_leadership_profiles FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY cabinet_leadership_profiles_manage_admin
  ON public.cabinet_leadership_profiles FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY fields_select_public
  ON public.fields FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY fields_manage_admin
  ON public.fields FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY compartments_select_public
  ON public.compartments FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY compartments_manage_admin
  ON public.compartments FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY master_positions_select_active
  ON public.master_positions FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY master_positions_manage_admin
  ON public.master_positions FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY cabinet_assignments_select_authorized
  ON public.cabinet_assignments FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_cabinet_member()
    OR public.is_system_admin()
  );

CREATE POLICY cabinet_assignments_insert_admin_leadership
  ON public.cabinet_assignments FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_system_admin()
    AND base_role IN ('ketum', 'waketum', 'sekjen', 'sekum', 'bendum', 'kabid', 'kakom')
    AND public.no_bendum_sekum_conflict(user_id, cabinet_id, base_role, status)
  );

CREATE POLICY cabinet_assignments_insert_kakom_staff
  ON public.cabinet_assignments FOR INSERT
  TO authenticated
  WITH CHECK (
    cabinet_id = public.active_cabinet_id()
    AND base_role = 'staff'
    AND compartment_id IS NOT NULL
    AND public.is_kakom_of_compartment(compartment_id)
  );

CREATE POLICY cabinet_assignments_update_admin_leadership
  ON public.cabinet_assignments FOR UPDATE
  TO authenticated
  USING (
    public.is_system_admin()
    AND base_role IN ('ketum', 'waketum', 'sekjen', 'sekum', 'bendum', 'kabid', 'kakom')
  )
  WITH CHECK (
    public.is_system_admin()
    AND base_role IN ('ketum', 'waketum', 'sekjen', 'sekum', 'bendum', 'kabid', 'kakom')
    AND public.no_bendum_sekum_conflict(user_id, cabinet_id, base_role, status)
  );

CREATE POLICY cabinet_assignments_update_kakom_staff
  ON public.cabinet_assignments FOR UPDATE
  TO authenticated
  USING (
    cabinet_id = public.active_cabinet_id()
    AND base_role = 'staff'
    AND compartment_id IS NOT NULL
    AND public.is_kakom_of_compartment(compartment_id)
  )
  WITH CHECK (
    cabinet_id = public.active_cabinet_id()
    AND base_role = 'staff'
    AND compartment_id IS NOT NULL
    AND public.is_kakom_of_compartment(compartment_id)
  );

CREATE POLICY cabinet_assignments_delete_admin
  ON public.cabinet_assignments FOR DELETE
  TO authenticated
  USING (public.is_system_admin());

CREATE POLICY cabinet_service_assignments_select_active
  ON public.cabinet_service_assignments FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY cabinet_service_assignments_manage_admin
  ON public.cabinet_service_assignments FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY cabinet_policies_select_active
  ON public.cabinet_policies FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY cabinet_policies_manage_admin
  ON public.cabinet_policies FOR ALL
  TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

-- ============================================================================
-- 5. RLS POLICIES — GRUP C (WORKSPACE PROKER 360 & PLENO)
-- ============================================================================

CREATE POLICY projects_select_authorized
  ON public.projects FOR SELECT
  TO anon, authenticated
  USING (
    publication_status = 'published'
    OR public.is_cabinet_member()
    OR public.manages_project(id)
  );

CREATE POLICY projects_insert_kakom
  ON public.projects FOR INSERT
  TO authenticated
  WITH CHECK (
    cabinet_id = public.active_cabinet_id()
    AND public.is_kakom_of_compartment(compartment_id)
  );

CREATE POLICY projects_update_managers
  ON public.projects FOR UPDATE
  TO authenticated
  USING (
    public.can_mutate_project(id)
    AND operational_status <> 'archived'
  )
  WITH CHECK (
    public.can_mutate_project(id)
    AND operational_status <> 'archived'
    AND public.can_update_project_immutable_fields(
      id,
      cabinet_id,
      field_id,
      compartment_id,
      created_by,
      closed_by,
      closed_at
    )
  );

CREATE POLICY projects_delete_kakom_draft
  ON public.projects FOR DELETE
  TO authenticated
  USING (
    public.is_kakom_of_compartment(compartment_id)
    AND operational_status = 'draft'
  );

CREATE POLICY project_managers_select_authorized
  ON public.project_managers FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_cabinet_member()
    OR public.manages_project(project_id)
  );

CREATE POLICY project_managers_insert_kakom
  ON public.project_managers FOR INSERT
  TO authenticated
  WITH CHECK (public.can_kakom_mutate_project(project_id));

CREATE POLICY project_managers_update_kakom
  ON public.project_managers FOR UPDATE
  TO authenticated
  USING (public.can_kakom_mutate_project(project_id))
  WITH CHECK (public.can_kakom_mutate_project(project_id));

CREATE POLICY project_managers_delete_kakom
  ON public.project_managers FOR DELETE
  TO authenticated
  USING (public.can_kakom_mutate_project(project_id));

CREATE POLICY project_roster_select_authorized
  ON public.project_roster FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_cabinet_member()
    OR public.manages_project(project_id)
  );

CREATE POLICY project_roster_insert_manager
  ON public.project_roster FOR INSERT
  TO authenticated
  WITH CHECK (public.can_mutate_project(project_id));

CREATE POLICY project_roster_update_manager
  ON public.project_roster FOR UPDATE
  TO authenticated
  USING (public.can_mutate_project(project_id))
  WITH CHECK (public.can_mutate_project(project_id));

CREATE POLICY project_roster_delete_manager
  ON public.project_roster FOR DELETE
  TO authenticated
  USING (public.can_mutate_project(project_id));

CREATE POLICY project_progress_notes_select_authorized
  ON public.project_progress_notes FOR SELECT
  TO authenticated
  USING (
    public.is_cabinet_member()
    OR public.manages_project(project_id)
  );

CREATE POLICY project_progress_notes_insert_manager
  ON public.project_progress_notes FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND public.can_mutate_project(project_id)
  );

CREATE POLICY project_progress_notes_update_author
  ON public.project_progress_notes FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid() AND public.can_mutate_project(project_id))
  WITH CHECK (author_id = auth.uid() AND public.can_mutate_project(project_id));

CREATE POLICY project_progress_notes_delete_author
  ON public.project_progress_notes FOR DELETE
  TO authenticated
  USING (author_id = auth.uid() AND public.can_mutate_project(project_id));

CREATE POLICY project_tasks_select_authorized
  ON public.project_tasks FOR SELECT
  TO authenticated
  USING (
    public.is_cabinet_member()
    OR public.manages_project(project_id)
  );

CREATE POLICY project_tasks_insert_manager
  ON public.project_tasks FOR INSERT
  TO authenticated
  WITH CHECK (public.can_mutate_project(project_id));

CREATE POLICY project_tasks_update_manager
  ON public.project_tasks FOR UPDATE
  TO authenticated
  USING (public.can_mutate_project(project_id))
  WITH CHECK (public.can_mutate_project(project_id));

CREATE POLICY project_tasks_delete_manager
  ON public.project_tasks FOR DELETE
  TO authenticated
  USING (public.can_mutate_project(project_id));

CREATE POLICY pleno_notes_select_cabinet
  ON public.pleno_notes FOR SELECT
  TO authenticated
  USING (public.is_cabinet_member());

CREATE POLICY pleno_notes_manage_unit
  ON public.pleno_notes FOR ALL
  TO authenticated
  USING (public.is_member_of_compartment(compartment_id))
  WITH CHECK (public.is_member_of_compartment(compartment_id));

-- ============================================================================
-- 6. RLS POLICIES — GRUP D (KALENDER, EVENT, TICKETING & PRESENSI)
-- ============================================================================

CREATE POLICY calendar_events_select_authorized
  ON public.calendar_events FOR SELECT
  TO anon, authenticated
  USING (
    visibility = 'public'
    OR public.is_cabinet_member()
    OR (project_id IS NOT NULL AND public.manages_project(project_id))
  );

CREATE POLICY calendar_events_insert_authorized
  ON public.calendar_events FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND (
      public.is_cabinet_member()
      OR (project_id IS NOT NULL AND public.manages_project(project_id))
    )
  );

CREATE POLICY calendar_events_update_authorized
  ON public.calendar_events FOR UPDATE
  TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (compartment_id IS NOT NULL AND public.is_kakom_of_compartment(compartment_id))
  )
  WITH CHECK (
    owner_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (compartment_id IS NOT NULL AND public.is_kakom_of_compartment(compartment_id))
  );

CREATE POLICY calendar_events_delete_authorized
  ON public.calendar_events FOR DELETE
  TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (compartment_id IS NOT NULL AND public.is_kakom_of_compartment(compartment_id))
  );

CREATE POLICY events_select_authorized
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (
    (visibility = 'public' AND status IN ('published', 'ongoing', 'completed'))
    OR public.is_cabinet_member()
    OR (project_id IS NOT NULL AND public.manages_project(project_id))
  );

CREATE POLICY events_insert_authorized
  ON public.events FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_top_management()
    OR (project_id IS NULL AND public.has_active_role(ARRAY['kakom']::public.base_role_enum[]))
    OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
  );

CREATE POLICY events_update_authorized
  ON public.events FOR UPDATE
  TO authenticated
  USING (
    lead_organizer_user_id = auth.uid()
    OR public.is_top_management()
    OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
  )
  WITH CHECK (
    lead_organizer_user_id = auth.uid()
    OR public.is_top_management()
    OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
  );

CREATE POLICY events_delete_authorized
  ON public.events FOR DELETE
  TO authenticated
  USING (
    status = 'draft'
    AND (
      lead_organizer_user_id = auth.uid()
      OR public.is_top_management()
      OR (project_id IS NOT NULL AND public.can_mutate_project(project_id))
    )
  );

CREATE POLICY event_ticket_types_select_authorized
  ON public.event_ticket_types FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.events e
      WHERE e.id = event_id
        AND (
          (e.visibility = 'public' AND e.status IN ('published', 'ongoing', 'completed') AND event_ticket_types.status <> 'draft')
          OR public.is_cabinet_member()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
        )
    )
  );

CREATE POLICY event_ticket_types_manage_organizer
  ON public.event_ticket_types FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.events e
      WHERE e.id = event_id
        AND (
          e.lead_organizer_user_id = auth.uid()
          OR public.is_top_management()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.events e
      WHERE e.id = event_id
        AND (
          e.lead_organizer_user_id = auth.uid()
          OR public.is_top_management()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
        )
    )
  );

CREATE POLICY ticket_reservations_select_authorized
  ON public.ticket_reservations FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (
      NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
      AND (
        public.has_active_role(ARRAY['ketum', 'waketum', 'sekjen', 'sekum']::public.base_role_enum[])
        OR EXISTS (
          SELECT 1
          FROM public.events e
          WHERE e.id = event_id
            AND (
              e.lead_organizer_user_id = auth.uid()
              OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
            )
        )
      )
    )
  );

-- Note: Reservations are created atomically via public.reserve_event_ticket() RPC.
-- Ticket payment verification is performed by event panitia/kakom, strictly excluding Bendum.
CREATE POLICY ticket_reservations_update_organizer
  ON public.ticket_reservations FOR UPDATE
  TO authenticated
  USING (
    NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1
      FROM public.events e
      WHERE e.id = event_id
        AND (
          e.lead_organizer_user_id = auth.uid()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
        )
    )
  )
  WITH CHECK (
    NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1
      FROM public.events e
      WHERE e.id = event_id
        AND (
          e.lead_organizer_user_id = auth.uid()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
        )
    )
  );

CREATE POLICY issued_tickets_select_authorized
  ON public.issued_tickets FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.ticket_reservations tr
      WHERE tr.id = reservation_id
        AND tr.user_id = auth.uid()
    )
    OR (
      NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
      AND (
        public.has_active_role(ARRAY['ketum', 'waketum', 'sekjen', 'sekum']::public.base_role_enum[])
        OR EXISTS (
          SELECT 1
          FROM public.events e
          WHERE e.id = event_id
            AND (
              e.lead_organizer_user_id = auth.uid()
              OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
            )
        )
      )
    )
  );

CREATE POLICY issued_tickets_insert_organizer
  ON public.issued_tickets FOR INSERT
  TO authenticated
  WITH CHECK (
    NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1
      FROM public.events e
      WHERE e.id = event_id
        AND (
          e.lead_organizer_user_id = auth.uid()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
        )
    )
  );

CREATE POLICY issued_tickets_update_checkin_staff
  ON public.issued_tickets FOR UPDATE
  TO authenticated
  USING (
    NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND (
      public.has_active_role(ARRAY['kakom', 'staff']::public.base_role_enum[])
      OR EXISTS (
        SELECT 1
        FROM public.events e
        WHERE e.id = event_id
          AND (
            e.lead_organizer_user_id = auth.uid()
            OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
          )
      )
    )
  )
  WITH CHECK (
    NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND (
      public.has_active_role(ARRAY['kakom', 'staff']::public.base_role_enum[])
      OR EXISTS (
        SELECT 1
        FROM public.events e
        WHERE e.id = event_id
          AND (
            e.lead_organizer_user_id = auth.uid()
            OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
          )
      )
    )
  );

CREATE POLICY ticket_delivery_logs_select_authorized
  ON public.ticket_delivery_logs FOR SELECT
  TO authenticated
  USING (
    public.is_cabinet_member()
    OR EXISTS (
      SELECT 1
      FROM public.issued_tickets it
      JOIN public.events e ON e.id = it.event_id
      WHERE it.id = ticket_id
        AND (
          e.lead_organizer_user_id = auth.uid()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
        )
    )
  );

CREATE POLICY ticket_delivery_logs_insert_organizer
  ON public.ticket_delivery_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.issued_tickets it
      JOIN public.events e ON e.id = it.event_id
      WHERE it.id = ticket_id
        AND (
          e.lead_organizer_user_id = auth.uid()
          OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
          OR public.has_active_role(ARRAY['kakom', 'staff']::public.base_role_enum[])
        )
    )
  );

-- public_ticket_otps: RLS is ENABLED above with intentionally ZERO anon/authenticated
-- policies so OTP hashes can only be created/verified by server-side service_role routes.

-- ============================================================================
-- 7. RLS POLICIES — GRUP E (PERSURATAN, KEUANGAN, DOKUMEN & LPJ)
-- ============================================================================

CREATE POLICY correspondence_requests_select_authorized
  ON public.correspondence_requests FOR SELECT
  TO authenticated
  USING (
    submitter_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_access_project(project_id))
  );

CREATE POLICY correspondence_requests_insert_submitter
  ON public.correspondence_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    submitter_user_id = auth.uid()
    AND status IN ('draft', 'submitted')
    AND (
      public.has_active_role(ARRAY['sekum', 'kabid', 'kakom', 'staff']::public.base_role_enum[])
      OR (project_id IS NOT NULL AND public.manages_project(project_id))
    )
  );

CREATE POLICY correspondence_requests_update_submitter
  ON public.correspondence_requests FOR UPDATE
  TO authenticated
  USING (
    submitter_user_id = auth.uid()
    AND status IN ('draft', 'revision_needed')
  )
  WITH CHECK (
    submitter_user_id = auth.uid()
    AND status IN ('draft', 'submitted')
  );

CREATE POLICY correspondence_requests_update_sekum
  ON public.correspondence_requests FOR UPDATE
  TO authenticated
  USING (
    public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    AND submitter_user_id <> auth.uid()
  )
  WITH CHECK (
    public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    AND submitter_user_id <> auth.uid()
  );

CREATE POLICY correspondence_requests_delete_draft
  ON public.correspondence_requests FOR DELETE
  TO authenticated
  USING (submitter_user_id = auth.uid() AND status = 'draft');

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
        )
    )
  );

CREATE POLICY correspondence_checklists_manage_sekum
  ON public.correspondence_checklists FOR ALL
  TO authenticated
  USING (public.has_active_role(ARRAY['sekum']::public.base_role_enum[]))
  WITH CHECK (public.has_active_role(ARRAY['sekum']::public.base_role_enum[]));

CREATE POLICY correspondence_checklists_manage_submitter
  ON public.correspondence_checklists FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.correspondence_requests cr
      WHERE cr.id = correspondence_id
        AND cr.submitter_user_id = auth.uid()
        AND cr.status IN ('draft', 'revision_needed')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.correspondence_requests cr
      WHERE cr.id = correspondence_id
        AND cr.submitter_user_id = auth.uid()
        AND cr.status IN ('draft', 'revision_needed')
    )
  );

CREATE POLICY fund_requests_select_authorized
  ON public.fund_requests FOR SELECT
  TO authenticated
  USING (
    submitter_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['bendum', 'sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_access_project(project_id))
  );

CREATE POLICY fund_requests_insert_submitter
  ON public.fund_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    submitter_user_id = auth.uid()
    AND status IN ('draft', 'submitted')
    AND (
      public.has_active_role(ARRAY['bendum', 'kakom', 'staff']::public.base_role_enum[])
      OR (project_id IS NOT NULL AND public.manages_project(project_id))
    )
  );

CREATE POLICY fund_requests_update_submitter
  ON public.fund_requests FOR UPDATE
  TO authenticated
  USING (
    submitter_user_id = auth.uid()
    AND status IN ('draft', 'revision_needed')
  )
  WITH CHECK (
    submitter_user_id = auth.uid()
    AND status IN ('draft', 'submitted')
  );

CREATE POLICY fund_requests_update_bendum
  ON public.fund_requests FOR UPDATE
  TO authenticated
  USING (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND submitter_user_id <> auth.uid()
  )
  WITH CHECK (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND submitter_user_id <> auth.uid()
  );

CREATE POLICY fund_requests_delete_draft
  ON public.fund_requests FOR DELETE
  TO authenticated
  USING (submitter_user_id = auth.uid() AND status = 'draft');

CREATE POLICY fund_request_items_select_authorized
  ON public.fund_request_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND (
          fr.submitter_user_id = auth.uid()
          OR public.is_top_management()
          OR public.has_active_role(ARRAY['bendum', 'sekum']::public.base_role_enum[])
          OR (fr.project_id IS NOT NULL AND public.can_access_project(fr.project_id))
        )
    )
  );

CREATE POLICY fund_request_items_manage_submitter
  ON public.fund_request_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND fr.submitter_user_id = auth.uid()
        AND fr.status IN ('draft', 'revision_needed')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND fr.submitter_user_id = auth.uid()
        AND fr.status IN ('draft', 'revision_needed')
    )
  );

CREATE POLICY fund_disbursement_tranches_select_authorized
  ON public.fund_disbursement_tranches FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND (
          fr.submitter_user_id = auth.uid()
          OR public.is_top_management()
          OR public.has_active_role(ARRAY['bendum', 'sekum']::public.base_role_enum[])
          OR (fr.project_id IS NOT NULL AND public.can_access_project(fr.project_id))
        )
    )
  );

CREATE POLICY fund_disbursement_tranches_insert_bendum
  ON public.fund_disbursement_tranches FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND fr.submitter_user_id <> auth.uid()
    )
  );

CREATE POLICY fund_disbursement_tranches_update_bendum
  ON public.fund_disbursement_tranches FOR UPDATE
  TO authenticated
  USING (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND fr.submitter_user_id <> auth.uid()
    )
  )
  WITH CHECK (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND fr.submitter_user_id <> auth.uid()
    )
  );

CREATE POLICY fund_disbursement_tranches_confirm_recipient
  ON public.fund_disbursement_tranches FOR UPDATE
  TO authenticated
  USING (
    disbursement_status = 'transferred'
    AND EXISTS (
      SELECT 1
      FROM public.fund_requests fr
      WHERE fr.id = fund_request_id
        AND (
          fr.submitter_user_id = auth.uid()
          OR (fr.project_id IS NOT NULL AND public.manages_project(fr.project_id))
        )
    )
  )
  WITH CHECK (disbursement_status IN ('confirmed', 'disputed'));

CREATE POLICY finance_transactions_select_authorized
  ON public.finance_transactions FOR SELECT
  TO authenticated
  USING (
    recorded_by = auth.uid()
    OR public.has_active_role(ARRAY['bendum', 'ketum', 'waketum', 'sekjen', 'sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.can_access_project(project_id))
  );

CREATE POLICY finance_transactions_insert_bendum
  ON public.finance_transactions FOR INSERT
  TO authenticated
  WITH CHECK (public.has_active_role(ARRAY['bendum']::public.base_role_enum[]));

CREATE POLICY finance_transactions_insert_internal_deposit
  ON public.finance_transactions FOR INSERT
  TO authenticated
  WITH CHECK (
    recorded_by = auth.uid()
    AND type = 'income'
    AND status = 'pending_confirmation'
    AND (
      public.is_cabinet_member()
      OR (project_id IS NOT NULL AND public.manages_project(project_id))
    )
  );

CREATE POLICY finance_transactions_update_bendum
  ON public.finance_transactions FOR UPDATE
  TO authenticated
  USING (public.has_active_role(ARRAY['bendum']::public.base_role_enum[]))
  WITH CHECK (public.has_active_role(ARRAY['bendum']::public.base_role_enum[]));

CREATE POLICY finance_transactions_update_own_draft
  ON public.finance_transactions FOR UPDATE
  TO authenticated
  USING (recorded_by = auth.uid() AND status = 'draft')
  WITH CHECK (recorded_by = auth.uid() AND status IN ('draft', 'pending_confirmation'));

CREATE POLICY finance_transactions_delete_bendum_draft
  ON public.finance_transactions FOR DELETE
  TO authenticated
  USING (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND status = 'draft'
  );

CREATE POLICY documents_select_authorized
  ON public.documents FOR SELECT
  TO authenticated
  USING (
    public.is_cabinet_member()
    OR (project_id IS NOT NULL AND public.manages_project(project_id))
  );

CREATE POLICY documents_insert_authorized
  ON public.documents FOR INSERT
  TO authenticated
  WITH CHECK (
    uploader_user_id = auth.uid()
    AND (
      public.is_cabinet_member()
      OR (project_id IS NOT NULL AND public.manages_project(project_id))
    )
  );

CREATE POLICY documents_update_authorized
  ON public.documents FOR UPDATE
  TO authenticated
  USING (
    uploader_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.manages_project(project_id))
  )
  WITH CHECK (
    uploader_user_id = auth.uid()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
    OR (project_id IS NOT NULL AND public.manages_project(project_id))
  );

CREATE POLICY documents_delete_draft
  ON public.documents FOR DELETE
  TO authenticated
  USING (uploader_user_id = auth.uid() AND status = 'draft');

CREATE POLICY document_versions_select_authorized
  ON public.document_versions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE d.id = document_id
        AND (
          public.is_cabinet_member()
          OR (d.project_id IS NOT NULL AND public.manages_project(d.project_id))
        )
    )
  );

CREATE POLICY document_versions_insert_authorized
  ON public.document_versions FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE d.id = document_id
        AND (
          d.uploader_user_id = auth.uid()
          OR public.is_top_management()
          OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
          OR (d.project_id IS NOT NULL AND public.manages_project(d.project_id))
        )
    )
  );

CREATE POLICY lpj_reports_select_authorized
  ON public.lpj_reports FOR SELECT
  TO authenticated
  USING (
    public.can_access_project(project_id)
    OR public.is_cabinet_member()
  );

CREATE POLICY lpj_reports_insert_manager
  ON public.lpj_reports FOR INSERT
  TO authenticated
  WITH CHECK (
    submitter_user_id = auth.uid()
    AND public.can_mutate_project(project_id)
    AND status IN ('draft', 'submitted')
  );

CREATE POLICY lpj_reports_update_submitter
  ON public.lpj_reports FOR UPDATE
  TO authenticated
  USING (
    public.can_mutate_project(project_id)
    AND status IN ('draft', 'revision_needed')
  )
  WITH CHECK (
    public.can_mutate_project(project_id)
    AND status IN ('draft', 'submitted')
  );

CREATE POLICY lpj_reports_update_reviewer
  ON public.lpj_reports FOR UPDATE
  TO authenticated
  USING (
    public.can_review_lpj()
    AND public.is_project_mutable(project_id)
    AND submitter_user_id <> auth.uid()
  )
  WITH CHECK (
    public.can_review_lpj()
    AND public.is_project_mutable(project_id)
    AND submitter_user_id <> auth.uid()
  );

-- ============================================================================
-- 8. RLS POLICIES — GRUP F & MEDPART (7 LAYANAN KHUSUS, CMS & AUDIT)
-- ============================================================================

CREATE POLICY medpart_packages_select_authorized
  ON public.medpart_packages FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR public.owns_special_service('medpart')
    OR public.is_top_management()
  );

CREATE POLICY medpart_packages_manage_service
  ON public.medpart_packages FOR ALL
  TO authenticated
  USING (public.owns_special_service('medpart'))
  WITH CHECK (public.owns_special_service('medpart'));

CREATE POLICY medpart_submissions_select_authorized
  ON public.medpart_submissions FOR SELECT
  TO authenticated
  USING (
    public.owns_special_service('medpart')
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
  );

CREATE POLICY medpart_submissions_insert_public
  ON public.medpart_submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'submitted'
    AND reviewer_user_id IS NULL
  );

CREATE POLICY medpart_submissions_update_service
  ON public.medpart_submissions FOR UPDATE
  TO authenticated
  USING (public.owns_special_service('medpart'))
  WITH CHECK (public.owns_special_service('medpart'));

CREATE POLICY medpart_submissions_delete_service
  ON public.medpart_submissions FOR DELETE
  TO authenticated
  USING (public.owns_special_service('medpart'));

CREATE POLICY cadre_businesses_select_authorized
  ON public.cadre_businesses FOR SELECT
  TO anon, authenticated
  USING (
    (publication_status = 'published' AND review_status = 'approved')
    OR owner_user_id = auth.uid()
    OR public.owns_special_service('businesses')
    OR public.is_top_management()
  );

CREATE POLICY cadre_businesses_insert_verified_cadre
  ON public.cadre_businesses FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND public.is_active_user()
    AND review_status IN ('draft', 'in_review')
    AND publication_status IN ('unpublished', 'draft')
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.cadre_status = 'verified'
    )
  );

CREATE POLICY cadre_businesses_update_owner
  ON public.cadre_businesses FOR UPDATE
  TO authenticated
  USING (
    owner_user_id = auth.uid()
    AND review_status IN ('draft', 'revision_needed')
  )
  WITH CHECK (
    owner_user_id = auth.uid()
    AND review_status IN ('draft', 'in_review')
    AND publication_status IN ('unpublished', 'draft')
  );

CREATE POLICY cadre_businesses_update_curator
  ON public.cadre_businesses FOR UPDATE
  TO authenticated
  USING (
    public.owns_special_service('businesses')
    AND owner_user_id <> auth.uid()
  )
  WITH CHECK (
    public.owns_special_service('businesses')
    AND owner_user_id <> auth.uid()
  );

CREATE POLICY cadre_businesses_delete_owner_or_curator
  ON public.cadre_businesses FOR DELETE
  TO authenticated
  USING (
    (owner_user_id = auth.uid() AND review_status = 'draft')
    OR public.owns_special_service('businesses')
  );

-- company_partners: NO anon public read; NEVER grant is_system_admin() bypass
CREATE POLICY company_partners_select_internal
  ON public.company_partners FOR SELECT
  TO authenticated
  USING (
    public.owns_special_service('companies')
    OR public.is_cabinet_member()
    OR public.is_active_project_manager()
  );

CREATE POLICY company_partners_insert_service
  ON public.company_partners FOR INSERT
  TO authenticated
  WITH CHECK (public.owns_special_service('companies'));

CREATE POLICY company_partners_update_service
  ON public.company_partners FOR UPDATE
  TO authenticated
  USING (public.owns_special_service('companies'))
  WITH CHECK (public.owns_special_service('companies'));

CREATE POLICY company_partners_delete_service
  ON public.company_partners FOR DELETE
  TO authenticated
  USING (public.owns_special_service('companies'));

CREATE POLICY partnership_histories_select_internal
  ON public.partnership_histories FOR SELECT
  TO authenticated
  USING (
    public.owns_special_service('companies')
    OR public.is_top_management()
    OR (project_id IS NOT NULL AND public.can_access_project(project_id))
  );

CREATE POLICY partnership_histories_manage_service
  ON public.partnership_histories FOR ALL
  TO authenticated
  USING (public.owns_special_service('companies'))
  WITH CHECK (public.owns_special_service('companies'));

CREATE POLICY articles_select_authorized
  ON public.articles FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    OR public.owns_special_service('articles')
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
  );

CREATE POLICY articles_manage_service
  ON public.articles FOR ALL
  TO authenticated
  USING (public.owns_special_service('articles'))
  WITH CHECK (public.owns_special_service('articles'));

CREATE POLICY achievements_select_authorized
  ON public.achievements FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    OR public.owns_special_service('achievements')
    OR public.owns_special_service('cadres')
    OR public.is_top_management()
    OR public.is_achievement_recipient(id)
  );

CREATE POLICY achievements_manage_service
  ON public.achievements FOR ALL
  TO authenticated
  USING (public.owns_special_service('achievements'))
  WITH CHECK (public.owns_special_service('achievements'));

CREATE POLICY achievement_cadres_select_authorized
  ON public.achievement_cadres FOR SELECT
  TO anon, authenticated
  USING (
    profile_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.achievements a
      WHERE a.id = achievement_id
        AND (
          a.status = 'published'
          OR public.owns_special_service('achievements')
          OR public.owns_special_service('cadres')
          OR public.is_top_management()
        )
    )
  );

CREATE POLICY achievement_cadres_manage_service
  ON public.achievement_cadres FOR ALL
  TO authenticated
  USING (public.owns_special_service('achievements'))
  WITH CHECK (public.owns_special_service('achievements'));

-- feedback_submissions: Public INSERT only; NO public SELECT; NEVER is_system_admin()
CREATE POLICY feedback_submissions_insert_public
  ON public.feedback_submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'submitted'
    AND handled_by IS NULL
    AND routed_compartment_id IS NULL
  );

CREATE POLICY feedback_submissions_select_authorized
  ON public.feedback_submissions FOR SELECT
  TO authenticated
  USING (
    public.owns_special_service('feedback')
    OR public.has_active_role(ARRAY['ketum', 'waketum', 'sekjen', 'sekum']::public.base_role_enum[])
  );

CREATE POLICY feedback_submissions_update_authorized
  ON public.feedback_submissions FOR UPDATE
  TO authenticated
  USING (public.owns_special_service('feedback'))
  WITH CHECK (public.owns_special_service('feedback'));

CREATE POLICY cms_site_settings_select_public
  ON public.cms_site_settings FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY cms_site_settings_manage_authorized
  ON public.cms_site_settings FOR ALL
  TO authenticated
  USING (public.is_system_admin() OR public.owns_special_service('articles'))
  WITH CHECK (public.is_system_admin() OR public.owns_special_service('articles'));

CREATE POLICY media_assets_select_public
  ON public.media_assets FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY media_assets_manage_authorized
  ON public.media_assets FOR ALL
  TO authenticated
  USING (
    public.owns_special_service('articles')
    OR public.owns_special_service('medpart')
    OR public.is_system_admin()
  )
  WITH CHECK (
    public.owns_special_service('articles')
    OR public.owns_special_service('medpart')
    OR public.is_system_admin()
  );

CREATE POLICY notifications_select_self
  ON public.notifications FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR (user_id IS NULL AND public.is_active_user())
  );

CREATE POLICY notifications_insert_authorized
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (public.is_cabinet_member() OR public.is_system_admin());

CREATE POLICY notifications_update_self
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY notifications_delete_self
  ON public.notifications FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY activity_logs_select_authorized
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (
    public.is_cabinet_member()
    OR (project_id IS NOT NULL AND public.manages_project(project_id))
  );

CREATE POLICY activity_logs_insert_active
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user());

-- audit_logs: strictly append-only (SELECT only for is_system_admin(); service_role inserts)
CREATE POLICY audit_logs_select_admin
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_system_admin());
