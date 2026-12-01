# HU-09 · Entrega — RF-03: el Portal ECA y la vista de firma usan el mes actual en hora de Buenos Aires

- **Requerimiento:** HU-09 / RF-03 — `REQ-1796084995247`
- **Rama:** `feature/hu-09-hu-09-portal-de-monitoreo-de-c/req-1796084995247-fix-el-portal-eca-y-la-vista-de-firma-us`
- **Script:** [RF-03-entrega.sh](RF-03-entrega.sh)

## 1. Qué pasaba

Se encontró el 30/11/2026 a las 21:25 (hora de Buenos Aires), cuando en UTC ya era 1/12:

- **El Portal ECA consultaba siempre noviembre.** `GET /api/eca/cobertura`, `/maquinas` y `/alertas` tenían `'2026-11'` como mes por
  defecto. Desde el 1/12 la ECA veía su flota vacía (total 0, verificado).
- **El mes de cada máquina y de cada visita se calculaba en UTC.** Entre las 21:00 y las 24:00 del último día de cada mes, para la API ya
  era el mes siguiente. El período por defecto de la liquidación también estaba en UTC, mientras que el mes del recargo se calculaba en hora
  de Buenos Aires: esas noches, el recargo del 45 % no se cobraba.
- **Varias pruebas dependían del día en que se corrían.** Desde las 21:00 del 30/11 fallaban 11 tests de la API (`paradas-alertas-eca`,
  `informe-firmante` y `firmante-persistencia`); se verificó que también fallaban sobre el commit anterior a HU-07 RF-08. Con el reloj del
  1/12 a las 00:30 fallaban 51.

## 2. Qué quedó implementado

- **`mesEnZona(instante)`** (`semaforo.logic.ts`): el mes `AAAA-MM` de un instante en hora de Buenos Aires.
- **Portal ECA:** sin `?mes`, usa el mes actual en hora de Buenos Aires (controlador y servicio).
- **Vista de firma:** el mes de cada máquina y el mes con que se guarda cada visita salen de `mesEnZona`.
- **Liquidación:** el período por defecto usa `mesEnZona`, igual que el mes del recargo.
- **Pruebas que no dependen del día:**
  - `test/reloj.ts` (`fijarReloj`) y `test/reloj-fijo.setup.ts`, registrado en la configuración de Jest. La suite corre con la fecha
    fijada en el 25/11/2026 12:00 (hora de Buenos Aires), el mes del semillero de ejemplo, y el tiempo sigue pasando desde ahí.
  - Se puede correr en otro momento con `RELOJ_FIJO`.
  - El borde del mes lo prueba `test/mes-buenos-aires.e2e-spec.ts`, que mueve el reloj.
- **El semillero de máquinas de ejemplo no cambió** (sigue en noviembre). Se probó pasarlo al mes actual y no sirve: el día 1 de un mes sus
  visitas quedan en el futuro y fallan las pruebas que miden la antigüedad (los avisos de 24 y 48 h y el plazo de 5 días hábiles), con 31
  fallas en lugar de 14. Por eso la condición 4 se reescribió: la suite fija su fecha, y el borde del mes se prueba aparte.

## 3. Condiciones de aprobación

| # | Cómo se verifica |
|---|---|
| 1 | `mes-buenos-aires.e2e-spec`, criterio 1: la cobertura y las alertas sin `?mes` dan `2026-11` el 30/11 a las 22:00 y `2026-12` el 01/12 a las 00:30 (hora de Buenos Aires). |
| 2 | Ídem, criterio 2: la visita del 30/11 a las 22:00 se guarda en noviembre, igual que la máquina, y sigue después de reiniciar. Sin el arreglo, 1 y 2 fallan. |
| 3 | `RF-03-entrega.sh`, sección 3: `'2026-11'` sólo aparece en las 5 máquinas del semillero de ejemplo. |
| 4 | Sección 4: la suite completa, 1798/1798, con la fecha por defecto y con `RELOJ_FIJO=2026-12-01T02:00:00Z` (30/11 23:00). |

## 4. Pruebas

| Comando | Resultado |
|---|---|
| `RF-03-entrega.sh --carga 3` | 5 ok, 0 con error |
| `npm test -w apps/api` | 119 suites, 1798 tests (3 nuevos), con los dos relojes |
| `npm run test:int` (PostgreSQL) | sólo fallan las 6 suites de HU-08 RF-11, como antes |
| `npm test -w apps/web` | 1075/1075 |

## 5. Qué quedó afuera o se asumió

- **Las pruebas de integración** (`jest.int.config.js`) corren con la fecha real: usan datos que crean en el momento, no el semillero.
- **Las máquinas de ejemplo del semillero son de noviembre.** Sin base de datos (desarrollo sin `npm run db:up`), desde diciembre no se ven
  en el mes actual. Con base no existen (HU-08 RF-06).
- **Una visita queda en el mes de su fecha.** Con el ciclo mensual, al empezar un mes las máquinas vuelven a «Pendiente de Visita»: es el
  comportamiento de siempre, ahora calculado en hora de Buenos Aires.
