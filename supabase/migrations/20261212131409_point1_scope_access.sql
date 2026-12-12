-- Poin 1: keep role grants tied to the active cabinet and protect private rows
-- even when a client queries PostgREST directly instead of using route handlers.

DROP POLICY IF EXISTS profiles_select_authorized ON public.profiles;
CREATE POLICY profiles_select_authorized ON public.profiles FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR (public.is_active_user() AND
    (public.is_system_admin() OR public.owns_special_service('cadres')))
);

DROP POLICY IF EXISTS cabinet_assignments_select_authorized ON public.cabinet_assignments;
CREATE POLICY cabinet_assignments_select_authorized
  ON public.cabinet_assignments FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_system_admin()
  OR (cabinet_id = public.active_cabinet_id() AND public.is_cabinet_member())
);

CREATE OR REPLACE FUNCTION public.can_access_project(p_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND p_project_id IS NOT NULL
    AND public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.projects pr
      WHERE pr.id = p_project_id
        AND pr.cabinet_id = public.active_cabinet_id()
        AND (
          public.has_active_role(ARRAY['ketum', 'waketum', 'sekjen', 'sekum', 'bendum']::public.base_role_enum[])
          OR public.manages_project(p_project_id)
          OR EXISTS (
            SELECT 1 FROM public.cabinet_assignments ca
            WHERE ca.cabinet_id = pr.cabinet_id
              AND ca.user_id = auth.uid() AND ca.status = 'active'
              AND (
                (ca.base_role = 'kabid' AND ca.field_id = pr.field_id)
                OR (ca.base_role IN ('kakom', 'staff') AND ca.compartment_id = pr.compartment_id)
              )
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_event(p_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.is_active_user()
    AND EXISTS (
      SELECT 1
      FROM public.events e
      LEFT JOIN public.projects pr ON pr.id = e.project_id
      WHERE e.id = p_event_id
        AND e.cabinet_id = public.active_cabinet_id()
        AND (
          public.is_system_admin()
          OR
          public.is_top_management()
          OR (
            (public.has_active_role(ARRAY['kakom']::public.base_role_enum[])
             OR EXISTS (
               SELECT 1 FROM public.project_managers pm
               JOIN public.projects managed ON managed.id = pm.project_id
               WHERE pm.user_id = auth.uid() AND pm.status = 'active'
                 AND managed.cabinet_id = public.active_cabinet_id()
                 AND managed.operational_status <> 'archived'
             ))
            AND (
              e.lead_organizer_user_id = auth.uid()
              OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
              OR (pr.compartment_id IS NOT NULL
                  AND public.is_kakom_of_compartment(pr.compartment_id))
            )
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_scan_event(p_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.is_active_user()
    AND NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND EXISTS (
      SELECT 1 FROM public.events e
      LEFT JOIN public.projects pr ON pr.id = e.project_id
      WHERE e.id = p_event_id
        AND e.cabinet_id = public.active_cabinet_id()
        AND (
          public.can_manage_event(e.id)
          OR (pr.compartment_id IS NOT NULL
              AND public.is_member_of_compartment(pr.compartment_id))
        )
    );
$$;

CREATE POLICY event_update_current_manager
  ON public.events AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.can_manage_event(id))
  WITH CHECK (public.can_manage_event(id));
CREATE POLICY event_delete_current_manager
  ON public.events AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.can_manage_event(id));
CREATE POLICY event_ticket_types_insert_current_manager
  ON public.event_ticket_types AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_event(event_id));
CREATE POLICY event_ticket_types_read_current_scope
  ON public.event_ticket_types AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.events e
    WHERE e.id = event_id
      AND (
        (auth.uid() IS NOT NULL AND e.cabinet_id = public.active_cabinet_id())
        OR (e.visibility = 'public'
            AND e.status IN ('published', 'ongoing', 'completed')
            AND event_ticket_types.status <> 'draft')
      )));
CREATE POLICY event_ticket_types_update_current_manager
  ON public.event_ticket_types AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.can_manage_event(event_id))
  WITH CHECK (public.can_manage_event(event_id));
CREATE POLICY event_ticket_types_delete_current_manager
  ON public.event_ticket_types AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.can_manage_event(event_id));
CREATE POLICY reservation_read_current_event_scope
  ON public.ticket_reservations AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (
      public.is_active_user()
      AND NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
      AND EXISTS (SELECT 1 FROM public.events e
        WHERE e.id = event_id AND e.cabinet_id = public.active_cabinet_id())
      AND (
        public.is_top_management()
        OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
        OR public.can_manage_event(event_id)
      )
    )
  );
CREATE POLICY reservation_update_current_manager
  ON public.ticket_reservations AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.can_manage_event(event_id))
  WITH CHECK (public.can_manage_event(event_id));
CREATE POLICY issued_ticket_read_current_event_scope
  ON public.issued_tickets AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.ticket_reservations tr
      WHERE tr.id = reservation_id AND tr.user_id = auth.uid())
    OR (
      NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
      AND EXISTS (SELECT 1 FROM public.events e
        WHERE e.id = event_id AND e.cabinet_id = public.active_cabinet_id())
      AND (public.is_top_management()
        OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
        OR public.can_manage_event(event_id))
    )
  );
CREATE POLICY issued_ticket_update_current_scanner
  ON public.issued_tickets AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.can_scan_event(event_id))
  WITH CHECK (public.can_scan_event(event_id));
CREATE POLICY ticket_delivery_current_event_scope
  ON public.ticket_delivery_logs AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.issued_tickets it
    WHERE it.id = ticket_id AND public.can_manage_event(it.event_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.issued_tickets it
    WHERE it.id = ticket_id AND public.can_manage_event(it.event_id)));

-- Existing permissive policies still decide who can act. These restrictive
-- policies set the cabinet boundary for every authenticated operation.
CREATE POLICY correspondence_active_cabinet_boundary
  ON public.correspondence_requests AS RESTRICTIVE FOR ALL TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY fund_request_active_cabinet_boundary
  ON public.fund_requests AS RESTRICTIVE FOR ALL TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY finance_transaction_active_cabinet_boundary
  ON public.finance_transactions AS RESTRICTIVE FOR ALL TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY document_active_cabinet_boundary
  ON public.documents AS RESTRICTIVE FOR ALL TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY lpj_active_cabinet_boundary
  ON public.lpj_reports AS RESTRICTIVE FOR ALL TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY pleno_active_cabinet_boundary
  ON public.pleno_notes AS RESTRICTIVE FOR ALL TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());

CREATE POLICY project_read_cabinet_boundary
  ON public.projects AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    cabinet_id = public.active_cabinet_id()
    OR publication_status = 'published'
  );

CREATE POLICY project_manager_cabinet_boundary
  ON public.project_managers AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects pr
      WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id())
  )
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects pr
    WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id()));
CREATE POLICY project_roster_cabinet_boundary
  ON public.project_roster AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects pr
      WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id())
  )
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects pr
    WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id()));
CREATE POLICY project_progress_cabinet_boundary
  ON public.project_progress_notes AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.projects pr
    WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects pr
    WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id()));
CREATE POLICY project_task_cabinet_boundary
  ON public.project_tasks AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.projects pr
    WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects pr
    WHERE pr.id = project_id AND pr.cabinet_id = public.active_cabinet_id()));

CREATE POLICY calendar_read_cabinet_boundary
  ON public.calendar_events AS RESTRICTIVE FOR SELECT TO authenticated
  USING (cabinet_id = public.active_cabinet_id() OR visibility = 'public');
CREATE POLICY calendar_write_cabinet_boundary
  ON public.calendar_events AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY calendar_insert_cabinet_boundary
  ON public.calendar_events AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY calendar_delete_cabinet_boundary
  ON public.calendar_events AS RESTRICTIVE FOR DELETE TO authenticated
  USING (cabinet_id = public.active_cabinet_id());

CREATE POLICY event_read_cabinet_boundary
  ON public.events AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    cabinet_id = public.active_cabinet_id()
    OR (visibility = 'public' AND status IN ('published', 'ongoing', 'completed'))
  );
CREATE POLICY event_write_cabinet_boundary
  ON public.events AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (cabinet_id = public.active_cabinet_id())
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY event_insert_cabinet_boundary
  ON public.events AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (cabinet_id = public.active_cabinet_id());
CREATE POLICY event_delete_cabinet_boundary
  ON public.events AS RESTRICTIVE FOR DELETE TO authenticated
  USING (cabinet_id = public.active_cabinet_id());

CREATE POLICY reservation_cabinet_boundary
  ON public.ticket_reservations AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.cabinet_id = public.active_cabinet_id())
  )
  WITH CHECK (EXISTS (SELECT 1 FROM public.events e
    WHERE e.id = event_id AND e.cabinet_id = public.active_cabinet_id()));
CREATE POLICY issued_ticket_cabinet_boundary
  ON public.issued_tickets AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.ticket_reservations tr
      WHERE tr.id = reservation_id AND tr.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.cabinet_id = public.active_cabinet_id())
  )
  WITH CHECK (EXISTS (SELECT 1 FROM public.events e
    WHERE e.id = event_id AND e.cabinet_id = public.active_cabinet_id()));

-- Atomic request throttling for anonymous write and possession-token endpoints.
CREATE TABLE IF NOT EXISTS public.api_rate_limit_windows (
  key_hash text NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  PRIMARY KEY (key_hash, window_start)
);
CREATE INDEX IF NOT EXISTS idx_api_rate_limit_windows_start
  ON public.api_rate_limit_windows (window_start);
ALTER TABLE public.api_rate_limit_windows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.api_rate_limit_windows FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  v_window_start timestamptz;
  v_allowed boolean;
BEGIN
  IF p_key_hash !~ '^[0-9a-f]{64}$' OR p_limit < 1 OR p_limit > 1000
     OR p_window_seconds < 60 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'Invalid rate limit parameters';
  END IF;
  v_window_start := to_timestamp(
    floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds
  );
  INSERT INTO public.api_rate_limit_windows (key_hash, window_start, request_count)
  VALUES (p_key_hash, v_window_start, 1)
  ON CONFLICT (key_hash, window_start) DO UPDATE
    SET request_count = public.api_rate_limit_windows.request_count + 1
    WHERE public.api_rate_limit_windows.request_count < p_limit
  RETURNING true INTO v_allowed;
  IF random() < 0.01 THEN
    DELETE FROM public.api_rate_limit_windows
    WHERE window_start < now() - interval '2 days';
  END IF;
  RETURN COALESCE(v_allowed, false);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_api_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(text, integer, integer) TO service_role;
