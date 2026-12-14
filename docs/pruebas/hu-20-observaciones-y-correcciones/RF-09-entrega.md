# HU-20 RF-09: entrega

**Tarea:** `REQ-1797267160714`, «Mostrar en formato de 24 horas y hora de Buenos Aires las fechas del informe de falla crítica». Depende de RF-07.
**Guía con capturas:** [RF-09-informe-en-hora-de-buenos-aires.md](RF-09-informe-en-hora-de-buenos-aires.md)

## Qué quedó implementado

| Criterio de aceptación | Cómo se cumple |
|---|---|
| 1. «Registrado» se muestra como día/mes/año hora:minutos, en 24 horas (por ejemplo `14/12/2026 13:36`) | El informe pasa la fecha por `fechaHora` (`apps/api/src/fechas/formato.ts`), que devuelve `dd/mm/aaaa hh:mm` con ciclo horario `h23`: a las 00:05 muestra `00:05`, nunca `24:05` ni `12:05 a. m.` |
| 2. En una falla solucionada, «Solucionada el» se muestra con ese mismo formato | Misma función, mismo formato. Una falla sin solucionar sigue sin mostrar `Solucionada por` ni `Solucionada el` |
| 3. Las dos horas son las de Buenos Aires aunque el servidor esté en otra zona, y coinciden con la tarjeta del aviso | La zona va fija (`America/Argentina/Buenos_Aires`, la misma constante que usan los horarios) y no depende del `TZ` del servidor. Hay un test que corre el formateo con `TZ` en UTC, Tokio y Los Ángeles. Otro compara la salida con la función `fechaHora` de la web, que es la que arma la tarjeta |
| 4. Las fallas que ya estaban cargadas también se ven con el formato nuevo | Lo guardado no cambia (sigue siendo ISO en UTC); sólo cambia cómo se muestra al abrir el informe |

## Endpoints y datos

| Método y ruta | Quién | Qué cambia |
|---|---|---|
| `GET /api/fallas-criticas/informes/:id` | Como antes (se abre sin sesión) | `Registrado` y `Solucionada el` salen en `dd/mm/aaaa hh:mm`, hora de Buenos Aires |

No hay migración ni dato nuevo. `registradoEn` y `solucionadaEn` se siguen guardando y devolviendo por la API en ISO 8601 UTC (por ejemplo `2026-12-14T20:48:27.918Z`), así que la tarjeta, el canal en tiempo real y los scripts no se enteran del cambio.

**Archivos:** API, `fechas/formato.ts` (nuevo) y `fallas-criticas/fallas-criticas.controller.ts` (`renderInforme`). Pruebas: `test/informe-fechas.spec.ts` (nuevo), `test/fallas-solucion.e2e-spec.ts` y `test/fallas-solucion.int-spec.ts` (ajustadas).

## Decisiones y supuestos para revisar

- **Una fecha que no se puede leer** (valor vacío o distinto de una fecha) se muestra tal cual, escapada, en lugar de dejar el campo vacío: así nadie pierde el dato si algún día aparece uno raro. Con valor vacío no muestra nada.
- **Sin segundos ni zona.** Es lo que muestra la tarjeta; el informe queda igual que ella.
- **Se duplicó el formateo** en la API en vez de compartir código con la web: son dos aplicaciones sin paquete común. Un test las compara para que no se separen.
- **Las fallas viejas** (hay 17 sin solucionar desde el 30/11) se ven con el formato nuevo sin hacer nada.

## Qué quedó afuera

Otras pantallas del servidor siguen formateando fechas con `toLocaleString('es-AR')`, que sale como `14/12/2026, 05:48:27` (con coma, con segundos y a veces en 12 horas según el servidor). No se tocaron porque no forman parte de esta tarea:

- `apps/api/src/eca/eca.controller.ts` (acuse legal del remito)
- `apps/api/src/eca/remito-pdf.service.ts` (PDF del remito)
- `apps/api/src/avisos/informe-publico.ts` (usa la zona de Buenos Aires pero con el formato de `es-AR`)

Conviene abrir una tarea aparte si se quiere unificarlas.

## Entregas anteriores que se ajustaron

- La guía de HU-20 RF-07 (paso 9) decía que `Solucionada el` se veía en formato técnico y en hora UTC. Se corrigió el texto y se volvió a sacar `imagenes/RF-07-paso-9.png`, que mostraba la fecha en formato técnico.
- La prueba `fallas-solucion` (e2e e integración) esperaba la fecha técnica en el informe; ahora espera la fecha formateada y verifica que el valor técnico ya no aparezca.

## Cómo se levanta y se prueba

```bash
npm install
npm run db:up
npm run dev          # API en 3050, web en https://localhost:8050
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-09-entrega.sh
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-09-entrega.sh --carga 200
```

Necesita los datos de demo y Chrome instalado (o `CHROMIUM_PATH`). El script crea sus cuentas, su edificio y sus fallas, las marca como solucionadas y borra lo que creó. Con `CAPTURAS=1` vuelve a sacar las cinco capturas de la guía.

## Pruebas en verde (14/12/2026)

| Corrida | Resultado |
|---|---|
| `npm run verify` | API: 126 suites, 1838 tests. Web: 55 archivos, 1107 tests |
| `npm run test:int` (PostgreSQL real) | 46 suites, 339 tests |
| `apps/api/test/informe-fechas.spec.ts` | 10 tests (formato, 24 horas, igualdad con la web, tres zonas horarias del servidor, falla vieja, falla sin solucionar). Sin el arreglo fallan 4 |
| `RF-09-entrega.sh` en el navegador | Los 4 criterios; la tarjeta y el informe muestran `14/12/2026 17:48` y la hora mostrada no es la de UTC (20:48); las 17 fallas viejas sin solucionar se ven con el formato nuevo |
| `RF-09-entrega.sh --carga 200` (entorno local) | 200 recorridos, 0 errores. `GET informe`: p95 8,3 ms, máximo 25,7 ms |
| Regresión: HU-20 `RF-07-entrega.sh` y `RF-04-entrega.sh` | Todas las verificaciones |
| Regresión: HU-06 `RF-07-entrega.sh` y `RF-08-entrega.sh` | 10 y 11 verificaciones, 0 errores |

La tarea no tiene módulo asignado, así que la regresión es la batería completa del proyecto.
