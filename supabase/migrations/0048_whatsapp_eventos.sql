-- ============================================================
-- 0048_whatsapp_eventos.sql
-- Bitácora técnica del webhook de WhatsApp, para poder
-- diagnosticar problemas sin depender de los logs de Vercel.
--
-- Escribe solo el servidor (service role). Lectura y limpieza
-- para admin/subadmin.
--
-- Cómo aplicarlo: Supabase → SQL Editor → pegar y ejecutar.
-- ============================================================

create table if not exists public.whatsapp_eventos (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tipo text not null,           -- recibido | firma_invalida | guardado | error | config
  resumen text,
  detalle jsonb
);

create index if not exists whatsapp_eventos_fecha_idx on public.whatsapp_eventos (created_at desc);

alter table public.whatsapp_eventos enable row level security;

drop policy if exists "whatsapp_eventos_gestion" on public.whatsapp_eventos;
create policy "whatsapp_eventos_gestion" on public.whatsapp_eventos
  for select to authenticated
  using (public.es_gestion());

drop policy if exists "whatsapp_eventos_borrar" on public.whatsapp_eventos;
create policy "whatsapp_eventos_borrar" on public.whatsapp_eventos
  for delete to authenticated
  using (public.es_gestion());
