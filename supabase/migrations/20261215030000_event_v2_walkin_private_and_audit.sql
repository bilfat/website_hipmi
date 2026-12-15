-- ============================================================================
-- HIPMI CENTRAL — EVENT V2 (SIMPLE TICKET, PRIVATE INVITE, 5M RESERVATION,
-- WALK-IN SALE KASIR, ORDER CODE, & BENDUM AUDIT SCOPING)
-- ============================================================================

-- 1. Events columns for 1-event simple config, benefits, WA group, private invite, & Bendum grouping
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS benefits jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS whatsapp_group_url text,
  ADD COLUMN IF NOT EXISTS ticket_visibility text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS invite_token text,
  ADD COLUMN IF NOT EXISTS field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS compartment_id uuid REFERENCES public.compartments(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'events_benefits_array_chk' AND conrelid = 'public.events'::regclass
  ) THEN
    ALTER TABLE public.events
      ADD CONSTRAINT events_benefits_array_chk CHECK (jsonb_typeof(benefits) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'events_ticket_visibility_chk' AND conrelid = 'public.events'::regclass
  ) THEN
    ALTER TABLE public.events
      ADD CONSTRAINT events_ticket_visibility_chk CHECK (ticket_visibility IN ('public', 'private'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_events_invite_token_unique
  ON public.events (invite_token)
  WHERE invite_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_events_field_compartment
  ON public.events (field_id, compartment_id);

-- Backfill existing event compartment_id & field_id from linked projects
UPDATE public.events e
SET field_id = p.field_id,
    compartment_id = p.compartment_id
FROM public.projects p
WHERE e.project_id = p.id
  AND (e.field_id IS NULL OR e.compartment_id IS NULL);

-- Keep private-invite events hidden from anonymous SELECT RLS
DROP POLICY IF EXISTS events_select_public ON public.events;
CREATE POLICY events_select_public
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (
    (visibility = 'public' AND ticket_visibility = 'public' AND status IN ('published', 'ongoing', 'completed'))
    OR public.is_cabinet_member()
    OR (project_id IS NOT NULL AND public.manages_project(project_id))
  );

-- 2. Ticket reservations: unique order_code, sale_channel (online|walk_in), payment_method
ALTER TABLE public.ticket_reservations
  ADD COLUMN IF NOT EXISTS order_code text,
  ADD COLUMN IF NOT EXISTS sale_channel text NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'qris';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ticket_reservations_sale_channel_chk' AND conrelid = 'public.ticket_reservations'::regclass
  ) THEN
    ALTER TABLE public.ticket_reservations
      ADD CONSTRAINT ticket_reservations_sale_channel_chk CHECK (sale_channel IN ('online', 'walk_in'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ticket_reservations_payment_method_chk' AND conrelid = 'public.ticket_reservations'::regclass
  ) THEN
    ALTER TABLE public.ticket_reservations
      ADD CONSTRAINT ticket_reservations_payment_method_chk CHECK (payment_method IN ('free', 'qris', 'cash'));
  END IF;
END $$;

UPDATE public.ticket_reservations
SET order_code = 'ORD-' || upper(substr(replace(id::text, '-', ''), 1, 8))
WHERE order_code IS NULL;

UPDATE public.ticket_reservations
SET payment_method = 'free'
WHERE payment_status = 'not_required' AND payment_method = 'qris';

CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_reservations_order_code_unique
  ON public.ticket_reservations (lower(order_code))
  WHERE order_code IS NOT NULL;

CREATE OR REPLACE FUNCTION public.set_ticket_reservation_order_code()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.order_code IS NULL OR btrim(NEW.order_code) = '' THEN
    NEW.order_code := 'ORD-' || upper(substr(replace(COALESCE(NEW.id, gen_random_uuid())::text, '-', ''), 1, 8));
  ELSE
    NEW.order_code := upper(btrim(NEW.order_code));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_ticket_reservation_order_code ON public.ticket_reservations;
CREATE TRIGGER trg_set_ticket_reservation_order_code
  BEFORE INSERT ON public.ticket_reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_ticket_reservation_order_code();

-- 3. Default reservation TTL 5 minutes (300s)
ALTER TABLE public.cabinet_policies
  ALTER COLUMN ticket_reservation_ttl_sec SET DEFAULT 300;

UPDATE public.cabinet_policies
SET ticket_reservation_ttl_sec = 300
WHERE ticket_reservation_ttl_sec = 180;

-- 4. Update reserve_event_ticket RPC: 300s (5-min) default TTL + order_code return + sale_channel/payment_method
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
  v_ttl_sec integer := 300;
  v_clean_name text;
  v_clean_nim text;
  v_clean_email text;
  v_clean_phone text;
  v_expired_type_count integer := 0;
  v_is_service_role boolean := false;
  v_is_free boolean;
  v_reservation_id uuid;
  v_order_code text;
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

  SELECT *
  INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR SHARE;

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

  SELECT *
  INTO v_tt
  FROM public.event_ticket_types
  WHERE id = p_ticket_type_id
    AND event_id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket type not found for this event' USING ERRCODE = 'no_data_found';
  END IF;

  -- Reclaim expired unpaid reservations for this tier under lock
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

  SELECT COALESCE(cp.ticket_reservation_ttl_sec, 300)
  INTO v_ttl_sec
  FROM public.cabinet_policies cp
  WHERE cp.cabinet_id = v_event.cabinet_id;

  v_ttl_sec := GREATEST(300, COALESCE(v_ttl_sec, 300));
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
      registration_status,
      sale_channel,
      payment_method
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
      'issued',
      'online',
      'free'
    )
    RETURNING id, order_code INTO v_reservation_id, v_order_code;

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
      'order_code', v_order_code,
      'ticket_id', v_ticket_id,
      'ticket_token', v_ticket_token,
      'payment_status', 'not_required',
      'registration_status', 'issued',
      'amount', 0,
      'expires_at', null
    );
  END IF;

  -- Paid reservation: lock quota for 5 minutes (300 seconds)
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
    registration_status,
    sale_channel,
    payment_method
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
    'reserved',
    'online',
    'qris'
  )
  RETURNING id, order_code INTO v_reservation_id, v_order_code;

  UPDATE public.event_ticket_types
  SET quota_reserved = quota_reserved + 1,
      status = CASE WHEN (quota_reserved + 1 + quota_sold) >= quota_total THEN 'sold_out' ELSE status END,
      updated_at = now()
  WHERE id = p_ticket_type_id;

  RETURN jsonb_build_object(
    'mode', 'paid_reserved',
    'reservation_id', v_reservation_id,
    'order_code', v_order_code,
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

-- 5. Atomic Walk-in / OTS Cashier RPC (Instant Approve + Issue E-Ticket)
CREATE OR REPLACE FUNCTION public.create_walkin_ticket(
  p_event_id uuid,
  p_ticket_type_id uuid,
  p_actor_id uuid,
  p_participant_name text,
  p_participant_nim text,
  p_participant_email text,
  p_participant_phone text,
  p_participant_faculty text DEFAULT '',
  p_participant_study_program text DEFAULT '',
  p_payment_method text DEFAULT 'qris',
  p_mark_checked_in boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events%ROWTYPE;
  v_tt public.event_ticket_types%ROWTYPE;
  v_clean_name text;
  v_clean_nim text;
  v_clean_email text;
  v_clean_phone text;
  v_expired_type_count integer := 0;
  v_is_free boolean;
  v_pay_method text;
  v_res public.ticket_reservations%ROWTYPE;
  v_ticket public.issued_tickets%ROWTYPE;
  v_token text;
BEGIN
  v_clean_name := btrim(COALESCE(p_participant_name, ''));
  v_clean_nim := btrim(COALESCE(p_participant_nim, ''));
  v_clean_email := lower(btrim(COALESCE(p_participant_email, '')));
  v_clean_phone := btrim(COALESCE(p_participant_phone, ''));

  IF v_clean_name = '' OR v_clean_nim = '' OR v_clean_email = '' OR v_clean_phone = '' THEN
    RAISE EXCEPTION 'Participant name, NIM, email, and phone are required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_payment_method NOT IN ('free', 'qris', 'cash') THEN
    RAISE EXCEPTION 'Invalid walk-in payment method'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found' USING ERRCODE = 'no_data_found';
  END IF;

  SELECT * INTO v_tt
  FROM public.event_ticket_types
  WHERE id = p_ticket_type_id AND event_id = p_event_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket type not found for this event' USING ERRCODE = 'no_data_found';
  END IF;

  -- Reclaim expired unpaid reservations before checking quota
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
        updated_at = now()
    WHERE id = p_ticket_type_id
    RETURNING * INTO v_tt;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.ticket_reservations
    WHERE event_id = p_event_id
      AND lower(participant_nim) = lower(v_clean_nim)
      AND registration_status NOT IN ('expired', 'cancelled', 'rejected')
  ) THEN
    RAISE EXCEPTION 'NIM % sudah terdaftar pada event ini', v_clean_nim
      USING ERRCODE = 'unique_violation';
  END IF;

  IF (v_tt.quota_reserved + v_tt.quota_sold) >= v_tt.quota_total THEN
    RAISE EXCEPTION 'Kuota tiket sudah habis'
      USING ERRCODE = 'check_violation';
  END IF;

  v_is_free := (v_tt.price = 0 OR v_event.category = 'gratis');
  v_pay_method := CASE WHEN v_is_free THEN 'free' ELSE p_payment_method END;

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
    verified_by,
    verified_at,
    payment_status,
    registration_status,
    sale_channel,
    payment_method
  )
  VALUES (
    p_event_id,
    p_ticket_type_id,
    NULL,
    v_clean_name,
    v_clean_nim,
    v_clean_email,
    v_clean_phone,
    COALESCE(p_participant_faculty, ''),
    COALESCE(p_participant_study_program, ''),
    CASE WHEN v_is_free THEN 0 ELSE v_tt.price END,
    now(),
    p_actor_id,
    now(),
    CASE WHEN v_is_free THEN 'not_required' ELSE 'paid' END,
    'confirmed',
    'walk_in',
    v_pay_method
  )
  RETURNING * INTO v_res;

  v_token := 'EVT-' || upper(substr(replace(p_event_id::text, '-', ''), 1, 6)) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  INSERT INTO public.issued_tickets (
    reservation_id,
    event_id,
    ticket_type_id,
    ticket_token,
    participant_name,
    participant_nim,
    participant_email,
    is_checked_in,
    checked_in_at,
    check_in_operator_id,
    check_in_method
  )
  VALUES (
    v_res.id,
    p_event_id,
    p_ticket_type_id,
    v_token,
    v_clean_name,
    v_clean_nim,
    v_clean_email,
    p_mark_checked_in,
    CASE WHEN p_mark_checked_in THEN now() ELSE NULL END,
    CASE WHEN p_mark_checked_in THEN p_actor_id ELSE NULL END,
    CASE WHEN p_mark_checked_in THEN 'manual'::public.checkin_method_enum ELSE NULL END
  )
  RETURNING * INTO v_ticket;

  UPDATE public.event_ticket_types
  SET quota_sold = quota_sold + 1,
      status = CASE WHEN (quota_reserved + quota_sold + 1) >= quota_total THEN 'sold_out' ELSE status END,
      updated_at = now()
  WHERE id = p_ticket_type_id;

  RETURN jsonb_build_object(
    'reservation', to_jsonb(v_res),
    'ticket', to_jsonb(v_ticket)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_walkin_ticket(uuid, uuid, uuid, text, text, text, text, text, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_walkin_ticket(uuid, uuid, uuid, text, text, text, text, text, text, text, boolean) TO service_role;
