# HU-20 RF-11: entrega

**Tarea:** `REQ-1797339907870`, «[FIX] Mantener visible el campo para escribir del Chat por encima de la barra inferior en el celular».

## Qué quedó implementado

| Criterio de aceptación | Cómo se cumple |
|---|---|
| 1. En el celular (`390×844` y `360×640`), el campo de texto, el botón de foto y «Enviar» se ven y se pueden tocar por encima de la barra inferior sin desplazar | En `@media (max-width: 840px)` (`apps/web/src/neo.css`), `.neo-main.page:has(.chat-contenedor)` usa un contenedor flex de altura `calc(100dvh - 52px)` (con respaldo `100vh`) descontando la altura real de `.neo-mobile-nav`, y `.chat-contenedor` reemplaza `min-height: 550px` por `flex: 1 1 0; min-height: 220px` |
| 2. Funciona con barra inferior de 1 fila (RT, Firmante, ECA) y de 2 filas (Secretaría, Administrador) | `App.tsx` mide la altura real de `.neo-mobile-nav` con `ResizeObserver` en `--neo-mobile-nav-h`, con respaldo inmediato en CSS según `filasBarraMovil(navItems.length)` (`1` o `2` filas en `apps/web/src/ui/navegacion.ts`) |
| 3. Con muchos mensajes o avisos superiores, el desplazamiento ocurre dentro del hilo y el campo sigue fijo encima de la barra inferior | `.chat-canales-panel` y `.chat-conversacion-panel` fijan `min-height: 0` (`apps/web/src/chat/chat.css`), de modo que `.chat-mensajes-area` desplaza internamente sin empujar `.chat-input-seccion` |
| 4. Con el círculo flotante de falla crítica (`RF-07`) o la tarjeta expandida, ningún botón del Chat ni de la barra inferior queda bloqueado | Con `.falla-circulo`, el Chat termina por encima del círculo (`padding-bottom: calc(196px + env(safe-area-inset-bottom))`), dejando «Enviar» libre sin desplazar; con `.falla-toast`, la página conserva el desplazamiento vertical de `RF-04`/`RF-07` |
| 5. En escritorio (`> 840 px`) el Chat conserva su diseño sin regresiones | Todas las reglas nuevas viven dentro de `@media (max-width: 840px)`; el escritorio sigue usando sus alturas originales y la compatibilidad con el círculo de `RF-07` |

## Capturas de verificación

- `imagenes/RF-11-paso-1.png`: Secretaría (`390×844`, barra de 2 filas) con el campo de texto y «Enviar» visibles por encima de la barra sin desplazar.
- `imagenes/RF-11-paso-2.png`: RT de calle (`360×640`, barra de 1 fila) en pantalla chica, sin desplazar.
- `imagenes/RF-11-paso-3.png`: Administrador (`390×844`, barra de 2 filas) con el círculo flotante de fallas críticas (`RF-07`) activo: «Enviar» queda por encima del círculo y de la barra.
- `imagenes/RF-11-paso-4.png`: Escritorio (`1366×768`) sin regresiones.

## Archivos modificados

- `apps/web/src/ui/navegacion.ts`: agrega `filasBarraMovil(cantidadItems)`.
- `apps/web/src/App.tsx`: expone `data-mobile-nav-rows` y mide `.neo-mobile-nav` en `--neo-mobile-nav-h`.
- `apps/web/src/neo.css`: ajusta `.neo-main.page:has(.chat-contenedor)` en `@media (max-width: 840px)` (normal, con `.falla-circulo` y con `.falla-toast`).
- `apps/web/src/chat/chat.css`: agrega `min-height: 0` en `.chat-canales-panel` y `.chat-conversacion-panel`.
- `apps/web/src/ui/navegacion.test.ts`: pruebas unitarias de `filasBarraMovil` (todos los roles) y reglas CSS del Chat móvil.
- `docs/pruebas/hu-20-observaciones-y-correcciones/RF-11-navegador.cjs`, `RF-11-entrega.sh`, `RF-11-entrega.md` e `imagenes/RF-11-paso-{1..4}.png`.

## Cómo se levanta y se prueba

```bash
npm run db:up
npm run dev          # API en 3050, web en https://localhost:8050
PW_CHANNEL=chrome bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-11-entrega.sh
```

## Pruebas en verde (15/12/2026)

| Corrida | Resultado |
|---|---|
| `apps/web/src/ui/navegacion.test.ts` | 45 tests en verde (incluye 8 tests nuevos de RF-11) |
| `RF-11-entrega.sh` (Playwright en Chrome) | 13/13 verificaciones en verde (`390×844`, `360×640`, `760×700`, `1366×768`, 5 roles, envío real sin desplazar, círculo 🚨 y tarjeta expandida) |
| Regresión `RF-07-entrega.sh` (Playwright en Chrome) | Todas las verificaciones en verde |
| `npm run verify` | API: 127 suites, 1852 tests. Web: 55 archivos, 1127 tests. TypeScript estricto sin errores |
