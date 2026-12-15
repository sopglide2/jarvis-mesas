-- Nombre del titular de la cuenta (otras formas de reconocerla en el comprobante).
-- Ej.: la cuenta MAMA no muestra número, pero sí el nombre de quien la tiene.
-- El valor real se carga en Supabase, no en el repo (es público).
alter table public.cuentas add column if not exists titular text[] not null default '{}';
