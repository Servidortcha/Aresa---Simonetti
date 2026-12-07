-- ============================================================
-- 0047_partes_taller_whatsapp.sql
-- Parte diario del Taller + buzón de mensajes de WhatsApp.
--
--   * partes_taller: el parte propiamente dicho. Puede cargarse
--     a mano o quedar armado por la IA a partir de los mensajes
--     que los encargados mandan por WhatsApp.
--   * whatsapp_mensajes: buzón crudo de lo que llega al número
--     de la empresa (texto, audio transcrito, fotos).
--
-- Permisos: admin/subadmin hacen todo; supervisión solo lee.
-- El webhook de Meta escribe con la service role del servidor,
-- que no pasa por estas políticas.
--
-- Cómo aplicarlo: Supabase → SQL Editor → pegar y ejecutar.
-- ============================================================

create table if not exists public.partes_taller (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  tareas text,
  novedades text,
  personal jsonb,               -- [{ "nombre": "...", "horas": 8 }]
  archivos jsonb,               -- [{ "name": "...", "url": "..." }]
  origen text not null default 'manual',   -- 'manual' | 'whatsapp'
  mensajes jsonb,               -- ids de whatsapp_mensajes usados
  usuario_email text,
  usuario_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists partes_taller_fecha_idx on public.partes_taller (fecha desc);

create table if not exists public.whatsapp_mensajes (
  id uuid primary key default gen_random_uuid(),
  wamid text unique,            -- id del mensaje en Meta (evita duplicados)
  telefono text not null,
  nombre text,
  tipo text not null default 'texto',   -- texto | audio | imagen | documento | otro
  texto text,
  transcripcion text,           -- si era audio, lo que entendió la IA
  media jsonb,                  -- { id, mime, name, url }
  fecha timestamptz not null default now(),
  dia date not null default current_date,  -- a qué parte del día pertenece
  parte_id uuid references public.partes_taller(id) on delete set null,
  procesado boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_mensajes_dia_idx on public.whatsapp_mensajes (dia, fecha);

-- Bucket privado para los audios y fotos que llegan por WhatsApp.
insert into storage.buckets (id, name, public)
values ('whatsapp-media', 'whatsapp-media', false)
on conflict (id) do nothing;

alter table public.partes_taller enable row level security;
alter table public.whatsapp_mensajes enable row level security;

drop policy if exists "partes_taller_gestion" on public.partes_taller;
create policy "partes_taller_gestion" on public.partes_taller
  for all to authenticated
  using (public.es_gestion())
  with check (public.es_gestion());

drop policy if exists "partes_taller_supervision" on public.partes_taller;
create policy "partes_taller_supervision" on public.partes_taller
  for select to authenticated
  using (public.es_supervision());

drop policy if exists "whatsapp_mensajes_gestion" on public.whatsapp_mensajes;
create policy "whatsapp_mensajes_gestion" on public.whatsapp_mensajes
  for all to authenticated
  using (public.es_gestion())
  with check (public.es_gestion());

drop policy if exists "whatsapp_mensajes_supervision" on public.whatsapp_mensajes;
create policy "whatsapp_mensajes_supervision" on public.whatsapp_mensajes
  for select to authenticated
  using (public.es_supervision());

-- Adjuntos del buzón: gestión puede subir/leer/borrar; supervisión solo lee.
drop policy if exists "whatsapp_media_gestion" on storage.objects;
create policy "whatsapp_media_gestion" on storage.objects
  for all to authenticated
  using (bucket_id = 'whatsapp-media' and public.es_gestion())
  with check (bucket_id = 'whatsapp-media' and public.es_gestion());

drop policy if exists "whatsapp_media_supervision" on storage.objects;
create policy "whatsapp_media_supervision" on storage.objects
  for select to authenticated
  using (bucket_id = 'whatsapp-media' and public.es_supervision());
