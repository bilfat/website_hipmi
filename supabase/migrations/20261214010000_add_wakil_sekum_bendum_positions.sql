-- ============================================================================
-- Add default "Wakil Sekretaris Umum" (base_role: sekum) and
-- "Wakil Bendahara Umum" (base_role: bendum) master positions to all cabinets.
-- Both inherit full Sekum / Bendum permissions and governance rules.
-- ============================================================================

INSERT INTO public.master_positions (
  cabinet_id,
  title,
  base_role,
  level,
  description
)
SELECT
  c.id,
  v.title,
  v.base_role::public.base_role_enum,
  'BPH'::public.position_level_enum,
  v.description
FROM public.cabinets c
CROSS JOIN (
  VALUES
    (
      'Wakil Sekretaris Umum',
      'sekum',
      'Wakil pengelola pusat persuratan, ceklis kelengkapan surat, alur persetujuan & Ditmawa (hak akses setara Sekretaris Umum).'
    ),
    (
      'Wakil Bendahara Umum',
      'bendum',
      'Wakil pengelola buku kas, review RAB, pencairan termin wajib bukti, settlement & laporan fiskal (hak akses setara Bendahara Umum).'
    )
) AS v(title, base_role, description)
ON CONFLICT (cabinet_id, title) DO NOTHING;
