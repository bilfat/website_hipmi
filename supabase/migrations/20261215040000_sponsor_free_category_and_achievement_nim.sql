-- Migration: Free-text Sponsor Categories & Extended Fields + Achievement Cadre NIM Snapshot
-- Safe idempotent migration

-- 1. company_partners: switch category enum -> free text + add social_media_url, email, whatsapp_number, address
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'company_partners'
      AND column_name = 'category'
      AND data_type = 'USER-DEFINED'
  ) THEN
    ALTER TABLE public.company_partners ALTER COLUMN category DROP DEFAULT;
    ALTER TABLE public.company_partners
      ALTER COLUMN category TYPE text USING category::text;
    ALTER TABLE public.company_partners ALTER COLUMN category SET DEFAULT 'Sponsor';
  END IF;
END $$;

ALTER TABLE public.company_partners
  ALTER COLUMN industry SET DEFAULT '',
  ALTER COLUMN official_contact SET DEFAULT '';

ALTER TABLE public.company_partners
  ADD COLUMN IF NOT EXISTS social_media_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS whatsapp_number text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_company_partners_name_norm
  ON public.company_partners (lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_company_partners_category_norm
  ON public.company_partners (lower(trim(category)));

-- 2. achievement_cadres: store cadre_nim_snapshot + backfill from profiles + indexes
ALTER TABLE public.achievement_cadres
  ADD COLUMN IF NOT EXISTS cadre_nim_snapshot text NOT NULL DEFAULT '';

UPDATE public.achievement_cadres ac
SET cadre_nim_snapshot = COALESCE(p.nim, '')
FROM public.profiles p
WHERE ac.profile_id = p.id
  AND (ac.cadre_nim_snapshot IS NULL OR ac.cadre_nim_snapshot = '')
  AND p.nim IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_achievement_cadres_profile_id
  ON public.achievement_cadres (profile_id)
  WHERE profile_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_achievement_cadres_nim_norm
  ON public.achievement_cadres (lower(trim(cadre_nim_snapshot)))
  WHERE cadre_nim_snapshot <> '';
