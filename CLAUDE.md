# Jarvis · Mesas Pacha — guía del proyecto

Sistema para cuadrar la preventa de mesas de los sábados: se pega el mensaje de
WhatsApp y la foto del comprobante, Jarvis lee los datos, pregunta si cada uno
está bien y suma por cuenta para comparar con el banco.

## Reglas obligatorias en cada cambio

1. **Animaciones: siempre GSAP.** Importa solo desde `@/lib/gsap`
   (`gsap`, `ScrollTrigger`, `useGSAP`). Dentro de componentes usa `useGSAP`
   con `scope`, nunca `useEffect` para animar. No agregues otras librerías de
   animación (Framer Motion, anime.js, AOS, etc.).
2. **Scroll: siempre Lenis**, ya montado en `src/providers/SmoothScroll.jsx` y
   sincronizado con el reloj de GSAP. No crees otra instancia. Para desplazar,
   usa `useLenis()` → `lenis?.scrollTo(destino)`. En modales o listas con
   scroll propio, pon `data-lenis-prevent` en el contenedor.
3. **Interfaz estilo React Bits / 21st.dev.** Usa y amplía los componentes de
   `src/components/ui/` (`Button`, `SpotlightCard`, `SplitText`, `ShinyText`,
   `Magnet`, `CountUp`, `Reveal`). Si hace falta uno nuevo, créalo ahí con el
   mismo estilo: pocas piezas, borde fino `border-line`, profundidad con
   sombra, un solo movimiento con intención. Nada de plantillas genéricas.
4. **Respeta `prefers-reduced-motion`**: toda animación nueva revisa
   `prefersReducedMotion()` y queda quieta si está activo.
5. **Estilos con Tailwind v4** y los tokens de `src/index.css`
   (`bg-night`, `bg-panel`, `text-gold`, `text-mute`, `border-line`,
   `font-display`…). Combina clases con `cn()` de `@/lib/cn`. No uses
   colores sueltos fuera del tema salvo para casos puntuales.
6. **Pensado para celular primero**: botones de 44px mínimo, nada que
   ensanche una pantalla de 360px, números con la clase `tabular`.
7. **Textos de la interfaz en español** (Bolivia), montos como `Bs. 1.300`
   (`toLocaleString('es-BO')`).

## Seguridad (el repositorio es público)

- Nunca subas claves, tokens, números de cuenta completos ni datos de clientes.
- La página solo lleva la clave pública de Supabase. Las claves secretas (IA,
  service_role) van como secretos de Supabase (Edge Functions), nunca en la
  página ni en el repo. En local, `.env` (ignorado por git). Plantilla: `.env.example`.
- Los datos reales (pagos, cuentas, combos, precios) viven en Supabase.

## Base de datos (Supabase)

- Todo cambio de tablas va como migración nueva en `supabase/migrations/`
  (nunca se edita una migración ya aplicada). Explicación en `supabase/README.md`.
- Toda tabla nueva lleva RLS con `private.es_miembro()` / `private.es_admin()`
  y en las políticas se envuelven las funciones en `(select ...)`.
- Toda tabla nueva necesita también `grant select, insert, update, delete ... to
  authenticated` (Supabase ya no los da solos). Nunca des permisos a `anon`.
- En el frontend usa solo `supabase` de `@/lib/supabase` (clave pública).
  La clave `service_role` y la de la IA nunca van al navegador ni al repo.

## Reglas de negocio (para cuando se programen las pantallas)

- Mensaje de WhatsApp: línea 1 área + mesa (`pacha 2`; Cholet a veces sin
  número), línea 2 cliente, línea 3 combo. Más la foto del comprobante.
- Cuentas destino: PACHA SUNSET (principal), PARTHIUM y MAMA. Algunos bancos
  ocultan el número; se reconoce por los últimos dígitos.
- Pagos en partes: una mesa puede tener varios pagos hasta completar el combo.
- Comisión de relacionador: si entra menos que el precio (980 → 880 o 930),
  preguntar si es pago parcial o comisión. Pachamama 1300 también se cobra
  como 1200, 1000 o 900 por comisión.
- Pachamama: el 50% de lo cobrado pasa a MAMA si entró a PACHA SUNSET; si
  entró a otra cuenta, el 50% vuelve a PACHA SUNSET.
- Comprobantes: se pega el mensaje, se suben uno o varios comprobantes y
  "Guardar". Si todo se leyó y cuadra, se guarda solo (sin confirmar dato por
  dato: el dueño lo pidió así). Solo se detiene si falta un dato, hay un
  comprobante repetido (mismo n° de transacción), algo no cuadra o entró menos
  que el combo (pregunta: paga después o comisión).
- Cargar mesas: una página con todas las mesas; en cada una se pega texto y
  comprobantes en una sola caja (pegar o arrastrar; sin botón de subir). Al pegar, cada mesa
  muestra al instante cuánto entró y qué combo es. "Calcular todo" revisa
  todo junto; "Guardar todo" guarda las que cuadran. La mesa sale de la fila,
  del mensaje solo cliente y combo (si falta, se deduce del monto).
  Un comprobante para varias mesas ("lounge 9 y 10", un combo por línea): se
  pega en una y el monto se reparte según el combo de cada mesa; si falta, se
  pregunta paga después o comisión para todas. Sin foto: "pagado en parthium"
  en el mensaje elige la cuenta sola.
- Pocas palabras en la interfaz: el dueño prefiere textos cortos.

## Comandos

- `npm install` — instalar dependencias
- `npm run dev` — servidor local
- `npm run build` — compilar a `dist/` (lo que publica GitHub Pages)
- Publicación: al unir a `main`, `.github/workflows/publicar.yml` prueba,
  compila y publica en https://sopglide2.github.io/jarvis-mesas/ (la app usa
  `base: '/jarvis-mesas/'`; rutas a `public/` siempre con `asset()`).
- `npm test` — pruebas del cuadre y de la lectura de mensajes y comprobantes (`tests/`). Todo cambio en
  `src/lib/calculos.js` debe mantenerlas en verde y agregar casos nuevos.

## Estructura

```
src/
  lib/gsap.js               GSAP + plugins registrados (único punto de entrada)
  lib/cn.js                 unir clases de Tailwind
  providers/SmoothScroll.jsx Lenis + sincronización con GSAP
  components/ui/            componentes premium reutilizables
  components/layout/        encabezado y estructura
  lib/supabase.js           cliente de Supabase (URL + clave pública)
  lib/calculos.js           cuadre: mesas, por cobrar, 50% Pachamama, saldo
  lib/noche.js              sábado de la preventa (fechas locales)
  providers/AuthProvider.jsx sesión + si la persona es miembro del equipo
  hooks/useDatosNoche.js    áreas, combos, cuentas y pagos en vivo
  lib/lectura/              leer el mensaje de WhatsApp y el comprobante (gratis, sin IA):
                            PDF con pdf.js, fotos con Tesseract (OCR), reglas de texto
  lib/registro.js           cuánto falta en la mesa (suma de varios comprobantes), parcial o comisión, filas a guardar
  lib/lote.js               cargar varias mesas de una vez: datos de cada mesa, repetidos en el lote, qué falta
  lib/pagos.js              repetidos, pagos de la mesa, subir archivo y guardar
  components/reporte/       mapa de mesas y reporte del cuadre (descargar como imagen con modern-screenshot)
  lib/formato.js            montos como Bs. 1.300
  screens/                  Acceso, SinAcceso, Inicio, CargarMesas
public/img/                 imágenes de mesas y logo
```
