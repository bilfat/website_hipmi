-- Keep expired ticket reservations out of the purchase transaction's hot path.
-- The existing reservation RPC still performs lazy cleanup as a safety net.

REVOKE ALL ON FUNCTION public.expire_stale_reservations() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expire_stale_reservations() FROM anon;
REVOKE ALL ON FUNCTION public.expire_stale_reservations() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_reservations() TO service_role;

DO $$
DECLARE
  v_existing_job_id bigint;
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE EXCEPTION 'pg_cron must be installed before enabling ticket expiry';
  END IF;

  SELECT jobid INTO v_existing_job_id
  FROM cron.job
  WHERE jobname = 'hipmi_expire_ticket_reservations'
  LIMIT 1;

  IF v_existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'hipmi_expire_ticket_reservations',
    '30 seconds',
    'SELECT public.expire_stale_reservations();'
  );
END;
$$;
