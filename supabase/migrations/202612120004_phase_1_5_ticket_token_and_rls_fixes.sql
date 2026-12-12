-- ============================================================================
-- HIPMI CENTRAL — Migration 0004: Phase 1.5 Ticket Token & Delivery Log RLS Fix
-- PostgreSQL 15+ / Supabase compatible
-- ============================================================================

-- ============================================================================
-- 1. TIGHTEN ticket_delivery_logs SELECT RLS (EXCLUDE BENDUM & UNRELATED STAFF)
-- ============================================================================

DROP POLICY IF EXISTS ticket_delivery_logs_select_authorized ON public.ticket_delivery_logs;

CREATE POLICY ticket_delivery_logs_select_authorized
  ON public.ticket_delivery_logs FOR SELECT
  TO authenticated
  USING (
    NOT public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    AND (
      public.has_active_role(ARRAY['ketum', 'waketum', 'sekjen', 'sekum']::public.base_role_enum[])
      OR EXISTS (
        SELECT 1
        FROM public.issued_tickets it
        JOIN public.events e ON e.id = it.event_id
        WHERE it.id = ticket_delivery_logs.ticket_id
          AND (
            e.lead_organizer_user_id = auth.uid()
            OR (e.project_id IS NOT NULL AND public.manages_project(e.project_id))
          )
      )
    )
  );

-- ============================================================================
-- 2. UPDATE reserve_event_ticket FREE TICKET TOKEN TO EVENT-BOUND FORMAT
--    Format: EVT-<EVENT6>-<RAND12>
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reserve_event_ticket(
  p_event_id uuid,
  p_ticket_type_id uuid,
  p_user_id uuid,
  p_participant_name text,
  p_participant_nim text,
  p_participant_email text,
  p_participant_phone text,
  p_participant_faculty text DEFAULT '',
  p_participant_study_program text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tt public.event_ticket_types%ROWTYPE;
  v_event public.events%ROWTYPE;
  v_ttl_sec integer := 180;
  v_clean_name text;
  v_clean_nim text;
  v_clean_email text;
  v_clean_phone text;
  v_expired_type_count integer := 0;
  v_stale_nim record;
  v_is_service_role boolean := false;
  v_is_free boolean;
  v_reservation_id uuid;
  v_ticket_id uuid;
  v_ticket_token text;
  v_expires_at timestamptz;
BEGIN
  v_clean_name := btrim(COALESCE(p_participant_name, ''));
  v_clean_nim := btrim(COALESCE(p_participant_nim, ''));
  v_clean_email := lower(btrim(COALESCE(p_participant_email, '')));
  v_clean_phone := btrim(COALESCE(p_participant_phone, ''));
  v_is_service_role := (COALESCE(auth.role(), '') = 'service_role' OR current_user = 'service_role');

  IF v_clean_name = '' OR v_clean_nim = '' OR v_clean_email = '' OR v_clean_phone = '' THEN
    RAISE EXCEPTION 'Participant name, NIM, email, and phone are required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF NOT v_is_service_role THEN
    IF auth.uid() IS NULL AND p_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'Unauthenticated caller cannot attach a reservation to a user profile'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF auth.uid() IS NOT NULL AND p_user_id IS NOT NULL AND auth.uid() <> p_user_id THEN
      RAISE EXCEPTION 'User ID mismatch with authenticated session'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  -- Lock the event and all its ticket tiers in deterministic ID order BEFORE touching ticket_reservations
  SELECT *
  INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_event.visibility = 'internal' AND NOT v_is_service_role THEN
    IF NOT (
      public.is_cabinet_member()
      OR (v_event.project_id IS NOT NULL AND public.manages_project(v_event.project_id))
    ) THEN
      RAISE EXCEPTION 'Internal event is not open to public registration'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF v_event.status NOT IN ('published', 'ongoing') THEN
    RAISE EXCEPTION 'Event is not open for ticket registration (status: %)', v_event.status
      USING ERRCODE = 'check_violation';
  END IF;

  PERFORM 1
  FROM public.event_ticket_types
  WHERE event_id = p_event_id
  ORDER BY id
  FOR UPDATE;

  SELECT *
  INTO v_tt
  FROM public.event_ticket_types
  WHERE id = p_ticket_type_id
    AND event_id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket type not found for this event' USING ERRCODE = 'no_data_found';
  END IF;

  -- Reclaim any stale unpaid reservations on this ticket tier while holding the lock
  WITH expired_for_type AS (
    UPDATE public.ticket_reservations
    SET registration_status = 'expired',
        payment_status = CASE WHEN payment_status = 'unpaid' THEN 'expired' ELSE payment_status END,
        updated_at = now()
    WHERE ticket_type_id = p_ticket_type_id
      AND registration_status = 'reserved'
      AND reservation_expires_at <= now()
    RETURNING id
  )
  SELECT count(*)::integer INTO v_expired_type_count FROM expired_for_type;

  IF v_expired_type_count > 0 THEN
    UPDATE public.event_ticket_types
    SET quota_reserved = GREATEST(0, quota_reserved - v_expired_type_count),
        status = CASE
          WHEN status = 'sold_out'
            AND (GREATEST(0, quota_reserved - v_expired_type_count) + quota_sold) < quota_total
            AND now() <= sales_end
          THEN 'open'
          ELSE status
        END,
        updated_at = now()
    WHERE id = p_ticket_type_id
    RETURNING * INTO v_tt;
  END IF;

  -- Also reclaim any expired reservation for this same NIM on other tiers of the same event
  -- (all event_ticket_types for p_event_id are already locked above in ORDER BY id)
  FOR v_stale_nim IN
    SELECT tr.id, tr.ticket_type_id
    FROM public.ticket_reservations tr
    WHERE tr.event_id = p_event_id
      AND lower(tr.participant_nim) = lower(v_clean_nim)
      AND tr.registration_status = 'reserved'
      AND tr.reservation_expires_at <= now()
    ORDER BY tr.id
    FOR UPDATE OF tr
  LOOP
    UPDATE public.ticket_reservations
    SET registration_status = 'expired',
        payment_status = CASE WHEN payment_status = 'unpaid' THEN 'expired' ELSE payment_status END,
        updated_at = now()
    WHERE id = v_stale_nim.id;

    UPDATE public.event_ticket_types
    SET quota_reserved = GREATEST(0, quota_reserved - 1),
        status = CASE
          WHEN status = 'sold_out'
            AND (GREATEST(0, quota_reserved - 1) + quota_sold) < quota_total
            AND now() <= sales_end
          THEN 'open'
          ELSE status
        END,
        updated_at = now()
    WHERE id = v_stale_nim.ticket_type_id;

    IF v_stale_nim.ticket_type_id = p_ticket_type_id THEN
      SELECT * INTO v_tt FROM public.event_ticket_types WHERE id = p_ticket_type_id;
    END IF;
  END LOOP;

  IF v_tt.status <> 'open' THEN
    RAISE EXCEPTION 'Ticket sales are not open (status: %)', v_tt.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF now() < v_tt.sales_start OR now() > v_tt.sales_end THEN
    RAISE EXCEPTION 'Ticket sales window is closed'
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.ticket_reservations
    WHERE event_id = p_event_id
      AND lower(participant_nim) = lower(v_clean_nim)
      AND registration_status NOT IN ('expired', 'cancelled', 'rejected')
  ) THEN
    RAISE EXCEPTION 'NIM % already holds an active ticket or reservation for this event', v_clean_nim
      USING ERRCODE = 'unique_violation';
  END IF;

  IF (v_tt.quota_reserved + v_tt.quota_sold) >= v_tt.quota_total THEN
    RAISE EXCEPTION 'Ticket quota is sold out'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Load reservation TTL from cabinet_policies with 180s fallback
  SELECT COALESCE(cp.ticket_reservation_ttl_sec, 180)
  INTO v_ttl_sec
  FROM public.cabinet_policies cp
  WHERE cp.cabinet_id = v_event.cabinet_id;

  v_ttl_sec := COALESCE(v_ttl_sec, 180);
  v_is_free := (v_tt.price = 0 OR v_event.category = 'gratis');

  IF v_is_free THEN
    v_expires_at := now();
    v_ticket_token := 'EVT-' || upper(substr(replace(p_event_id::text, '-', ''), 1, 6)) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

    INSERT INTO public.ticket_reservations (
      event_id,
      ticket_type_id,
      user_id,
      participant_name,
      participant_nim,
      participant_email,
      participant_phone,
      participant_faculty,
      participant_study_program,
      amount,
      reservation_expires_at,
      payment_status,
      registration_status
    )
    VALUES (
      p_event_id,
      p_ticket_type_id,
      p_user_id,
      v_clean_name,
      v_clean_nim,
      v_clean_email,
      v_clean_phone,
      COALESCE(p_participant_faculty, ''),
      COALESCE(p_participant_study_program, ''),
      0,
      v_expires_at,
      'not_required',
      'issued'
    )
    RETURNING id INTO v_reservation_id;

    INSERT INTO public.issued_tickets (
      reservation_id,
      event_id,
      ticket_type_id,
      ticket_token,
      participant_name,
      participant_nim,
      participant_email
    )
    VALUES (
      v_reservation_id,
      p_event_id,
      p_ticket_type_id,
      v_ticket_token,
      v_clean_name,
      v_clean_nim,
      v_clean_email
    )
    RETURNING id INTO v_ticket_id;

    UPDATE public.event_ticket_types
    SET quota_sold = quota_sold + 1,
        status = CASE WHEN (quota_reserved + quota_sold + 1) >= quota_total THEN 'sold_out' ELSE status END,
        updated_at = now()
    WHERE id = p_ticket_type_id;

    RETURN jsonb_build_object(
      'mode', 'free_issued',
      'reservation_id', v_reservation_id,
      'ticket_id', v_ticket_id,
      'ticket_token', v_ticket_token,
      'payment_status', 'not_required',
      'registration_status', 'issued',
      'amount', 0,
      'expires_at', null
    );
  END IF;

  -- Paid reservation: lock quota for TTL (default 180 seconds)
  v_expires_at := now() + make_interval(secs => v_ttl_sec);

  INSERT INTO public.ticket_reservations (
    event_id,
    ticket_type_id,
    user_id,
    participant_name,
    participant_nim,
    participant_email,
    participant_phone,
    participant_faculty,
    participant_study_program,
    amount,
    reservation_expires_at,
    payment_status,
    registration_status
  )
  VALUES (
    p_event_id,
    p_ticket_type_id,
    p_user_id,
    v_clean_name,
    v_clean_nim,
    v_clean_email,
    v_clean_phone,
    COALESCE(p_participant_faculty, ''),
    COALESCE(p_participant_study_program, ''),
    v_tt.price,
    v_expires_at,
    'unpaid',
    'reserved'
  )
  RETURNING id INTO v_reservation_id;

  UPDATE public.event_ticket_types
  SET quota_reserved = quota_reserved + 1,
      status = CASE WHEN (quota_reserved + 1 + quota_sold) >= quota_total THEN 'sold_out' ELSE status END,
      updated_at = now()
  WHERE id = p_ticket_type_id;

  RETURN jsonb_build_object(
    'mode', 'paid_reserved',
    'reservation_id', v_reservation_id,
    'ticket_id', null,
    'ticket_token', null,
    'payment_status', 'unpaid',
    'registration_status', 'reserved',
    'amount', v_tt.price,
    'ttl_seconds', v_ttl_sec,
    'expires_at', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_event_ticket(uuid, uuid, uuid, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_event_ticket(uuid, uuid, uuid, text, text, text, text, text, text) TO service_role;
