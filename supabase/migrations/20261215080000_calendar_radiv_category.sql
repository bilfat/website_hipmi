-- Add 'Radiv' category to public.calendar_category_enum for division meetings (Rapat Divisi)
ALTER TYPE public.calendar_category_enum ADD VALUE IF NOT EXISTS 'Radiv';
