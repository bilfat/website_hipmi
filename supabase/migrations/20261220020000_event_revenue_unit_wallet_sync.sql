-- Auto-sync pendapatan tiket event berbayar ke Saldo Mandiri Unit/Proker
-- Maksimal 1 baris di finance_transactions per Event (di-update akumulatif, bukan 1 baris per pembeli)

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_transactions_unique_event_unit
  ON public.finance_transactions (event_id)
  WHERE event_id IS NOT NULL AND wallet_scope = 'unit';

CREATE OR REPLACE FUNCTION public.sync_event_revenue_to_unit_wallet(p_event_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ev RECORD;
  v_project_comp uuid;
  v_project_field uuid;
  v_eff_comp uuid;
  v_eff_field uuid;
  v_total bigint := 0;
  v_paid_count bigint := 0;
  v_tx_date date;
  v_tx_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('event_wallet_sync:' || p_event_id::text));

  SELECT
    id,
    cabinet_id,
    project_id,
    compartment_id,
    field_id,
    title,
    lead_organizer_user_id,
    schedule_start
  INTO v_ev
  FROM public.events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    DELETE FROM public.finance_transactions
    WHERE event_id = p_event_id AND wallet_scope = 'unit';
    RETURN NULL;
  END IF;

  IF v_ev.project_id IS NOT NULL THEN
    SELECT compartment_id, field_id
    INTO v_project_comp, v_project_field
    FROM public.projects
    WHERE id = v_ev.project_id;
  END IF;

  v_eff_comp := COALESCE(v_project_comp, v_ev.compartment_id);
  v_eff_field := COALESCE(v_project_field, v_ev.field_id);

  -- Event tanpa pemilik unit/proker (level Kabinet/Umum) tidak masuk dompet unit mana pun
  IF v_ev.project_id IS NULL AND v_eff_comp IS NULL AND v_eff_field IS NULL THEN
    DELETE FROM public.finance_transactions
    WHERE event_id = p_event_id AND wallet_scope = 'unit';
    RETURN NULL;
  END IF;

  SELECT
    COALESCE(SUM(tr.amount), 0)::bigint,
    COUNT(*)::bigint
  INTO v_total, v_paid_count
  FROM public.ticket_reservations tr
  WHERE tr.event_id = p_event_id
    AND tr.payment_status = 'paid'
    AND tr.registration_status NOT IN ('cancelled', 'expired');

  IF v_total <= 0 THEN
    DELETE FROM public.finance_transactions
    WHERE event_id = p_event_id AND wallet_scope = 'unit';
    RETURN NULL;
  END IF;

  v_tx_date := COALESCE((v_ev.schedule_start AT TIME ZONE 'Asia/Jakarta')::date, CURRENT_DATE);

  INSERT INTO public.finance_transactions (
    cabinet_id,
    field_id,
    compartment_id,
    project_id,
    event_id,
    tx_date,
    type,
    wallet_scope,
    transfer_kind,
    activity_name,
    category,
    amount,
    description,
    source_account,
    status,
    reference_code,
    recorded_by,
    confirmed_by,
    confirmed_at
  )
  VALUES (
    v_ev.cabinet_id,
    v_eff_field,
    v_eff_comp,
    v_ev.project_id,
    v_ev.id,
    v_tx_date,
    'income',
    'unit',
    'standard',
    v_ev.title,
    'Pendapatan Tiket Event (Otomatis)',
    v_total,
    format('Akumulasi otomatis %s tiket berbayar terjual pada event %s', v_paid_count, v_ev.title),
    'Penjualan Tiket Event',
    'posted',
    'EVT-' || upper(substr(replace(v_ev.id::text, '-', ''), 1, 8)),
    v_ev.lead_organizer_user_id,
    v_ev.lead_organizer_user_id,
    now()
  )
  ON CONFLICT (event_id) WHERE event_id IS NOT NULL AND wallet_scope = 'unit'
  DO UPDATE SET
    cabinet_id = EXCLUDED.cabinet_id,
    field_id = EXCLUDED.field_id,
    compartment_id = EXCLUDED.compartment_id,
    project_id = EXCLUDED.project_id,
    tx_date = EXCLUDED.tx_date,
    activity_name = EXCLUDED.activity_name,
    amount = EXCLUDED.amount,
    description = EXCLUDED.description,
    status = 'posted',
    updated_at = now()
  RETURNING id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$;

-- Backfill semua event unit/proker yang sudah memiliki tiket berbayar
DO $$
DECLARE
  v_rec RECORD;
BEGIN
  FOR v_rec IN
    SELECT DISTINCT e.id
    FROM public.events e
    JOIN public.ticket_reservations tr ON tr.event_id = e.id
    WHERE (e.project_id IS NOT NULL OR e.compartment_id IS NOT NULL OR e.field_id IS NOT NULL)
      AND tr.payment_status = 'paid'
      AND tr.registration_status NOT IN ('cancelled', 'expired')
  LOOP
    PERFORM public.sync_event_revenue_to_unit_wallet(v_rec.id);
  END LOOP;
END $$;
