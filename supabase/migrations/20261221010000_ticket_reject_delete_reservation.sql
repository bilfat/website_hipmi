-- Saat bukti pembayaran tiket ditolak, hapus baris reservasi agar tidak menumpuk
-- dan pembeli wajib melakukan pemesanan ulang dari awal.

CREATE OR REPLACE FUNCTION public.verify_event_ticket_payment(
  p_event_id uuid,
  p_reservation_id uuid,
  p_actor_id uuid,
  p_decision text,
  p_rejection_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id uuid;
  v_res public.ticket_reservations%ROWTYPE;
  v_tt public.event_ticket_types%ROWTYPE;
  v_ticket public.issued_tickets%ROWTYPE;
  v_token text;
BEGIN
  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'Invalid payment decision' USING ERRCODE = 'check_violation';
  END IF;
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Payment verifier is required' USING ERRCODE = 'not_null_violation';
  END IF;

  -- Match the reservation RPC lock order: event, tiers, then reservation.
  SELECT id INTO v_event_id
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found' USING ERRCODE = 'no_data_found';
  END IF;

  PERFORM 1
  FROM public.event_ticket_types
  WHERE event_id = p_event_id
  ORDER BY id
  FOR UPDATE;

  SELECT * INTO v_res
  FROM public.ticket_reservations
  WHERE id = p_reservation_id AND event_id = p_event_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found' USING ERRCODE = 'no_data_found';
  END IF;

  SELECT * INTO v_tt
  FROM public.event_ticket_types
  WHERE id = v_res.ticket_type_id AND event_id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket type not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_res.registration_status IN ('expired', 'cancelled') THEN
    RAISE EXCEPTION 'Reservation is no longer verifiable' USING ERRCODE = 'check_violation';
  END IF;

  IF p_decision = 'reject' THEN
    IF v_res.payment_status = 'paid' OR v_res.payment_status = 'not_required' THEN
      RAISE EXCEPTION 'Issued or paid ticket cannot be rejected' USING ERRCODE = 'check_violation';
    END IF;
    IF v_res.payment_status NOT IN ('unpaid', 'pending_verification', 'rejected') THEN
      RAISE EXCEPTION 'Reservation cannot be rejected in this state' USING ERRCODE = 'check_violation';
    END IF;

    IF v_res.payment_status <> 'rejected' AND v_tt.quota_reserved > 0 THEN
      UPDATE public.event_ticket_types
      SET quota_reserved = GREATEST(0, quota_reserved - 1),
          status = CASE
            WHEN status = 'sold_out'
              AND GREATEST(0, quota_reserved - 1) + quota_sold < quota_total
              AND now() BETWEEN sales_start AND sales_end
            THEN 'open' ELSE status END,
          updated_at = now()
      WHERE id = v_tt.id;
    END IF;

    DELETE FROM public.ticket_reservations
    WHERE id = p_reservation_id AND event_id = p_event_id;

    RETURN jsonb_build_object(
      'reservation', to_jsonb(v_res),
      'ticket', NULL,
      'email_needed', false,
      'deleted', true
    );
  END IF;

  IF v_res.payment_status = 'paid' THEN
    SELECT * INTO v_ticket
    FROM public.issued_tickets
    WHERE reservation_id = p_reservation_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Paid reservation has no issued ticket' USING ERRCODE = 'check_violation';
    END IF;
    RETURN jsonb_build_object('reservation', to_jsonb(v_res), 'ticket', to_jsonb(v_ticket), 'email_needed', false, 'deleted', false);
  END IF;

  IF v_res.payment_status <> 'pending_verification'
     OR v_res.registration_status <> 'pending_verification'
     OR v_res.proof_object_key IS NULL THEN
    RAISE EXCEPTION 'Payment proof must be submitted before approval' USING ERRCODE = 'check_violation';
  END IF;
  IF v_tt.quota_reserved < 1 THEN
    RAISE EXCEPTION 'Reserved quota is inconsistent' USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.ticket_reservations
  SET payment_status = 'paid', registration_status = 'confirmed',
      verified_by = p_actor_id, verified_at = now(), updated_at = now()
  WHERE id = p_reservation_id
  RETURNING * INTO v_res;

  UPDATE public.event_ticket_types
  SET quota_reserved = quota_reserved - 1,
      quota_sold = quota_sold + 1,
      status = CASE WHEN (quota_reserved - 1 + quota_sold + 1) >= quota_total THEN 'sold_out' ELSE status END,
      updated_at = now()
  WHERE id = v_tt.id;

  v_token := 'EVT-' || upper(substr(replace(p_event_id::text, '-', ''), 1, 6))
    || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  INSERT INTO public.issued_tickets (
    reservation_id, event_id, ticket_type_id, ticket_token,
    participant_name, participant_nim, participant_email
  ) VALUES (
    v_res.id, p_event_id, v_res.ticket_type_id, v_token,
    v_res.participant_name, v_res.participant_nim, v_res.participant_email
  )
  RETURNING * INTO v_ticket;

  RETURN jsonb_build_object('reservation', to_jsonb(v_res), 'ticket', to_jsonb(v_ticket), 'email_needed', true, 'deleted', false);
END;
$$;
