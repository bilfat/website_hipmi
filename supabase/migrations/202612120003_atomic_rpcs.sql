-- ============================================================================
-- HIPMI CENTRAL — Migration 0003: Atomic PostgreSQL RPC Functions
-- PostgreSQL 15+ / Supabase compatible
-- ============================================================================

-- ============================================================================
-- 1. ATOMIC TICKET RESERVATION (FREE INSTANT-ISSUE & PAID 180s LOCK)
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
    v_ticket_token := 'TKT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));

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

-- ============================================================================
-- 2. EXPIRE STALE RESERVATIONS (SAFE CONCURRENT RELEASE OF QUOTA_RESERVED)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.expire_stale_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tt_id uuid;
  v_released_for_type integer;
  v_total_expired integer := 0;
BEGIN
  -- Lock ticket types in deterministic order first (matches reserve_event_ticket lock order)
  FOR v_tt_id IN
    SELECT tt.id
    FROM public.event_ticket_types tt
    WHERE tt.id IN (
      SELECT DISTINCT tr.ticket_type_id
      FROM public.ticket_reservations tr
      WHERE tr.registration_status = 'reserved'
        AND tr.reservation_expires_at <= now()
    )
    ORDER BY tt.id
    FOR UPDATE SKIP LOCKED
  LOOP
    WITH stale AS (
      SELECT id
      FROM public.ticket_reservations
      WHERE ticket_type_id = v_tt_id
        AND registration_status = 'reserved'
        AND reservation_expires_at <= now()
      FOR UPDATE SKIP LOCKED
    ),
    updated_res AS (
      UPDATE public.ticket_reservations tr
      SET registration_status = 'expired',
          payment_status = CASE WHEN tr.payment_status = 'unpaid' THEN 'expired' ELSE tr.payment_status END,
          updated_at = now()
      FROM stale s
      WHERE tr.id = s.id
      RETURNING tr.id
    )
    SELECT count(*)::integer INTO v_released_for_type FROM updated_res;

    IF v_released_for_type > 0 THEN
      UPDATE public.event_ticket_types
      SET quota_reserved = GREATEST(0, quota_reserved - v_released_for_type),
          status = CASE
            WHEN status = 'sold_out'
              AND (GREATEST(0, quota_reserved - v_released_for_type) + quota_sold) < quota_total
              AND now() <= sales_end
            THEN 'open'
            ELSE status
          END,
          updated_at = now()
      WHERE id = v_tt_id;

      v_total_expired := v_total_expired + v_released_for_type;
    END IF;
  END LOOP;

  RETURN v_total_expired;
END;
$$;

-- ============================================================================
-- 3. ATOMIC FUND TRANCHE DISBURSEMENT + AUTO-POSTED FINANCE EXPENSE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.disburse_fund_tranche(
  p_fund_request_id uuid,
  p_tranche_number integer,
  p_proof_key text,
  p_proof_file_name text,
  p_actor_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fr public.fund_requests%ROWTYPE;
  v_tranche public.fund_disbursement_tranches%ROWTYPE;
  v_project_field_id uuid;
  v_project_comp_id uuid;
  v_clean_proof_key text;
  v_clean_proof_name text;
  v_tx_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Actor mismatch with authenticated session'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_clean_proof_key := btrim(COALESCE(p_proof_key, ''));
  v_clean_proof_name := NULLIF(btrim(COALESCE(p_proof_file_name, '')), '');

  IF v_clean_proof_key = '' THEN
    RAISE EXCEPTION 'Transfer proof object key is mandatory for tranche disbursement'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT *
  INTO v_fr
  FROM public.fund_requests
  WHERE id = p_fund_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fund request not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_fr.submitter_user_id = p_actor_id THEN
    RAISE EXCEPTION 'Self-approval and self-disbursement are forbidden'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.cabinet_assignments ca
    JOIN public.profiles p ON p.id = ca.user_id
    WHERE ca.user_id = p_actor_id
      AND ca.cabinet_id = v_fr.cabinet_id
      AND ca.base_role = 'bendum'
      AND ca.status = 'active'
      AND p.account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Only an active Bendahara Umum of the cabinet can disburse fund tranches'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_fr.status NOT IN ('approved', 'partially_disbursed') THEN
    RAISE EXCEPTION 'Fund request is not eligible for disbursement (status: %)', v_fr.status
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT *
  INTO v_tranche
  FROM public.fund_disbursement_tranches
  WHERE fund_request_id = p_fund_request_id
    AND tranche_number = p_tranche_number
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fund disbursement tranche % not found', p_tranche_number
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_tranche.disbursement_status <> 'pending' THEN
    RAISE EXCEPTION 'Tranche % has already been processed (status: %)', p_tranche_number, v_tranche.disbursement_status
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.fund_disbursement_tranches
  SET disbursement_status = 'transferred',
      proof_object_key = v_clean_proof_key,
      proof_file_name = v_clean_proof_name,
      transferred_by = p_actor_id,
      transferred_at = now(),
      updated_at = now()
  WHERE id = v_tranche.id;

  IF v_fr.status = 'approved' THEN
    UPDATE public.fund_requests
    SET status = 'partially_disbursed',
        updated_at = now()
    WHERE id = v_fr.id;
  END IF;

  IF v_fr.project_id IS NOT NULL THEN
    SELECT field_id, compartment_id
    INTO v_project_field_id, v_project_comp_id
    FROM public.projects
    WHERE id = v_fr.project_id;
  END IF;

  INSERT INTO public.finance_transactions (
    cabinet_id,
    field_id,
    compartment_id,
    project_id,
    tranche_id,
    tx_date,
    type,
    category,
    amount,
    description,
    source_account,
    destination_account,
    status,
    reference_code,
    proof_object_key,
    proof_file_name,
    recorded_by,
    confirmed_by,
    confirmed_at
  )
  VALUES (
    v_fr.cabinet_id,
    v_project_field_id,
    v_project_comp_id,
    v_fr.project_id,
    v_tranche.id,
    CURRENT_DATE,
    'expense',
    'Pencairan Dana Proker',
    v_tranche.amount,
    v_fr.purpose || ' (Termin ' || p_tranche_number || ')',
    'Kas Utama Kabinet',
    COALESCE(
      NULLIF(
        btrim(COALESCE(v_fr.disbursement_bank, '') || ' ' || COALESCE(v_fr.disbursement_account_number, '')),
        ''
      ),
      v_fr.unit_name
    ),
    'posted',
    'TR-' || upper(substr(replace(v_fr.id::text, '-', ''), 1, 8)) || '-T' || p_tranche_number,
    v_clean_proof_key,
    v_clean_proof_name,
    p_actor_id,
    p_actor_id,
    now()
  )
  RETURNING id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$;

-- ============================================================================
-- 4. ATOMIC PROJECT CLOSURE & ARCHIVAL (KAKOM OWNERSHIP + 3 HARD BLOCKERS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.archive_project_if_ready(
  p_project_id uuid,
  p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project public.projects%ROWTYPE;
  v_lpj_status public.lpj_status_enum;
  v_open_letters_count integer := 0;
  v_open_funds_count integer := 0;
  v_cancelled_letters_count integer := 0;
  v_cancelled_funds_count integer := 0;
  v_ended_managers_count integer := 0;
  v_incomplete_task_count integer := 0;
  v_closed_at timestamptz := now();
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Actor mismatch with authenticated session'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT *
  INTO v_project
  FROM public.projects
  WHERE id = p_project_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_project.operational_status = 'archived' THEN
    RAISE EXCEPTION 'Project is already archived'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.cabinet_assignments ca
    JOIN public.profiles p ON p.id = ca.user_id
    WHERE ca.user_id = p_actor_id
      AND ca.cabinet_id = v_project.cabinet_id
      AND ca.compartment_id = v_project.compartment_id
      AND ca.base_role = 'kakom'
      AND ca.status = 'active'
      AND p.account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Only the active Kepala Kompartemen of this unit can archive the project'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Hard Blocker 1: Approved 7-section LPJ (bypassed if operational_status = 'cancelled')
  IF v_project.operational_status <> 'cancelled' THEN
    SELECT status
    INTO v_lpj_status
    FROM public.lpj_reports
    WHERE project_id = p_project_id;

    IF v_lpj_status IS NULL OR v_lpj_status NOT IN ('approved', 'archived') THEN
      RAISE EXCEPTION 'Hard blocker: project LPJ must be approved before archiving (current: %)',
        COALESCE(v_lpj_status::text, 'missing')
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- Hard Blocker 2: All submitted correspondence must be terminal (approved/completed/rejected/archived); drafts are auto-cancelled
  SELECT count(*)::integer
  INTO v_open_letters_count
  FROM public.correspondence_requests
  WHERE project_id = p_project_id
    AND status NOT IN ('draft', 'approved', 'completed', 'rejected', 'archived');

  IF v_open_letters_count > 0 THEN
    RAISE EXCEPTION 'Hard blocker: % project correspondence request(s) are still pending review or completion',
      v_open_letters_count
      USING ERRCODE = 'check_violation';
  END IF;

  -- Hard Blocker 3: All submitted fund requests must be settled or rejected; drafts are auto-cancelled
  SELECT count(*)::integer
  INTO v_open_funds_count
  FROM public.fund_requests
  WHERE project_id = p_project_id
    AND status NOT IN ('draft', 'settled', 'rejected');

  IF v_open_funds_count > 0 THEN
    RAISE EXCEPTION 'Hard blocker: % project fund request(s) are not yet settled or rejected',
      v_open_funds_count
      USING ERRCODE = 'check_violation';
  END IF;

  -- Auto-cancel unsubmitted draft correspondence & fund requests
  WITH cancelled_letters AS (
    UPDATE public.correspondence_requests
    SET status = 'rejected',
        reviewer_notes = COALESCE(NULLIF(btrim(reviewer_notes), ''), 'Dibatalkan otomatis saat pengarsipan proker'),
        updated_at = v_closed_at
    WHERE project_id = p_project_id
      AND status = 'draft'
    RETURNING id
  )
  SELECT count(*)::integer INTO v_cancelled_letters_count FROM cancelled_letters;

  WITH cancelled_funds AS (
    UPDATE public.fund_requests
    SET status = 'rejected',
        reviewer_notes = COALESCE(NULLIF(btrim(reviewer_notes), ''), 'Dibatalkan otomatis saat pengarsipan proker'),
        updated_at = v_closed_at
    WHERE project_id = p_project_id
      AND status = 'draft'
    RETURNING id
  )
  SELECT count(*)::integer INTO v_cancelled_funds_count FROM cancelled_funds;

  -- End all active project manager assignments
  WITH ended_managers AS (
    UPDATE public.project_managers
    SET status = 'ended',
        ended_at = v_closed_at
    WHERE project_id = p_project_id
      AND status = 'active'
    RETURNING id
  )
  SELECT count(*)::integer INTO v_ended_managers_count FROM ended_managers;

  -- Soft indicator: count remaining non-Done tasks (reported in summary, non-blocking)
  SELECT count(*)::integer
  INTO v_incomplete_task_count
  FROM public.project_tasks
  WHERE project_id = p_project_id
    AND status <> 'Done';

  UPDATE public.projects
  SET operational_status = 'archived',
      closed_by = p_actor_id,
      closed_at = v_closed_at,
      updated_at = v_closed_at
  WHERE id = p_project_id;

  RETURN jsonb_build_object(
    'project_id', p_project_id,
    'operational_status', 'archived',
    'closed_by', p_actor_id,
    'closed_at', v_closed_at,
    'lpj_bypassed', (v_project.operational_status = 'cancelled'),
    'cancelled_draft_letters_count', v_cancelled_letters_count,
    'cancelled_draft_fund_requests_count', v_cancelled_funds_count,
    'ended_managers_count', v_ended_managers_count,
    'incomplete_task_count', v_incomplete_task_count
  );
END;
$$;

-- ============================================================================
-- 5. ATOMIC CABINET ARCHIVAL CASCADE (ARCHIVE CABINET + END ALL ASSIGNMENTS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.archive_cabinet_cascade(
  p_cabinet_id uuid,
  p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cabinet public.cabinets%ROWTYPE;
  v_ended_assignments_count integer := 0;
  v_archived_at timestamptz := now();
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Actor mismatch with authenticated session'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_actor_id
      AND p.account_status = 'active'
      AND p.is_system_admin = true
  ) THEN
    RAISE EXCEPTION 'Only an active System Admin can archive a cabinet'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT *
  INTO v_cabinet
  FROM public.cabinets
  WHERE id = p_cabinet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cabinet not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_cabinet.status = 'archived' THEN
    RAISE EXCEPTION 'Cabinet is already archived'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.cabinets
  SET status = 'archived',
      archived_at = v_archived_at,
      updated_at = v_archived_at
  WHERE id = p_cabinet_id;

  WITH ended_rows AS (
    UPDATE public.cabinet_assignments
    SET status = 'ended',
        ended_at = v_archived_at
    WHERE cabinet_id = p_cabinet_id
      AND status = 'active'
    RETURNING id
  )
  SELECT count(*)::integer INTO v_ended_assignments_count FROM ended_rows;

  RETURN jsonb_build_object(
    'cabinet_id', p_cabinet_id,
    'status', 'archived',
    'archived_by', p_actor_id,
    'archived_at', v_archived_at,
    'ended_assignments_count', v_ended_assignments_count
  );
END;
$$;

-- ============================================================================
-- 6. FUNCTION EXECUTION PRIVILEGES
-- ============================================================================

REVOKE ALL ON FUNCTION public.reserve_event_ticket(uuid, uuid, uuid, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_event_ticket(uuid, uuid, uuid, text, text, text, text, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.expire_stale_reservations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.expire_stale_reservations() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.disburse_fund_tranche(uuid, integer, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.disburse_fund_tranche(uuid, integer, text, text, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.archive_project_if_ready(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.archive_project_if_ready(uuid, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.archive_cabinet_cascade(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.archive_cabinet_cascade(uuid, uuid) TO authenticated, service_role;
