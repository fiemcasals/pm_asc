# HU-20 RF-04: entrega

**Tarea:** `REQ-1797251133007`, «Ocultar en el menú lateral los portales de otros roles y reubicar el aviso flotante de alertas críticas». Depende de RF-02.
**Guía con capturas:** [RF-04-menu-por-rol-y-cartel-de-fallas.md](RF-04-menu-por-rol-y-cartel-de-fallas.md)

## Qué quedó implementado

| Criterio de aceptación | Cómo se cumple |
|---|---|
| 1. Firmante y ECA ven sólo sus secciones, sin enlaces que respondan 403 | El menú lateral y la barra del celular muestran su portal, `Chat Operativo` y `Mapa sin conexión` |
| 2. El cartel no tapa `+ Alta de Nuevo Consorcio` ni las pestañas | El cartel pasó de arriba a la derecha a abajo a la derecha, con alto máximo |

## Qué se ocultó y por qué

| Sección | Rol | Qué pasaba |
|---|---|---|
| `Portal ECA (Conservadoras)` | Firmante | 403 al abrirla |
| `Secretaría (Edificios y Máquinas)` | Firmante | 403 en 4 de sus 5 pestañas |
| `Portal Firmante (RT Legal)` | ECA | 403 al abrirla |
| `Secretaría (Edificios y Máquinas)` | ECA | 403 al abrirla |
| `Inspección Técnica (Checklist)` | Firmante y ECA | Es la pantalla del RT de Calle: la API sólo le acepta a él cargar el checklist y el informe |

## Decisiones para revisar

- **Buscador global.** El criterio nombra el menú lateral, pero el buscador ofrecía los mismos portales a todos los roles. Ahora ofrece sólo las secciones del menú, y no pide ni muestra edificios o máquinas si no está la sección donde se abren.
- **Secretaría y Administrador** siguen viendo todo: el criterio habla de Firmante y ECA.
- **El Portal Firmante usa el mismo cartel**, así que también ahí pasa abajo.
- Se modificaron dos tests existentes de `navegacion.test.ts`, que daban por bueno que Firmante y ECA vieran los seis portales.

## Pantallas y archivos

Sólo la web; la API no cambió. `ui/navegacion.ts`, `ui/GlobalSearch.tsx`, `App.tsx`, `styles.css` y `neo.css`.

## Qué quedó afuera

- Los permisos de la API no cambian: ya negaban el acceso, ahora la interfaz no lo ofrece.
- Con el cartel abierto, lo que esté en la esquina inferior derecha queda debajo hasta desplazar la página o apretar `Entendido` (desde [RF-07](RF-07-entrega.md) eso lo deja en un círculo 🚨 de 56 px).

## Cómo se levanta y se prueba

```bash
npm install
npm run db:up
npm run dev          # API en 3050, web en https://localhost:8050
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-04-entrega.sh
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-04-entrega.sh --carga 20
```

Necesita los datos de demo y Chrome instalado (o `CHROMIUM_PATH`). El script crea y borra sus cuentas, su edificio y sus fallas; la lista de alertas también vive en la memoria de la API hasta reiniciarla.

## Pruebas en verde (14/12/2026)

| Corrida | Resultado |
|---|---|
| `npm run verify` | API: 122 suites, 1813 tests. Web: 54 archivos, 1093 tests |
| `npm run test:int` (PostgreSQL real) | 44 suites, 337 tests |
| `apps/web/src/ui/navegacion.test.ts` | 37 tests |
| `RF-04-entrega.sh` en el navegador | Cartel medido en 1440×900, 1366×768, 1280×600 y 390×844: 0 controles cruzados en los 4 tamaños |
| La misma prueba sin el cambio de CSS | Falla en 1440×900: 2 controles cruzados con el cartel y el click en el alta no llega |
| `RF-04-entrega.sh --carga 20` (entorno local) | 20 recorridos, 0 errores, promedio 516 ms, máximo 574 ms |

La tarea no tiene módulo asignado, así que la regresión es la batería completa del proyecto. La rama sale de `dev` sin RF-03.
