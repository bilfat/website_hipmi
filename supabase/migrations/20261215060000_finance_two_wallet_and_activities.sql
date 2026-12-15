-- Two-wallet finance model (Kas Pusat Kabinet vs Saldo Mandiri Unit/Proker)
-- dengan pengelompokan kegiatan, Link Bukti Excel, dan sinkronisasi transfer anti-dobel

ALTER TABLE public.finance_transactions
  ADD COLUMN IF NOT EXISTS wallet_scope text NOT NULL DEFAULT 'cabinet',
  ADD COLUMN IF NOT EXISTS activity_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS proof_external_url text,
  ADD COLUMN IF NOT EXISTS transfer_kind text NOT NULL DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS linked_transaction_id uuid REFERENCES public.finance_transactions(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'finance_transactions_wallet_scope_check'
      AND conrelid = 'public.finance_transactions'::regclass
  ) THEN
    ALTER TABLE public.finance_transactions
      ADD CONSTRAINT finance_transactions_wallet_scope_check
      CHECK (wallet_scope IN ('cabinet', 'unit'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'finance_transactions_transfer_kind_check'
      AND conrelid = 'public.finance_transactions'::regclass
  ) THEN
    ALTER TABLE public.finance_transactions
      ADD CONSTRAINT finance_transactions_transfer_kind_check
      CHECK (
        transfer_kind IN (
          'standard',
          'bendum_to_unit',
          'unit_claim_from_bendum',
          'unit_to_bendum'
        )
      );
  END IF;
END $$;

UPDATE public.finance_transactions
SET wallet_scope = 'unit'
WHERE wallet_scope = 'cabinet'
  AND tranche_id IS NULL
  AND (project_id IS NOT NULL OR compartment_id IS NOT NULL OR field_id IS NOT NULL)
  AND category NOT ILIKE '%Setoran Internal%'
  AND category NOT ILIKE '%Kas Pusat%';

CREATE INDEX IF NOT EXISTS idx_finance_transactions_wallet_scope
  ON public.finance_transactions (cabinet_id, wallet_scope, tx_date DESC);

CREATE INDEX IF NOT EXISTS idx_finance_transactions_linked_id
  ON public.finance_transactions (linked_transaction_id)
  WHERE linked_transaction_id IS NOT NULL;
