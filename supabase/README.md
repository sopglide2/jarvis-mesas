# Base de datos (Supabase)

Las migraciones de `migrations/` se aplican en orden:

1. `…_esquema_inicial.sql` — tablas (`miembros`, `areas`, `combos`, `cuentas`, `pagos`, `cuadres`), seguridad por filas y tiempo real.
2. `…_storage_comprobantes.sql` — bucket privado `comprobantes` para las fotos.
3. `…_datos_iniciales.sql` — áreas, combos con precio base y cuentas (sin números completos).
4. `…_politicas_admin_sin_select.sql` — separa las políticas de admin para que cada lectura evalúe una sola política.
5. `…_permisos_tablas.sql` — permisos de tabla para usuarios con sesión (los proyectos nuevos de Supabase no los dan solos). Sin esto, nadie ve nada aunque sea miembro.
6. `…_comprobantes_pdf.sql` — el bucket `comprobantes` también acepta PDF (hasta 10 MB).

Proyecto: **jarvis-mesas** (`uyzkbalryhbgrzkgpczq`, región São Paulo). Las migraciones 1 a 5 ya están aplicadas; la 6 se aplica al unir la pantalla de comprobantes.

> Toda tabla nueva necesita, además de RLS, su `grant ... to authenticated`.

## Quién puede hacer qué

| | Afuera / sin login | Operador | Admin |
|---|---|---|---|
| Ver pagos, combos, cuentas | ❌ | ✅ | ✅ |
| Registrar y corregir pagos | ❌ | ✅ | ✅ |
| Borrar pagos | ❌ | ❌ | ✅ |
| Cambiar combos, precios, cuentas, áreas | ❌ | ❌ | ✅ |
| Agregar personas al equipo | ❌ | ❌ | ✅ |

Crear una cuenta en la app **no** da acceso: un admin tiene que agregar a la persona en `miembros`.

## Reglas que cuida la base de datos

- **Comprobante repetido:** el número de transacción es único (se compara sin espacios, guiones ni mayúsculas).
- **Montos:** siempre mayores a 0; la comisión del relacionador no puede ser negativa.
- **Una sola cuenta principal** (PACHA SUNSET) y **una sola cuenta MAMA**.

## Agregar a alguien al equipo

1. La persona crea su cuenta en la app ("Crear cuenta") y confirma su correo.
2. En Supabase → SQL Editor, el admin ejecuta:

```sql
insert into public.miembros (user_id, nombre, rol)
select id, 'Nombre de la persona', 'operador'   -- o 'admin'
from auth.users where email = 'correo@de-la-persona.com';
```
3. La persona toca "Revisar de nuevo" en la app.
