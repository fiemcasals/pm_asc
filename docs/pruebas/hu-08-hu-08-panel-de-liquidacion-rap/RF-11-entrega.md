# HU-08 · Entrega — RF-11: las pruebas de integración que usaban equipos de ejemplo prueban con un edificio propio

- **Requerimiento:** HU-08 / RF-11 — `REQ-1796068672996`
- **Rama:** `feature/hu-08-hu-08-panel-de-liquidacion-rap/req-1796068672996-fix-las-pruebas-de-integracion-que-todav`
- **Script:** [RF-11-entrega.sh](RF-11-entrega.sh)

## 1. Qué quedó implementado

Las 6 suites (`acuse-persistencia`, `acuse-unico`, `alertas-avisos`, `backoffice`, `firmante-persistencia` y `portal-eca-sesion`)
fallaban en `npm run test:int` con una base limpia: probaban con las máquinas de ejemplo (de Corrientes, Santa Fe y Callao) y con las
**alertas de ejemplo** (`ALT-CP-001` y `ALT-MAICON-001/002`), que la API con base ya no tiene (HU-08 RF-06).

Ahora cada una arma su propio equipo con `apps/api/test/edificio-prueba.ts`, por la API, como la Secretaría y el RT, y lo borra al terminar:

| Ayuda | Qué hace |
|---|---|
| `crearEdificioPrueba(…, ['M1', 'M2:hidraulico'])` | Edificio con sus máquinas (y su tipo) y su terna. |
| `crearAlertaPrueba` | Una alerta real con el id que pide la prueba (un reporte de parada del RT). |
| `fecharAlertaPrueba` | Le pone una fecha de detección vieja (el 6/11, para los avisos de 24 y 48 h). |
| `informeVisitaPrueba` / `visitaFallidaPrueba` | Visitas «Recorrida» y «Advertencia» (esta última, gracias a HU-07 RF-08). |
| `limpiarAlertasPrueba` / `limpiarVisitasPrueba` / `borrarEdificioPrueba` | Borran todo lo que cuelga de esas máquinas y alertas. |

Además:
- **Los ids de las alertas llevan el prefijo de cada suite** (`ALT-RF03-int-CP-001`), así no chocan entre suites ni entre corridas.
- **`firmante-persistencia` ya no usa ni borra al usuario `gonza`** (podía ser una cuenta real): su Firmante es temporal y con prefijo.
- **`firmante-persistencia` fija el reloj de la prueba en el 25/11** (`fijarReloj`, de HU-09 RF-03), porque necesita visitas con el plazo de 5
  días hábiles vencido y del mismo mes que la máquina, y eso a principio de mes no se puede armar con el reloj real.

## 2. Condiciones de aprobación

| # | Cómo se verifica |
|---|---|
| 1 | `npm run test:int` completo, con una base sin datos de demo: **337/337**, el primero en verde. Antes fallaban 6 archivos (33 tests). |
| 2 | Dos corridas seguidas y 2 más de carga, sin fallas. Después: 0 edificios, 0 usuarios, 0 acuses y 0 paradas de prueba. |
| 3 | Ninguna de las 6 nombra `MAQ-CORRIENTES/SANTAFE/CALLAO`, `ALT-CP/MAICON` ni `'gonza'`. El diff de cada una sólo cambia el equipo (edificio, máquinas, alertas y visitas), la terna y la limpieza; las comprobaciones son las mismas, ahora sobre los valores del equipo propio (su dirección, su edificio, el id de su visita). |

## 3. Cómo se prueba

```bash
npm run db:up
DATABASE_URL=… DATABASE_APP_PASSWORD=… bash docs/pruebas/hu-08-hu-08-panel-de-liquidacion-rap/RF-11-entrega.sh [--carga 3]
```

## 4. Pruebas

| Comando | Resultado |
|---|---|
| `RF-11-entrega.sh --carga 2` | 6 ok, 0 con error |
| `npm run test:int` | 44 suites, 337 tests, dos veces seguidas |
| `npm test -w apps/api` | 119 suites, 1798 tests |

## 5. Qué quedó afuera o se asumió

- **Quedan pruebas de integración que dejan datos** de antes (`informes.int-spec` deja visitas en `firma_visitas`). No son de esta Tarea.
- **Se esperan los valores del equipo propio**, no los del semillero: por ejemplo, `edificio: «Int-test RF04e-int-MAICON»` en lugar de
  `«Consorcio Santa Fe 3200»`. Lo que se verifica es lo mismo: que el registro lleva el edificio de la alerta.
