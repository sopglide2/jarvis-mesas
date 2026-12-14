-- =====================================================================
-- Jarvis · Mesas Pacha — esquema inicial
-- Solo los miembros del equipo (tabla public.miembros) pueden leer o
-- escribir. Registrarse en la app NO da acceso: un admin debe agregarte.
-- =====================================================================

create schema if not exists private;

-- ---------- Equipo ----------------------------------------------------
create table public.miembros (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null,
  rol        text not null default 'operador' check (rol in ('admin', 'operador')),
  created_at timestamptz not null default now()
);

-- Ayudantes para las políticas (security definer para leer miembros sin recursión de RLS)
create or replace function private.es_miembro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.miembros where user_id = (select auth.uid()));
$$;

create or replace function private.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.miembros
    where user_id = (select auth.uid()) and rol = 'admin'
  );
$$;

revoke all on function private.es_miembro(), private.es_admin() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.es_miembro(), private.es_admin() to authenticated;

-- updated_at automático
create or replace function private.tocar_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- Configuración ---------------------------------------------
create table public.areas (
  id         bigint generated always as identity primary key,
  nombre     text not null unique,
  mesas      integer not null check (mesas between 1 and 200),
  orden      integer not null default 0,
  activa     boolean not null default true
);

create table public.combos (
  id            bigint generated always as identity primary key,
  nombre        text not null unique,
  precio        numeric(10, 2) not null check (precio >= 0),
  es_pachamama  boolean not null default false,  -- el 50% se reparte entre PACHA SUNSET y MAMA
  activo        boolean not null default true
);

create table public.cuentas (
  id            bigint generated always as identity primary key,
  nombre        text not null unique,             -- PACHA SUNSET, PARTHIUM, MAMA
  banco         text,
  numero        text,                             -- número completo (se carga desde Ajustes, nunca en el repo)
  terminacion   text,                             -- últimos dígitos para reconocer cuentas ocultas (…307)
  es_principal  boolean not null default false,   -- PACHA SUNSET
  es_mama       boolean not null default false,   -- recibe el 50% del Pachamama
  activa        boolean not null default true
);
create unique index cuentas_una_principal on public.cuentas (es_principal) where es_principal;
create unique index cuentas_una_mama on public.cuentas (es_mama) where es_mama;

-- ---------- Pagos (un comprobante = una fila) --------------------------
create table public.pagos (
  id                 bigint generated always as identity primary key,
  noche              date not null,                          -- sábado al que pertenece la preventa
  area_id            bigint not null references public.areas (id),
  mesa               integer not null check (mesa > 0),
  cliente            text,
  combo_id           bigint references public.combos (id),
  precio_combo       numeric(10, 2) check (precio_combo >= 0), -- precio al momento del pago
  monto              numeric(10, 2) not null check (monto > 0),
  cierre             text not null default 'parcial' check (cierre in ('parcial', 'completo')),
  comision           numeric(10, 2) not null default 0 check (comision >= 0), -- relacionador
  cuenta_id          bigint references public.cuentas (id),
  cuenta_leida       text,                                    -- cómo aparecía en la foto (201****307)
  fecha_comprobante  timestamptz,
  pagador            text,
  banco_origen       text,
  operacion          text,                                    -- n° de transacción / bancarización
  operacion_norm     text generated always as (lower(regexp_replace(coalesce(operacion, ''), '[^A-Za-z0-9]', '', 'g'))) stored,
  mensaje            text,                                    -- texto original de WhatsApp
  foto_path          text,                                    -- ruta en Storage (bucket comprobantes)
  creado_por         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- El mismo comprobante no se puede registrar dos veces
create unique index pagos_operacion_unica on public.pagos (operacion_norm) where operacion_norm <> '';
create index pagos_noche_mesa_idx on public.pagos (noche, area_id, mesa);
create index pagos_area_id_idx on public.pagos (area_id);
create index pagos_combo_id_idx on public.pagos (combo_id);
create index pagos_cuenta_id_idx on public.pagos (cuenta_id);
create index pagos_creado_por_idx on public.pagos (creado_por);

create trigger pagos_updated_at before update on public.pagos
  for each row execute function private.tocar_updated_at();

-- ---------- Cuadre contra el banco -------------------------------------
create table public.cuadres (
  noche        date not null,
  cuenta_id    bigint not null references public.cuentas (id) on delete cascade,
  monto_banco  numeric(12, 2) not null check (monto_banco >= 0),
  nota         text,
  updated_at   timestamptz not null default now(),
  primary key (noche, cuenta_id)
);
create index cuadres_cuenta_id_idx on public.cuadres (cuenta_id);

create trigger cuadres_updated_at before update on public.cuadres
  for each row execute function private.tocar_updated_at();

-- ---------- Seguridad por filas ----------------------------------------
alter table public.miembros enable row level security;
alter table public.areas    enable row level security;
alter table public.combos   enable row level security;
alter table public.cuentas  enable row level security;
alter table public.pagos    enable row level security;
alter table public.cuadres  enable row level security;

-- Nadie anónimo toca nada
revoke all on public.miembros, public.areas, public.combos, public.cuentas, public.pagos, public.cuadres from anon;

-- miembros: cada uno se ve a sí mismo; el admin ve y gestiona a todos
create policy miembros_ver on public.miembros for select to authenticated
  using (user_id = (select auth.uid()) or (select private.es_admin()));
create policy miembros_admin on public.miembros for all to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

-- configuración: el equipo lee, el admin edita
create policy areas_ver on public.areas for select to authenticated using ((select private.es_miembro()));
create policy areas_admin on public.areas for all to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

create policy combos_ver on public.combos for select to authenticated using ((select private.es_miembro()));
create policy combos_admin on public.combos for all to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

create policy cuentas_ver on public.cuentas for select to authenticated using ((select private.es_miembro()));
create policy cuentas_admin on public.cuentas for all to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

-- pagos: el equipo registra y corrige; solo el admin borra
create policy pagos_ver on public.pagos for select to authenticated using ((select private.es_miembro()));
create policy pagos_crear on public.pagos for insert to authenticated with check ((select private.es_miembro()));
create policy pagos_editar on public.pagos for update to authenticated
  using ((select private.es_miembro())) with check ((select private.es_miembro()));
create policy pagos_borrar on public.pagos for delete to authenticated using ((select private.es_admin()));

-- cuadres: el equipo lee y anota lo que dice el banco
create policy cuadres_ver on public.cuadres for select to authenticated using ((select private.es_miembro()));
create policy cuadres_escribir on public.cuadres for insert to authenticated with check ((select private.es_miembro()));
create policy cuadres_editar on public.cuadres for update to authenticated
  using ((select private.es_miembro())) with check ((select private.es_miembro()));
create policy cuadres_borrar on public.cuadres for delete to authenticated using ((select private.es_admin()));

-- Tiempo real para que todos vean los pagos al instante
alter publication supabase_realtime add table public.pagos, public.cuadres;
