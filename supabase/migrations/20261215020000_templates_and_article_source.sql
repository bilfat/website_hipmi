-- ============================================================================
-- HIPMI CENTRAL — CORRESPONDENCE TEMPLATES & ARTICLE SOURCE LINK
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.correspondence_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE RESTRICT,
  name text NOT NULL,
  template_url text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_correspondence_templates_cabinet
  ON public.correspondence_templates (cabinet_id, created_at DESC);

DROP TRIGGER IF EXISTS set_correspondence_templates_updated_at ON public.correspondence_templates;
CREATE TRIGGER set_correspondence_templates_updated_at
  BEFORE UPDATE ON public.correspondence_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.correspondence_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS correspondence_templates_select_authorized ON public.correspondence_templates;
CREATE POLICY correspondence_templates_select_authorized
  ON public.correspondence_templates FOR SELECT
  TO authenticated
  USING (
    public.is_system_admin()
    OR public.is_cabinet_member()
    OR public.is_active_project_manager()
  );

DROP POLICY IF EXISTS correspondence_templates_manage_sekum ON public.correspondence_templates;
CREATE POLICY correspondence_templates_manage_sekum
  ON public.correspondence_templates FOR ALL
  TO authenticated
  USING (
    public.is_system_admin()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
  )
  WITH CHECK (
    public.is_system_admin()
    OR public.is_top_management()
    OR public.has_active_role(ARRAY['sekum']::public.base_role_enum[])
  );

ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS source_url text;
