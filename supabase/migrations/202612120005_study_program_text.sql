-- ============================================================================
-- Migration 0005: Free-text study_program column on public.profiles
-- Allows users to type their Program Studi freely on registration & profile edit
-- while preserving study_program_id fallback for existing rows/integrations.
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS study_program text;

UPDATE public.profiles p
SET study_program = sp.name
FROM public.study_programs sp
WHERE p.study_program_id = sp.id
  AND (p.study_program IS NULL OR btrim(p.study_program) = '');

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_name text;
  v_nim text;
  v_phone text;
  v_batch_year text;
  v_raw_faculty_id text;
  v_raw_study_program_id text;
  v_faculty_id uuid;
  v_study_program_id uuid;
  v_study_program text;
  v_matched_registry_id uuid;
  v_registry_study_program text;
  v_cadre_status public.cadre_status_enum := 'not_verified';
  v_account_status public.account_status_enum;
BEGIN
  v_email := COALESCE(NULLIF(btrim(NEW.email), ''), NEW.id::text || '@no-email.local');
  v_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(split_part(v_email, '@', 1), ''),
    'Pengguna'
  );
  v_nim := NULLIF(btrim(NEW.raw_user_meta_data->>'nim'), '');
  v_phone := NULLIF(btrim(NEW.raw_user_meta_data->>'phone'), '');
  v_batch_year := NULLIF(btrim(NEW.raw_user_meta_data->>'batch_year'), '');
  v_study_program := NULLIF(btrim(NEW.raw_user_meta_data->>'study_program'), '');

  v_raw_faculty_id := NULLIF(btrim(NEW.raw_user_meta_data->>'faculty_id'), '');
  IF v_raw_faculty_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT id INTO v_faculty_id
    FROM public.faculties
    WHERE id = v_raw_faculty_id::uuid;
  END IF;

  v_raw_study_program_id := NULLIF(btrim(NEW.raw_user_meta_data->>'study_program_id'), '');
  IF v_raw_study_program_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT id, COALESCE(v_study_program, name)
    INTO v_study_program_id, v_study_program
    FROM public.study_programs
    WHERE id = v_raw_study_program_id::uuid;
  END IF;

  v_account_status := CASE
    WHEN NEW.email_confirmed_at IS NOT NULL THEN 'active'::public.account_status_enum
    ELSE 'verification_pending'::public.account_status_enum
  END;

  IF v_nim IS NOT NULL THEN
    SELECT id, study_program
    INTO v_matched_registry_id, v_registry_study_program
    FROM public.cadre_registry
    WHERE lower(nim) = lower(v_nim)
      AND (matched_profile_id IS NULL OR matched_profile_id = NEW.id)
    LIMIT 1;

    IF v_matched_registry_id IS NOT NULL THEN
      v_cadre_status := 'pending_verification'::public.cadre_status_enum;
      IF v_study_program IS NULL AND v_registry_study_program IS NOT NULL THEN
        v_study_program := NULLIF(btrim(v_registry_study_program), '');
      END IF;
    END IF;
  END IF;

  INSERT INTO public.profiles (
    id,
    name,
    email,
    nim,
    phone,
    faculty_id,
    study_program_id,
    study_program,
    batch_year,
    account_status,
    cadre_status
  )
  VALUES (
    NEW.id,
    v_name,
    v_email,
    v_nim,
    v_phone,
    v_faculty_id,
    v_study_program_id,
    v_study_program,
    v_batch_year,
    v_account_status,
    v_cadre_status
  )
  ON CONFLICT (id) DO NOTHING;

  IF v_matched_registry_id IS NOT NULL THEN
    UPDATE public.cadre_registry
    SET matched_profile_id = NEW.id
    WHERE id = v_matched_registry_id
      AND matched_profile_id IS NULL;
  END IF;

  RETURN NEW;
END;
$$;
