-- Los proyectos nuevos de Supabase no dan permisos automáticos sobre las
-- tablas a los roles de la API. Se otorgan explícitamente a "authenticated";
-- las políticas RLS siguen decidiendo qué filas ve o cambia cada persona.
-- "anon" (sin sesión) no recibe nada.

grant select, insert, update, delete on
  public.miembros, public.areas, public.combos, public.cuentas, public.pagos, public.cuadres
  to authenticated;

grant all on
  public.miembros, public.areas, public.combos, public.cuentas, public.pagos, public.cuadres
  to service_role;

-- Necesario para que las columnas identity generen ids al insertar
grant usage on all sequences in schema public to authenticated, service_role;
