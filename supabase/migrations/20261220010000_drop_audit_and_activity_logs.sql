-- Remove audit_logs and activity_logs tables permanently to free database storage,
-- and update purge_expired_unverified_accounts() so it no longer touches activity_logs.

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

  UPDATE public.cadre_registry
  SET matched_profile_id = NULL
  WHERE matched_profile_id = ANY(v_expired_ids);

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

DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
DROP POLICY IF EXISTS activity_logs_select_authenticated ON public.activity_logs;
DROP INDEX IF EXISTS public.idx_audit_logs_resource_created;
DROP INDEX IF EXISTS public.idx_audit_logs_actor_created;
DROP INDEX IF EXISTS public.idx_activity_logs_module_created;
DROP INDEX IF EXISTS public.idx_activity_logs_project_created;
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.activity_logs CASCADE;
