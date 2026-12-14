-- Simplify cadre verification flow:
-- Any NIM matching cadre_registry is immediately 'verified' with e-KTA member_id upon registration
-- (without passing through intermediate 'pending_verification' / 'candidate' states).
-- Non-matching NIMs default directly to 'not_verified' (Mahasiswa Biasa).
-- Account email activation remains strictly tracked by profiles.account_status ('verification_pending' vs 'active').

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
  v_registry_preset_member_id text;
  v_cadre_status public.cadre_status_enum := 'not_verified';
  v_cadre_level smallint := NULL;
  v_member_id text := NULL;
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
    SELECT id, study_program, preset_member_id
    INTO v_matched_registry_id, v_registry_study_program, v_registry_preset_member_id
    FROM public.cadre_registry
    WHERE lower(nim) = lower(v_nim)
      AND (matched_profile_id IS NULL OR matched_profile_id = NEW.id)
    LIMIT 1;

    IF v_matched_registry_id IS NOT NULL THEN
      IF v_study_program IS NULL AND v_registry_study_program IS NOT NULL THEN
        v_study_program := NULLIF(btrim(v_registry_study_program), '');
      END IF;

      -- Immediately mark as verified cadre + generate e-KTA regardless of email confirmation timing
      v_cadre_status := 'verified'::public.cadre_status_enum;
      v_cadre_level := 1;
      v_member_id := COALESCE(
        NULLIF(btrim(v_registry_preset_member_id), ''),
        public.generate_unique_cadre_member_id(v_nim, NEW.id)
      );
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
    cadre_status,
    cadre_level,
    member_id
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
    v_cadre_status,
    v_cadre_level,
    v_member_id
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

CREATE OR REPLACE FUNCTION public.handle_auth_user_email_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile RECORD;
  v_reg RECORD;
  v_member_id text;
BEGIN
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.profiles
    SET account_status = 'active',
        updated_at = now()
    WHERE id = NEW.id
      AND account_status = 'verification_pending';

    SELECT id, nim, cadre_status, cadre_level, member_id, account_status
    INTO v_profile
    FROM public.profiles
    WHERE id = NEW.id;

    IF FOUND
       AND v_profile.account_status = 'active'
       AND v_profile.nim IS NOT NULL
       AND btrim(v_profile.nim) <> ''
       AND v_profile.cadre_status IN ('not_verified', 'candidate', 'pending_verification')
    THEN
      SELECT id, preset_member_id
      INTO v_reg
      FROM public.cadre_registry
      WHERE lower(nim) = lower(v_profile.nim)
        AND (matched_profile_id IS NULL OR matched_profile_id = NEW.id)
      LIMIT 1;

      IF FOUND THEN
        v_member_id := COALESCE(
          NULLIF(btrim(v_profile.member_id), ''),
          NULLIF(btrim(v_reg.preset_member_id), ''),
          public.generate_unique_cadre_member_id(v_profile.nim, NEW.id)
        );

        UPDATE public.profiles
        SET cadre_status = 'verified',
            cadre_level = COALESCE(cadre_level, 1),
            member_id = v_member_id,
            updated_at = now()
        WHERE id = NEW.id;

        UPDATE public.cadre_registry
        SET matched_profile_id = NEW.id
        WHERE id = v_reg.id
          AND matched_profile_id IS NULL;

        INSERT INTO public.notifications (
          user_id,
          category,
          title,
          message,
          source_route
        )
        VALUES (
          NEW.id,
          'system',
          'Akun Kader Resmi Terverifikasi',
          'Selamat! NIM Anda cocok dengan Database Kader HIPMI PT Universitas Telkom. Status Kader aktif dan e-KTA ' || v_member_id || ' telah diterbitkan otomatis.',
          '/personal/keanggotaan'
        );
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Backfill: promote any existing profile matching cadre_registry directly to 'verified'
DO $$
DECLARE
  v_rec RECORD;
  v_member_id text;
BEGIN
  FOR v_rec IN
    SELECT p.id, p.nim, p.cadre_level, p.member_id, cr.id AS registry_id, cr.preset_member_id
    FROM public.profiles p
    JOIN public.cadre_registry cr
      ON lower(cr.nim) = lower(p.nim)
    WHERE p.nim IS NOT NULL
      AND p.cadre_status IN ('not_verified', 'candidate', 'pending_verification')
      AND p.account_status NOT IN ('suspended', 'inactive')
  LOOP
    v_member_id := COALESCE(
      NULLIF(btrim(v_rec.member_id), ''),
      NULLIF(btrim(v_rec.preset_member_id), ''),
      public.generate_unique_cadre_member_id(v_rec.nim, v_rec.id)
    );

    UPDATE public.profiles
    SET cadre_status = 'verified',
        cadre_level = COALESCE(cadre_level, 1),
        member_id = v_member_id,
        updated_at = now()
    WHERE id = v_rec.id;

    UPDATE public.cadre_registry
    SET matched_profile_id = v_rec.id
    WHERE id = v_rec.registry_id
      AND matched_profile_id IS NULL;
  END LOOP;
END;
$$;

-- Normalize any remaining non-matching 'pending_verification' or 'candidate' profiles directly to 'not_verified'
UPDATE public.profiles
SET cadre_status = 'not_verified',
    updated_at = now()
WHERE cadre_status IN ('pending_verification', 'candidate');
