-- Las políticas "for all" de admin se sumaban a las de lectura y Postgres
-- evaluaba dos políticas en cada SELECT. Se separan en insert/update/delete:
-- la lectura queda cubierta por *_ver (el admin también es miembro).

do $$
declare
  t text;
begin
  foreach t in array array['areas', 'combos', 'cuentas', 'miembros'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select private.es_admin()))',
      t || '_admin_crear', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()))',
      t || '_admin_editar', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select private.es_admin()))',
      t || '_admin_borrar', t);
  end loop;
end $$;
