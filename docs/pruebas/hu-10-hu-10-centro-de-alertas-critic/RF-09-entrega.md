# HU-10 · Entrega — RF-09: las alertas dejan de llevar la foto adentro

- **Requerimiento:** HU-10 / RF-09 — `REQ-1795876195799`
- **Rama:** `feature/hu-10-hu-10-centro-de-alertas-critic/req-1795876195799-fix-las-alertas-dejan-de-llevar-la-foto`
- **Pull Requests:** #141 (la API sin la imagen en las alertas) y el de esta entrega (lo que encontró QA el 30/11/2026)
- **Script:** [RF-09-entrega.sh](RF-09-entrega.sh)

## 1. Qué quedó implementado

**#141.** `GET /api/eca/alertas`, `GET /api/eca/maquinas` y `GET /api/firmante/maquinas` ya no traen la foto de la alerta, sino su
`fotoRuta`. El remito y el aviso con enlace toman la foto del servidor, y el aviso la sirve por `/api/informe-aviso/:token/foto` mientras el
enlace está vigente.

**Esta entrega**, con lo que QA dejó en Fallido o sin verificar el 30/11/2026:

- **Criterio 5 (backoffice):** el visor «Ver fotos e informe» mostraba **«Foto no disponible»** en lugar de la foto de la cabina trabada.
  La ruta `/api/paradas/:id/foto` no pasaba el filtro de direcciones seguras, y un `<img>` tampoco manda la sesión. Ahora el visor muestra
  esa foto con `FotoDeAlerta`, igual que el Portal ECA: la pide con la sesión y una sola vez. La decisión está en `comoMostrarFoto`
  (`apps/web/src/backoffice/monitoreo.ts`), con sus pruebas.
- **Criterio 6 (pruebas contra PostgreSQL):** `alertas-payload-fotos.int-spec.ts` arma ahora su propio edificio y borra todo lo que crea,
  incluidos los acuses que registra el remito. Antes, con la base limpia, fallaba con 404, y si se corría dos veces, con 409.
- **Criterio 1:** la prueba ahora mide lo que dice el criterio, que antes no medía: **5 alertas** de 500 KB, y las **tres rutas** por debajo
  de 10 KB, antes y después de reiniciar la API. Antes medía 1 alerta y 1 ruta.

## 2. Guía de prueba en pantalla (criterios 2 y 5)

Datos: un edificio con una máquina cuyo RT registró un reporte de parada «Fuera de Servicio» con una foto. La ECA del edificio y la
Secretaría tienen usuario.

### Paso 1 — Portal ECA: la foto de la cabina, pedida una sola vez

La ECA ingresa y entra a `Portal ECA (Conservadoras)`. En la alerta `ALERTA CRÍTICA: FUERA DE SERVICIO` se ve la foto de la cabina.

![Paso 1: foto en el Portal ECA](imagenes/RF-09-paso-1.png)

Verificado el 30/11/2026 en Chrome:
- la imagen cargó (220 × 160 px), bajada por la ruta con la sesión (`blob:`, `data-origen="ruta"`);
- hubo **un solo** pedido a `/api/paradas/:id/foto`.

### Paso 2 — Backoffice: «Ver fotos e informe»

La Secretaría entra a `Secretaría (Edificios y Máquinas)` › `Monitoreo`, y en la fila del equipo aprieta `Ver fotos e informe`. En
`Fotos (1)` se ve la foto `Cabina trabada`.

![Paso 2: foto en el visor del backoffice](imagenes/RF-09-paso-2.png)

Antes de esta entrega, ese mismo paso mostraba `Foto no disponible`. Verificado el 30/11/2026 en Chrome: la imagen cargó.

## 3. Cómo se prueba

```bash
npm run db:up
DATABASE_URL=… DATABASE_APP_PASSWORD=… bash docs/pruebas/hu-10-hu-10-centro-de-alertas-critic/RF-09-entrega.sh [--carga 5]
```

## 4. Pruebas en verde

| Comando | Resultado |
|---|---|
| `RF-09-entrega.sh --carga 3` | 7 ok, 0 con error. 3 corridas más contra PostgreSQL, sin restos |
| `alertas-payload-fotos.e2e-spec` | 5/5 |
| `alertas-payload-fotos.int-spec` (PostgreSQL real) | 3/3, dos veces seguidas, sin dejar datos |
| `npm test -w apps/api` | 117 suites, 1791 tests |
| `npm test -w apps/web` | 53 archivos, 1075 tests (3 nuevos: `comoMostrarFoto`) |

## 5. Qué quedó afuera o se asumió

- Si la foto de la ruta no se puede bajar, el visor no muestra nada en su lugar: no hay otra foto de respaldo.
- El checklist de la alerta sigue vacío con datos reales: ningún flujo lo carga (hallazgo de HU-08 RF-10). No es de esta Tarea.
