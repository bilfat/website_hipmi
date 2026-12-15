-- Media Partner multi-gate review (Pembayaran/Persyaratan -> Dokumen -> Antrian Publikasi)
-- serta pengembangan detail paket (deskripsi, persyaratan dinamis, QRIS per paket)

ALTER TABLE public.medpart_packages
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS requirement_items jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'medpart_packages_requirement_items_is_array'
      AND conrelid = 'public.medpart_packages'::regclass
  ) THEN
    ALTER TABLE public.medpart_packages
      ADD CONSTRAINT medpart_packages_requirement_items_is_array
      CHECK (jsonb_typeof(requirement_items) = 'array');
  END IF;
END $$;

UPDATE public.medpart_packages
SET requirement_items = to_jsonb(
  ARRAY(
    SELECT trim(item)
    FROM regexp_split_to_table(requirements, E'\\r?\\n|,') AS item
    WHERE trim(item) <> ''
  )
)
WHERE jsonb_array_length(requirement_items) = 0
  AND trim(requirements) <> '';

ALTER TABLE public.medpart_submissions
  ADD COLUMN IF NOT EXISTS event_instagram text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS event_description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS proposal_link text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS poster_link text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS requirement_proofs jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS payment_reject_reason text,
  ADD COLUMN IF NOT EXISTS requirement_status text NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS requirement_reject_reason text,
  ADD COLUMN IF NOT EXISTS document_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS document_revision_reason text,
  ADD COLUMN IF NOT EXISTS resubmitted_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'medpart_submissions_requirement_proofs_is_array'
      AND conrelid = 'public.medpart_submissions'::regclass
  ) THEN
    ALTER TABLE public.medpart_submissions
      ADD CONSTRAINT medpart_submissions_requirement_proofs_is_array
      CHECK (jsonb_typeof(requirement_proofs) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'medpart_submissions_payment_status_check'
      AND conrelid = 'public.medpart_submissions'::regclass
  ) THEN
    ALTER TABLE public.medpart_submissions
      ADD CONSTRAINT medpart_submissions_payment_status_check
      CHECK (payment_status IN ('not_required', 'pending', 'approved', 'rejected'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'medpart_submissions_requirement_status_check'
      AND conrelid = 'public.medpart_submissions'::regclass
  ) THEN
    ALTER TABLE public.medpart_submissions
      ADD CONSTRAINT medpart_submissions_requirement_status_check
      CHECK (requirement_status IN ('not_required', 'pending', 'approved', 'rejected'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'medpart_submissions_document_status_check'
      AND conrelid = 'public.medpart_submissions'::regclass
  ) THEN
    ALTER TABLE public.medpart_submissions
      ADD CONSTRAINT medpart_submissions_document_status_check
      CHECK (document_status IN ('pending', 'approved', 'revision_needed', 'rejected'));
  END IF;
END $$;

UPDATE public.medpart_submissions
SET
  poster_link = CASE
    WHEN trim(poster_link) = '' AND poster_object_key IS NOT NULL AND trim(poster_object_key) <> ''
      THEN trim(poster_object_key)
    ELSE poster_link
  END,
  payment_status = CASE
    WHEN package_type = 'Gratis' THEN 'not_required'
    WHEN status IN ('payment_verified', 'approved', 'published') THEN 'approved'
    WHEN status = 'rejected' THEN 'rejected'
    ELSE 'pending'
  END,
  requirement_status = CASE
    WHEN package_type = 'Berbayar' THEN 'not_required'
    WHEN status IN ('approved', 'published') THEN 'approved'
    WHEN status = 'rejected' THEN 'rejected'
    ELSE 'pending'
  END,
  document_status = CASE
    WHEN status IN ('approved', 'published') THEN 'approved'
    WHEN status = 'revision_needed' THEN 'revision_needed'
    WHEN status = 'rejected' THEN 'rejected'
    ELSE 'pending'
  END;

CREATE INDEX IF NOT EXISTS idx_medpart_submissions_queue_schedule
  ON public.medpart_submissions (status, requested_publish_date ASC)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_medpart_submissions_package_id
  ON public.medpart_submissions (package_id);
