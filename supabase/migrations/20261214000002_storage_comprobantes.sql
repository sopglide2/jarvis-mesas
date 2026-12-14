-- Fotos de los comprobantes: bucket privado, solo el equipo puede ver y subir.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 8 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and (select private.es_miembro()));
create policy comprobantes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (select private.es_miembro()));
create policy comprobantes_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (select private.es_admin()));
