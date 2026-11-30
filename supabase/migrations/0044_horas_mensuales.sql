-- ============================================================
-- 0044_horas_mensuales.sql
-- La misma planilla se rinde por quincena y por mes. Agregamos:
--   * tipo: 'quincenal' | 'mensual'.
--   * excel: archivo Excel adjunto (opcional).
--
-- Las columnas ahora se guardan como objetos para distinguir
-- horas de días trabajados:
--   [{ "nombre": "Casa Central", "tipo": "horas" },
--    { "nombre": "Días Trabajados", "tipo": "dias" }]
--
-- El detalle guarda los valores alineados a esas columnas:
--   [{ "nombre": "...", "valores": [710, 0, 6587, 20] }]
--   (minutos para las columnas de horas, días para las de días)
--
-- Cómo aplicarlo: abrí Supabase → SQL Editor, pegá este archivo
-- completo y ejecutalo.
-- ============================================================

alter table public.horas_quincenales
  add column if not exists tipo text not null default 'quincenal',
  add column if not exists excel jsonb;

alter table public.horas_quincenales
  drop constraint if exists horas_quincenales_tipo_check;

alter table public.horas_quincenales
  add constraint horas_quincenales_tipo_check
  check (tipo in ('quincenal', 'mensual'));

create index if not exists horas_quincenales_tipo_idx on public.horas_quincenales (tipo, desde desc);
