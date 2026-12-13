-- ============================================================================
-- Migration: Auto-purge unverified accounts older than 30 minutes
-- 1) Adds public.purge_expired_unverified_accounts(p_ttl_minutes integer DEFAULT 30)
--    to permanently delete accounts that registered but never clicked email
--    verification within 30 minutes (clearing auth.users, profiles, unverified
--    activity logs, and cadre_registry matched references).
-- 2) Schedules a 5-minute pg_cron job cleanly when pg_cron is available.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.purge_expired_unverified_accounts(
  p_ttl_minutes integer DEFAULT 30
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_ttl_minutes integer := GREATEST(COALESCE(p_ttl_minutes, 30), 1);
  v_cutoff timestamptz := now() - make_interval(mins => v_ttl_minutes);
  v_expired_ids uuid[];
  v_deleted_count integer := 0;
BEGIN
  SELECT COALESCE(array_agg(u.id), '{}'::uuid[])
  INTO v_expired_ids
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE u.email_confirmed_at IS NULL
    AND COALESCE(p.created_at, u.created_at) < v_cutoff
    AND (p.id IS NULL OR p.account_status = 'verification_pending')
    AND COALESCE(p.is_system_admin, false) = false
    AND NOT EXISTS (
      SELECT 1
      FROM public.cabinet_assignments ca
      WHERE ca.user_id = u.id
    );

  IF COALESCE(array_length(v_expired_ids, 1), 0) = 0 THEN
    RETURN 0;
  END IF;

  -- Release cadre_registry pre-link so the NIM can be matched cleanly on re-registration
  UPDATE public.cadre_registry
  SET matched_profile_id = NULL
  WHERE matched_profile_id = ANY(v_expired_ids);

  -- Remove transient signup activity logs belonging to purged unverified accounts
  DELETE FROM public.activity_logs
  WHERE actor_user_id = ANY(v_expired_ids)
    AND action IN ('mendaftarkan akun baru', 'REGISTRASI_AKUN');

  -- Permanently delete from auth.users (cascades to public.profiles & notifications)
  DELETE FROM auth.users
  WHERE id = ANY(v_expired_ids);

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_unverified_accounts(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.purge_expired_unverified_accounts(integer) FROM anon;
REVOKE ALL ON FUNCTION public.purge_expired_unverified_accounts(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_unverified_accounts(integer) TO service_role;

-- Optional background schedule every 5 minutes when pg_cron is enabled on Supabase
DO $$
DECLARE
  v_existing_job_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
  END IF;

  IF to_regnamespace('cron') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'cron' AND p.proname = 'schedule'
     ) THEN
    SELECT jobid
    INTO v_existing_job_id
    FROM cron.job
    WHERE jobname = 'hipmi_purge_unverified_accounts_30m'
    LIMIT 1;

    IF v_existing_job_id IS NOT NULL THEN
      PERFORM cron.unschedule(v_existing_job_id);
    END IF;

    PERFORM cron.schedule(
      'hipmi_purge_unverified_accounts_30m',
      '*/5 * * * *',
      'SELECT public.purge_expired_unverified_accounts(30);'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    -- Keep migration resilient if project tier restricts pg_cron extension privileges
    RAISE NOTICE 'pg_cron setup skipped: %', SQLERRM;
END;
$$;
