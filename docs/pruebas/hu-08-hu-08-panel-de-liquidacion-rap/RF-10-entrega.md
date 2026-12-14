# HU-08 · Entrega — RF-10: los scripts de entrega usan equipos que existen

- **Requerimiento:** HU-08 / RF-10 — `REQ-1795879393954`
- **Rama:** `feature/hu-08-hu-08-panel-de-liquidacion-rap/req-1795879393954-fix-los-scripts-de-entrega-que-prueban-l`
- **Tabla antes/después y hallazgos:** [docs/decisiones/2026-11-30-scripts-de-entrega-con-equipos-propios/README.md](../../decisiones/2026-11-30-scripts-de-entrega-con-equipos-propios/README.md)
- **Script:** [RF-10-entrega.sh](RF-10-entrega.sh)

## 1. Qué quedó implementado

- **`docs/pruebas/_comun/datos-propios.sh`**, una biblioteca para que los scripts de entrega armen sus propios edificios, máquinas y ternas
  (por la API, como la Secretaría, o en la base para los que levantan su propia API). También cargan las visitas que necesitan, con un
  informe del RT o una visita fallida, y al terminar borran todo.
- **21 scripts `RF-0X-entrega.sh`** de HU-05, HU-06, HU-08, HU-10, HU-11 y HU-17, y **2 de capturas `.cjs`** (HU-11 RF-14, HU-12 RF-03), ya
  no nombran las máquinas de ejemplo retiradas. Lo único que cambió en cada uno es el equipo; cada `RF-0X-entrega.md` lo dice.
- **`apps/api/test/edificio-prueba.ts`**: `avisos-persistencia.int-spec` y `fallas-persistencia.int-spec` arman su propio edificio con su
  terna y lo borran al terminar.
  - La ECA tiene usuario porque, sin él, el aviso aprobado queda en «Falló el envío» (HU-11 RF-20).
  - `fallas-persistencia` ya no usa como Firmante al usuario `gonza`, que borraba al empezar y al terminar.

## 2. Condiciones de aprobación

| # | Condición | Cómo se verifica |
|---|---|---|
| 1 | Cada script que nombraba esas máquinas termina con 0 errores o tiene el motivo escrito | `RF-10-entrega.sh`, sección 1: corre los 20 (y HU-08 RF-05 aparte, en dos fases). **10 terminan con 0 errores** (antes, 1). Los otros tienen la causa en su cabecera, en su `RF-0X-entrega.md` y en la tabla. |
| 2 | Usan un equipo que existe, propio o de los datos de demo, sin dejar datos ni depender de otro script | Sección 2. Cada script crea y borra su edificio; los de capturas usan uno de los datos de demo. Después de toda la corrida, 0 edificios «DP …» y 0 usuarios temporales. Las dos pruebas de integración pasan dos veces seguidas sin dejar filas. |
| 3 | No se quita ninguna comprobación | Sección 3: ningún script tiene menos `pass`/`fail` que en `dev`. Sólo cambian el equipo y su terna, y en 4 scripts la consulta se acota a sus propios equipos (ver la tabla). |
| 4 | Tabla antes/después y `git grep` sin scripts | La tabla está en `docs/decisiones/2026-11-30-…`. Sección 4: `git grep -E "MAQ-(CORRIENTES\|SANTAFE\|CALLAO)"` en `docs/pruebas` no devuelve ningún script. |

## 3. Cómo se prueba

```bash
npm ci && npm run db:up
npm run build -w apps/api
DATABASE_URL=postgres://ascensores:ascensores_dev@127.0.0.1:5433/ascensores DATABASE_APP_PASSWORD=<la del .env> API_PORT=3050 node apps/api/dist/main.js
bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh            # otra terminal
DATABASE_URL=… DATABASE_APP_PASSWORD=… bash docs/pruebas/hu-08-hu-08-panel-de-liquidacion-rap/RF-10-entrega.sh [--carga 3]
```

Con la API **recién arrancada**: HU-06 RF-06 lo exige (ya lo hacía) y corre primero.

## 4. Pruebas

| Comando | Resultado |
|---|---|
| `npm test -w apps/api` | 117 suites, 1791 tests en verde |
| `npx jest --config jest.int.config.js test/avisos-persistencia test/fallas-persistencia` (PostgreSQL real) | 3/3, dos veces seguidas, sin dejar filas |
| `npm run test:int` completo | De 9 archivos con fallas a 7: las 6 suites de HU-08 RF-11 y `alertas-payload-fotos` (de HU-10 RF-09) |
| `RF-10-entrega.sh --carga 2` | ver la evidencia en el Test de la app |

## 5. Qué quedó afuera o se asumió

- **Las 6 suites de integración que fallan por la misma causa** pasaron a **HU-08 RF-11** (REQ-1796068672996).
- **Los scripts que fallan por otras causas no se actualizaron**: son de antes del login, o la API cambió después. Actualizarlos es cambiar
  lo que prueban. Son HU-06 RF-01, RF-03 y RF-04; HU-08 RF-01 y RF-03; HU-10 RF-04; la parte de WhatsApp de HU-11 RF-03, RF-05 y RF-14; y
  el `--carga` de HU-17 RF-08.
- **«Advertencia» no se puede producir con datos reales** → **HU-07 RF-08** (REQ-1796069211848). Lo pide HU-05 RF-01 y RF-02.
- **Hallazgos** (en la tabla, sección «Lo que se encontró»):
  - checklist de alerta que ningún flujo carga;
  - avisos de plazo y paradas que quedan en memoria al borrar un edificio;
  - scripts que borran a `gonza` o dejan a `rt.beto` sin poder ingresar;
  - pruebas de integración que dejan datos.
- **Los dos scripts de capturas no se corrieron enteros** (necesitan la web compilada y un navegador). Sí se probó que encuentran la máquina
  de los datos de demo.
