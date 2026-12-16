-- Include compartment field_id on service_assignments in get_permission_context
-- so Kepala Bidang (kabid) inherits special services assigned to subordinate compartments.

CREATE OR REPLACE FUNCTION public.get_permission_context(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'cabinet', (
      SELECT jsonb_build_object('id', c.id, 'status', c.status)
      FROM public.cabinets c
      WHERE c.status = 'active'
      LIMIT 1
    ),
    'profile', (
      SELECT jsonb_build_object(
        'id', p.id, 'email', p.email, 'account_status', p.account_status,
        'cadre_status', p.cadre_status, 'is_system_admin', p.is_system_admin
      )
      FROM public.profiles p
      WHERE p.id = p_user_id
    ),
    'assignments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', ca.id, 'user_id', ca.user_id, 'cabinet_id', ca.cabinet_id,
        'master_position_id', ca.master_position_id, 'base_role', ca.base_role,
        'position_title', ca.position_title, 'field_id', ca.field_id,
        'compartment_id', ca.compartment_id, 'status', ca.status
      ))
      FROM public.cabinet_assignments ca
      WHERE ca.user_id = p_user_id AND ca.status = 'active'
    ), '[]'::jsonb),
    'project_managers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'project_id', pm.project_id, 'cabinet_id', pr.cabinet_id,
        'compartment_id', pr.compartment_id,
        'operational_status', pr.operational_status, 'status', pm.status
      ))
      FROM public.project_managers pm
      JOIN public.projects pr ON pr.id = pm.project_id
      WHERE pm.user_id = p_user_id AND pm.status = 'active'
        AND pr.operational_status <> 'archived'
    ), '[]'::jsonb),
    'service_assignments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'cabinet_id', sa.cabinet_id, 'service_key', sa.service_key,
        'compartment_id', sa.compartment_id, 'field_id', comp.field_id
      ))
      FROM public.cabinet_service_assignments sa
      JOIN public.cabinets c ON c.id = sa.cabinet_id
      LEFT JOIN public.compartments comp ON comp.id = sa.compartment_id
      WHERE c.status = 'active'
    ), '[]'::jsonb),
    'policy', (
      SELECT jsonb_build_object('lpj_reviewer_scope', cp.lpj_reviewer_scope)
      FROM public.cabinet_policies cp
      JOIN public.cabinets c ON c.id = cp.cabinet_id
      WHERE c.status = 'active'
      LIMIT 1
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_permission_context(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_permission_context(uuid) TO service_role;
