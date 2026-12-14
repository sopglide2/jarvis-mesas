-- Datos iniciales sacados del sistema anterior. Se pueden cambiar desde Ajustes.
-- Los números de cuenta completos NO van aquí (el repositorio es público).

insert into public.areas (nombre, mesas, orden) values
  ('Pacha', 10, 1), ('Lounge', 11, 2), ('Cholet', 12, 3), ('Parrales', 18, 4),
  ('VIP', 6, 5), ('Extra', 10, 6), ('Camel', 3, 7)
on conflict (nombre) do nothing;

insert into public.combos (nombre, precio, es_pachamama) values
  ('Cumpleañero', 980, false),
  ('Pachamama', 1300, true),
  ('Cumpleañero Jager', 1680, false),
  ('Jager', 700, false),
  ('Cascabel', 800, false),
  ('Banx', 500, false),
  ('Pack', 200, false),
  ('Trivia', 100, false)
on conflict (nombre) do nothing;

insert into public.cuentas (nombre, banco, terminacion, es_principal, es_mama) values
  ('PACHA SUNSET', 'BCP', '307', true, false),
  ('PARTHIUM', 'BCP', '306', false, false),
  ('MAMA', null, null, false, true)
on conflict (nombre) do nothing;
