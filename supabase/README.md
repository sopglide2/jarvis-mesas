# Base de datos (Supabase)

Las migraciones de `migrations/` se aplican en orden:

1. `…_esquema_inicial.sql` — tablas (`miembros`, `areas`, `combos`, `cuentas`, `pagos`, `cuadres`), seguridad por filas y tiempo real.
2. `…_storage_comprobantes.sql` — bucket privado `comprobantes` para las fotos.
3. `…_datos_iniciales.sql` — áreas, combos con precio base y cuentas (sin números completos).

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
