-- ============================================================
-- 0045_horas_storage_privado.sql
-- Las planillas de horas tienen nombres y horas del personal:
-- no pueden quedar abiertas por URL pública.
--
--   * El bucket pasa a ser privado.
--   * La lectura queda para admin/subadmin, supervisión y el
--     dueño del archivo (la carpeta es su user id).
--   * La escritura/borrado, solo el dueño o admin/subadmin.
--
-- Después de aplicarla, la app abre los adjuntos con URLs
-- firmadas de 1 hora (createSignedUrl), no con getPublicUrl.
--
-- Cómo aplicarlo: Supabase → SQL Editor → pegar y ejecutar.
-- ============================================================

update storage.buckets
set public = false
where id = 'horas-quincenales';

drop policy if exists "horas_quincenales_storage_read" on storage.objects;
create policy "horas_quincenales_storage_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'horas-quincenales'
    and (
      public.es_gestion()
      or public.es_supervision()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

drop policy if exists "horas_quincenales_storage_insert" on storage.objects;
create policy "horas_quincenales_storage_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'horas-quincenales'
    and (
      public.es_gestion()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

drop policy if exists "horas_quincenales_storage_update" on storage.objects;
create policy "horas_quincenales_storage_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'horas-quincenales'
    and (
      public.es_gestion()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  with check (
    bucket_id = 'horas-quincenales'
    and (
      public.es_gestion()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

drop policy if exists "horas_quincenales_storage_delete" on storage.objects;
create policy "horas_quincenales_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'horas-quincenales'
    and (
      public.es_gestion()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );
