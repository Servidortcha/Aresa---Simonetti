-- ============================================================
-- 0046_taller_descripcion.sql
-- Agrega una descripción del trabajo en el módulo Taller,
-- separada de la "Descripción de materiales usados" que ya
-- existía.
--
-- Cómo aplicarlo: abrí Supabase → SQL Editor, pegá este archivo
-- completo y ejecutalo.
-- ============================================================

alter table public.taller_trabajos
  add column if not exists descripcion_trabajo text;
