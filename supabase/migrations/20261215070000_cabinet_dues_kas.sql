-- Kas Pengurus Kabinet (Tarif Tahunan per 8 Role, Termin 1/2/3+, QRIS Bendum & Verifikasi Pembayaran)

CREATE TABLE IF NOT EXISTS public.cabinet_dues_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL UNIQUE REFERENCES public.cabinets(id) ON DELETE CASCADE,
  annual_amounts jsonb NOT NULL DEFAULT '{}'::jsonb,
  qris_image_key text,
  payment_note text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(annual_amounts) = 'object')
);

DROP TRIGGER IF EXISTS trg_cabinet_dues_configs_updated_at ON public.cabinet_dues_configs;
CREATE TRIGGER trg_cabinet_dues_configs_updated_at
  BEFORE UPDATE ON public.cabinet_dues_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.cabinet_dues_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  term_number smallint NOT NULL CHECK (term_number >= 1 AND term_number <= 12),
  title text NOT NULL CHECK (btrim(title) <> ''),
  due_at timestamptz NOT NULL,
  role_amounts jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cabinet_id, term_number),
  CHECK (jsonb_typeof(role_amounts) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_cabinet_dues_terms_cabinet_term
  ON public.cabinet_dues_terms (cabinet_id, term_number ASC);

DROP TRIGGER IF EXISTS trg_cabinet_dues_terms_updated_at ON public.cabinet_dues_terms;
CREATE TRIGGER trg_cabinet_dues_terms_updated_at
  BEFORE UPDATE ON public.cabinet_dues_terms
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.cabinet_dues_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cabinet_id uuid NOT NULL REFERENCES public.cabinets(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES public.cabinet_dues_terms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_at_payment public.base_role_enum NOT NULL,
  expected_amount bigint NOT NULL DEFAULT 0 CHECK (expected_amount >= 0),
  paid_amount bigint NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  proof_object_key text,
  proof_file_name text,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'rejected')),
  rejection_reason text,
  submitted_at timestamptz,
  is_late boolean NOT NULL DEFAULT false,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  finance_transaction_id uuid REFERENCES public.finance_transactions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cabinet_id, term_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_cabinet_dues_payments_cabinet_term
  ON public.cabinet_dues_payments (cabinet_id, term_id, status);

CREATE INDEX IF NOT EXISTS idx_cabinet_dues_payments_user
  ON public.cabinet_dues_payments (user_id, cabinet_id);

DROP TRIGGER IF EXISTS trg_cabinet_dues_payments_updated_at ON public.cabinet_dues_payments;
CREATE TRIGGER trg_cabinet_dues_payments_updated_at
  BEFORE UPDATE ON public.cabinet_dues_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Row-Level Security
ALTER TABLE public.cabinet_dues_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabinet_dues_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabinet_dues_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cabinet_dues_configs_select ON public.cabinet_dues_configs;
CREATE POLICY cabinet_dues_configs_select
  ON public.cabinet_dues_configs FOR SELECT
  TO authenticated
  USING (public.is_cabinet_member() OR public.is_system_admin());

DROP POLICY IF EXISTS cabinet_dues_configs_manage ON public.cabinet_dues_configs;
CREATE POLICY cabinet_dues_configs_manage
  ON public.cabinet_dues_configs FOR ALL
  TO authenticated
  USING (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    OR public.is_system_admin()
  )
  WITH CHECK (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    OR public.is_system_admin()
  );

DROP POLICY IF EXISTS cabinet_dues_terms_select ON public.cabinet_dues_terms;
CREATE POLICY cabinet_dues_terms_select
  ON public.cabinet_dues_terms FOR SELECT
  TO authenticated
  USING (public.is_cabinet_member() OR public.is_system_admin());

DROP POLICY IF EXISTS cabinet_dues_terms_manage ON public.cabinet_dues_terms;
CREATE POLICY cabinet_dues_terms_manage
  ON public.cabinet_dues_terms FOR ALL
  TO authenticated
  USING (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    OR public.is_system_admin()
  )
  WITH CHECK (
    public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    OR public.is_system_admin()
  );

DROP POLICY IF EXISTS cabinet_dues_payments_select ON public.cabinet_dues_payments;
CREATE POLICY cabinet_dues_payments_select
  ON public.cabinet_dues_payments FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_active_role(ARRAY['bendum', 'sekum']::public.base_role_enum[])
    OR public.is_top_management()
    OR public.is_system_admin()
  );

DROP POLICY IF EXISTS cabinet_dues_payments_insert_own ON public.cabinet_dues_payments;
CREATE POLICY cabinet_dues_payments_insert_own
  ON public.cabinet_dues_payments FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_cabinet_member());

DROP POLICY IF EXISTS cabinet_dues_payments_update_manage ON public.cabinet_dues_payments;
CREATE POLICY cabinet_dues_payments_update_manage
  ON public.cabinet_dues_payments FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    OR public.is_system_admin()
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.has_active_role(ARRAY['bendum']::public.base_role_enum[])
    OR public.is_system_admin()
  );
