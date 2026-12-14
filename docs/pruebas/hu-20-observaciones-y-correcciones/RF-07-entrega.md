# HU-20 RF-07: entrega

**Tarea:** `REQ-1797256287152`, «Convertir el aviso de falla crítica en un círculo al apretar «Entendido» y mantenerlo hasta marcar la falla como solucionada». Depende de RF-04.
**Guía con capturas:** [RF-07-aviso-hasta-solucionar.md](RF-07-aviso-hasta-solucionar.md)

## Qué quedó implementado

| Criterio de aceptación | Cómo se cumple |
|---|---|
| 1. La tarjeta aparece en cualquier sección para Secretaría y Administrador, y para el Firmante sólo la de sus edificios | El aviso se monta una vez en la pantalla principal, no dentro de cada portal |
| 2. `Entendido` la deja en un círculo 🚨 y tocarlo la vuelve a abrir | Círculo de 56 px abajo a la derecha |
| 3. Con varias fallas, `Entendido` pasa a la siguiente y el círculo cuenta las sin solucionar | `1 de N` en la tarjeta y el número en el círculo |
| 4. El círculo sigue al cambiar de sección, recargar y volver a ingresar; una falla nueva muestra la tarjeta | El «Entendido» se guarda por usuario en el informe |
| 5. La alarma se repite en Secretaría y Administrador hasta que alguien abre la alerta | La regla no cambió; ahora corre en cualquier sección. El círculo no suena |
| 6. Secretaría y Administrador la marcan como solucionada, con confirmación; queda quién y cuándo y desaparece de todas las pantallas | Endpoint nuevo, evento `falla-solucionada` por el canal en tiempo real y dos datos más en el informe. El Firmante recibe 403 |
| 7. Ni la tarjeta ni el círculo impiden usar botones ni la barra del celular | Margen al final de la página; en escritorio, además, el chat mide 40 px menos cuando está el círculo |

## Endpoints y datos

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `POST /api/fallas-criticas/informes/:id/entendido` | Secretaría, Administrador, Firmante (sólo sus edificios) | Anota que ese usuario la dio por entendida. 200 `{ "entendida": true }`; 404 si no existe; 403 si no es suya |
| `POST /api/fallas-criticas/informes/:id/solucionar` | Secretaría, Administrador | 200 `{ solucionadaPor, solucionadaEn, primera }`. Repetirlo devuelve la primera solución. 401 sin sesión, 403 los demás roles |
| `GET /api/fallas-criticas/informes` | Como antes | Ya no lista las solucionadas; agrega `entendida: true` a quien ya apretó `Entendido` |
| `GET /api/fallas-criticas/eventos` | Como antes | Evento nuevo `falla-solucionada` |
| `GET /api/fallas-criticas/informes/:id` | Como antes | Muestra `Solucionada por` y `Solucionada el` |

No hay migración: `entendidaPor`, `solucionadaPor` y `solucionadaEn` van dentro del informe que ya se guarda en `informes_falla`, así que sobreviven al reinicio de la API.

**Archivos:** API, `fallas-criticas.{controller,service,types}.ts`. Web, `fallas/AlertaFallaCritica.tsx`, `fallas/fallas.ts`, `App.tsx`, `styles.css`, `neo.css`; el aviso se sacó de `SecretariaView.tsx` y `PortalFirmante.tsx`.

## Decisiones y supuestos para revisar

- **Las fallas que ya estaban en la base** no tienen solución anotada: van a figurar en el círculo hasta que alguien las marque. Conviene que Secretaría las repase al publicar.
- `Entendido` es por cuenta. Otra pantalla de la misma cuenta que ya estaba abierta no se minimiza sola: lo hace al recargar.
- Si el pedido de `Entendido` falla (sin señal), la tarjeta vuelve a aparecer al recargar.
- No hay forma de deshacer desde la app una falla marcada por error; por eso pide confirmación.
- Las ventanas emergentes (por ejemplo `Auditar Informe y Fotos`) quedan por encima del aviso.
- En un celular, con la tarjeta abierta hay botones que necesitan desplazarse para quedar libres; `Entendido` la achica al círculo.
- El informe se abre sin sesión, como antes de esta tarea: ahora muestra también el usuario que la solucionó.

## Qué quedó afuera

- En el celular, al abrir una conversación del chat, el campo para escribir queda detrás de la barra inferior y hay que desplazar. Pasa igual sin el aviso y no se tocó.
- `docs/manual/MANUAL-DE-USO.md` todavía no describe el círculo ni `Marcar como solucionada`.

## Entregas anteriores que se ajustaron

- Las guías de HU-06 RF-01 y RF-04 y la de HU-20 RF-04 ya no dicen que `Entendido` cierra el aviso.
- Los scripts de HU-20 RF-04 y HU-06 RF-07 marcan como solucionadas sus fallas de prueba al terminar; si no, quedaban contadas en el círculo hasta reiniciar la API.

## Cómo se levanta y se prueba

```bash
npm install
npm run db:up
npm run dev          # API en 3050, web en https://localhost:8050
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-07-entrega.sh
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-07-entrega.sh --carga 200
```

Necesita los datos de demo y Chrome instalado (o `CHROMIUM_PATH`). El script crea sus cuentas, su edificio y sus fallas, las marca como solucionadas y borra lo que creó. Las fallas que ya estaban quedan sin solucionar, pero anotadas como entendidas por sus cuentas temporales.

## Pruebas en verde (14/12/2026)

| Corrida | Resultado |
|---|---|
| `npm run verify` | API: 125 suites, 1828 tests. Web: 55 archivos, 1107 tests |
| `npm run test:int` (PostgreSQL real) | 46 suites, 339 tests |
| `apps/api/test/fallas-solucion.e2e-spec.ts` | 6 tests (roles, 403, idempotencia, canal) |
| `apps/api/test/fallas-solucion.int-spec.ts` | 1 test (sigue tras reiniciar la API) |
| `RF-07-entrega.sh` en el navegador | Los 7 criterios; ningún control tapado en 1366×768, 1280×600 y 390×844, con círculo y con tarjeta |
| Chat sin el ajuste de altura | El círculo pisaba `Enviar` en 1280×720 y 1366×768; con el ajuste, en ninguna |
| `RF-07-entrega.sh --carga 200` (entorno local) | 200 recorridos, 0 errores. `entendido`: p95 3,2 ms, máximo 27,2 ms. `solucionar`: p95 4,1 ms, máximo 16,0 ms |
| Regresión: HU-20 `RF-04-entrega.sh` | Todas las verificaciones |
| Regresión: HU-06 `RF-07-entrega.sh` y `RF-08-entrega.sh` | 10 y 11 verificaciones, 0 errores |

La tarea no tiene módulo asignado, así que la regresión es la batería completa del proyecto.
