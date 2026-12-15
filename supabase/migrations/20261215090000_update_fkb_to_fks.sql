-- ============================================================================
-- Migration: Rename Faculty FKB -> FKS (Fakultas Komunikasi dan Ilmu Sosial)
-- Updates public.faculties row in-place so linked profiles & auth metadata
-- referencing 10000000-0000-4000-8000-000000000006 automatically reflect FKS,
-- and normalizes legacy text columns in leadership & ticket reservation tables.
-- ============================================================================

UPDATE public.faculties
SET
  code = 'FKS',
  name = 'Fakultas Komunikasi dan Ilmu Sosial'
WHERE id = '10000000-0000-4000-8000-000000000006'
   OR upper(btrim(code)) = 'FKB'
   OR lower(btrim(name)) = 'fakultas komunikasi dan bisnis';

UPDATE public.cabinet_leadership_profiles
SET faculty_name = 'Fakultas Komunikasi dan Ilmu Sosial'
WHERE upper(btrim(faculty_name)) = 'FKB'
   OR lower(btrim(faculty_name)) = 'fakultas komunikasi dan bisnis';

UPDATE public.ticket_reservations
SET participant_faculty = 'Fakultas Komunikasi dan Ilmu Sosial'
WHERE upper(btrim(participant_faculty)) = 'FKB'
   OR lower(btrim(participant_faculty)) = 'fakultas komunikasi dan bisnis';
