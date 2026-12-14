-- Database-backed waiting room for Vercel deployments without a shared Redis.
-- Queue polling reads only one indexed row; admission runs in small cron batches.

CREATE TABLE public.ticket_queue_controls (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  max_active integer NOT NULL DEFAULT 50 CHECK (max_active BETWEEN 1 AND 1000),
  admissions_per_minute integer NOT NULL DEFAULT 120 CHECK (admissions_per_minute BETWEEN 1 AND 10000),
  availability text NOT NULL DEFAULT 'waiting'
    CHECK (availability IN ('waiting', 'open', 'sold_out', 'closed')),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  admitted_in_window integer NOT NULL DEFAULT 0,
  last_advanced_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.ticket_queue_controls (event_id)
SELECT id FROM public.events
ON CONFLICT (event_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_ticket_queue_control()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ticket_queue_controls (event_id)
  VALUES (NEW.id)
  ON CONFLICT (event_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_create_ticket_queue_control
AFTER INSERT ON public.events
FOR EACH ROW EXECUTE FUNCTION public.create_ticket_queue_control();

REVOKE ALL ON FUNCTION public.create_ticket_queue_control() FROM PUBLIC, anon, authenticated;

CREATE TABLE public.ticket_queue_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.ticket_queue_controls(event_id) ON DELETE CASCADE,
  session_hash text NOT NULL CHECK (length(session_hash) = 64),
  queue_number bigint GENERATED ALWAYS AS IDENTITY,
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'admitted', 'processing', 'used', 'expired')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  admitted_at timestamptz,
  lease_until timestamptz,
  reservation_id uuid REFERENCES public.ticket_reservations(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, session_hash)
);

CREATE INDEX idx_ticket_queue_next
  ON public.ticket_queue_entries (event_id, queue_number)
  WHERE status = 'waiting';

CREATE INDEX idx_ticket_queue_active
  ON public.ticket_queue_entries (event_id, lease_until)
  WHERE status IN ('admitted', 'processing');

ALTER TABLE public.ticket_queue_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_queue_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ticket_queue_controls, public.ticket_queue_entries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.ticket_queue_entries_queue_number_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_queue_controls, public.ticket_queue_entries TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.ticket_queue_entries_queue_number_seq TO service_role;

CREATE OR REPLACE FUNCTION public.advance_ticket_queue(p_event_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_control public.ticket_queue_controls%ROWTYPE;
  v_active integer;
  v_slots integer;
  v_admitted integer := 0;
BEGIN
  SELECT * INTO v_control
  FROM public.ticket_queue_controls
  WHERE event_id = p_event_id
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND OR NOT v_control.enabled THEN
    RETURN 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = p_event_id AND e.status IN ('published', 'ongoing')
  ) THEN
    UPDATE public.ticket_queue_controls
    SET availability = 'closed', last_advanced_at = now(), updated_at = now()
    WHERE event_id = p_event_id;
    RETURN 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.events e
    JOIN public.event_ticket_types tt ON tt.event_id = e.id
    WHERE e.id = p_event_id
      AND e.status IN ('published', 'ongoing')
      AND tt.status = 'open'
      AND now() BETWEEN tt.sales_start AND tt.sales_end
      AND (tt.quota_reserved + tt.quota_sold) < tt.quota_total
  ) THEN
    UPDATE public.ticket_queue_controls
    SET availability = CASE
          WHEN NOT EXISTS (
            SELECT 1 FROM public.event_ticket_types tt
            WHERE tt.event_id = p_event_id
              AND tt.status <> 'draft'
              AND tt.sales_end >= now()
          ) THEN 'closed'
          WHEN EXISTS (
            SELECT 1 FROM public.event_ticket_types tt
            WHERE tt.event_id = p_event_id
              AND tt.status IN ('open', 'scheduled', 'sold_out')
              AND tt.sales_end >= now()
              AND (tt.quota_reserved > 0 OR tt.sales_start > now())
          ) THEN 'waiting'
          ELSE 'sold_out'
        END,
        last_advanced_at = now(), updated_at = now()
    WHERE event_id = p_event_id;
    RETURN 0;
  END IF;

  UPDATE public.ticket_queue_entries
  SET status = 'expired', updated_at = now()
  WHERE event_id = p_event_id
    AND status IN ('admitted', 'processing')
    AND lease_until <= now();

  IF v_control.window_started_at <= now() - interval '1 minute' THEN
    UPDATE public.ticket_queue_controls
    SET window_started_at = now(), admitted_in_window = 0
    WHERE event_id = p_event_id;
    v_control.admitted_in_window := 0;
  END IF;

  SELECT count(*)::integer INTO v_active
  FROM public.ticket_queue_entries
  WHERE event_id = p_event_id
    AND status IN ('admitted', 'processing')
    AND lease_until > now();

  v_slots := LEAST(
    GREATEST(v_control.max_active - v_active, 0),
    GREATEST(v_control.admissions_per_minute - v_control.admitted_in_window, 0),
    25
  );

  IF v_slots > 0 THEN
    WITH next_entries AS (
      SELECT id
      FROM public.ticket_queue_entries
      WHERE event_id = p_event_id AND status = 'waiting'
      ORDER BY queue_number
      LIMIT v_slots
      FOR UPDATE SKIP LOCKED
    ), admitted AS (
      UPDATE public.ticket_queue_entries q
      SET status = 'admitted', admitted_at = now(),
          lease_until = now() + interval '5 minutes', updated_at = now()
      FROM next_entries n
      WHERE q.id = n.id
      RETURNING q.id
    )
    SELECT count(*)::integer INTO v_admitted FROM admitted;
  END IF;

  UPDATE public.ticket_queue_controls
  SET admitted_in_window = admitted_in_window + v_admitted,
      availability = 'open', last_advanced_at = now(), updated_at = now()
  WHERE event_id = p_event_id;

  RETURN v_admitted;
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_all_ticket_queues()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id uuid;
  v_count integer := 0;
BEGIN
  FOR v_event_id IN
    SELECT c.event_id
    FROM public.ticket_queue_controls c
    WHERE c.enabled
      AND EXISTS (
        SELECT 1 FROM public.ticket_queue_entries q
        WHERE q.event_id = c.event_id AND q.status = 'waiting'
      )
    ORDER BY c.event_id
  LOOP
    v_count := v_count + public.advance_ticket_queue(v_event_id);
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.advance_ticket_queue(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.advance_all_ticket_queues() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_ticket_queue(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.advance_all_ticket_queues() TO service_role;

DO $$
DECLARE
  v_existing_job_id bigint;
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE EXCEPTION 'pg_cron must be installed before enabling the ticket queue';
  END IF;

  SELECT jobid INTO v_existing_job_id
  FROM cron.job
  WHERE jobname = 'hipmi_advance_ticket_queues'
  LIMIT 1;
  IF v_existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_existing_job_id);
  END IF;
  PERFORM cron.schedule(
    'hipmi_advance_ticket_queues',
    '10 seconds',
    'SELECT public.advance_all_ticket_queues();'
  );
END;
$$;
