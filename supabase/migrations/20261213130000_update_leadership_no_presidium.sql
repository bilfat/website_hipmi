-- ============================================================================
-- Migration: Remove "Presidium" wording from cabinet_leadership_profiles
-- Ensures Ketum (Reysa) = Ketua Umum ("Mandataris Utama Muscab" / "KETUA UMUM")
-- and Waketum (Riksa) = Wakil Ketua Umum ("WAKIL KETUA UMUM") with zero
-- "Presidium" labels anywhere in stored leadership profiles.
-- ============================================================================

UPDATE public.cabinet_leadership_profiles
SET
  role_title = CASE
    WHEN leader_role = 'ketum' THEN 'Ketua Umum'
    WHEN leader_role = 'waketum' THEN 'Wakil Ketua Umum'
    ELSE role_title
  END,
  sub_role = CASE
    WHEN leader_role = 'ketum' AND sub_role ILIKE '%presidium%' THEN 'Mandataris Utama Muscab'
    WHEN leader_role = 'waketum' AND sub_role ILIKE '%presidium%' THEN 'Pengarah Operasional Internal & Sinergi Bidang'
    ELSE sub_role
  END,
  tag = CASE
    WHEN leader_role = 'ketum' AND (tag ILIKE '%presidium%' OR btrim(COALESCE(tag, '')) = '') THEN 'KETUA UMUM'
    WHEN leader_role = 'waketum' AND (tag ILIKE '%presidium%' OR btrim(COALESCE(tag, '')) = '') THEN 'WAKIL KETUA UMUM'
    ELSE tag
  END
WHERE
  sub_role ILIKE '%presidium%'
  OR tag ILIKE '%presidium%'
  OR role_title ILIKE '%presidium%';
