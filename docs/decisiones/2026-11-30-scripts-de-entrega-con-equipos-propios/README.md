# Scripts de entrega con equipos propios: HU-08 RF-10 (30/11/2026)

- **Qué se pidió:** HU-08 RF-06 retiró las máquinas de ejemplo de la API cuando corre con base (las de Corrientes, Santa Fe y Callao del
  semillero viejo), pero 21 scripts `RF-0X-entrega.sh` de `docs/pruebas` las seguían usando. Había que correr cada uno contra la API en vivo
  con los datos de demo, separar los que fallaban por eso y cambiarles el equipo, sin quitar ni aflojar ninguna comprobación. También había
  que arreglar dos pruebas de integración que fallaban por lo mismo.
- **Resultado:**
  - Los 21 scripts y los 2 de capturas (`.cjs`) ya no nombran ninguna máquina retirada. `git grep -E "MAQ-(CORRIENTES|SANTAFE|CALLAO)"` en
    `docs/pruebas` no devuelve ningún script, sólo documentos `.md`.
  - **10 scripts terminan con 0 errores.** Antes era 1.
  - Los demás fallan por **otras causas, anteriores a esta Tarea**, escritas en la cabecera de cada uno y en la tabla.
- **Pruebas de integración:** `avisos-persistencia` y `fallas-persistencia` arman su propio edificio (`apps/api/test/edificio-prueba.ts`)
  y pasan, también dos veces seguidas. Otras 6 suites fallan por lo mismo y pasaron a **HU-08 RF-11** (REQ-1796068672996).

## Cómo se hizo: `docs/pruebas/_comun/datos-propios.sh`

Cada script arma sus propios edificios, máquinas y ternas **por la API**, como lo haría la Secretaría. Si necesita una visita, la carga el RT
con un informe de visita (queda «Recorrida» con su fecha, su inspector y sus fotos) o con una visita fallida. Al terminar borra todo:
- el edificio, por la API, para que la vista de firma lo saque en el momento;
- por SQL, lo que guarda el id de la máquina como texto (informes de falla, paradas, avisos, acuses, visitas, remitos, reclamos…);
- los usuarios temporales.

Todo lo que crea lleva el prefijo `DP <SCRIPT>` en el nombre del edificio y `dp.<script>.` en los usuarios. Si una corrida se corta, la
siguiente borra primero lo que quedó.

- `dp_usuario_si_falta`: para los scripts que entran con un usuario de nombre fijo que los datos de demo no crean (`demo.rt`). Lo crea
  sólo si no existe y borra sólo el que creó.
- `dp_edificio_sql`: para los scripts que levantan su propia API (HU-11 RF-11 y RF-14). El edificio se crea en la base antes de arrancarla.

**Lo único que cambió en cada script es el equipo**: la máquina, el edificio y su terna, con los mismos usuarios que ya usaba. En tres
casos, además, la consulta se acota a sus propios equipos, porque la base tiene también los de los datos de demo:
- HU-05 RF-01 y RF-02: el listado del monitoreo se filtra por la ECA propia;
- HU-08 RF-05: los avisos de plazo que se comparan son los de sus máquinas;
- HU-17 RF-03: los reportes de parada que se cuentan son los de su máquina.

La comprobación es la misma, sobre su propio equipo.

## La tabla

Corrida el 30/11/2026 contra la API compilada de la rama (`node apps/api/dist/main.js`, con PostgreSQL de `npm run db:up` y los datos de
`RF-02-datos-demo.sh` de HU-04), con `BASE_URL=http://127.0.0.1:3050`. «Antes» es la versión de `dev` (420329b6); «después», la de esta
rama. Todos los «después» se corrieron dos veces seguidas con el mismo resultado, y la base quedó sin ningún dato `DP` ni usuario `dp.`.

| Script | Antes (bien / con error) | Después | ¿Fallaba por la máquina? | Lo que queda y por qué |
|---|---|---|---|---|
| HU-05 RF-01 | 9 / 13 | **20 / 2** → **22 / 0** con HU-07 RF-08 | Sí | — (las 2 pedían un equipo en «Advertencia», que desde HU-07 RF-08 deja la visita fallida) |
| HU-05 RF-02 | 4 / 15 | **11 / 8** → **16 / 3** con HU-07 RF-08 | Sí | 2 por el checklist de la alerta, que ningún flujo carga; 1 por la foto de cables vacía, que la API ya no acepta (HU-18 RF-02). Las 5 de «Advertencia» pasan desde HU-07 RF-08 |
| HU-06 RF-01 | 1 / 7 | 1 / 7 | No | Es de antes del login y del cuerpo nuevo del informe: 401 |
| HU-06 RF-02 | 0 / 1 | **5 / 0** | Sí (y `demo.rt`, que los datos de demo no crean) | — |
| HU-06 RF-03 | 0 / 25 | 0 / 25 | No | Entra como Secretaría; desde HU-06 RF-06 sólo el RT registra fallas: 403 |
| HU-06 RF-04 | 1 / 9 | 1 / 9 | No | Registra la falla sin sesión: 401 |
| HU-06 RF-05 | 2 / 8 | **10 / 0** | Sí | — |
| HU-06 RF-06 | 10 / 3 | **13 / 0** | Sí | — (como ya pedía, con la API recién arrancada: exige que no haya fallas en memoria) |
| HU-06 RF-07 | 4 / 1 | **10 / 0** | Sí | — |
| HU-08 RF-01 | 0 / 9 | 0 / 9 | No | Entra con `x-user-name`, de antes del login: 401 |
| HU-08 RF-03 | 4 / 7 | 4 / 7 | No | Ídem, 401 |
| HU-08 RF-04 | 7 / 9 | **14 / 2** | Sí | Las 2 cuentan todas las máquinas de la base, que con los datos de demo son más de 5 |
| HU-08 RF-05 | `antes`: 0 / 5 | **`antes` 5 / 0 · `despues` 6 / 0** | Sí | — (dos fases con un reinicio de la API en el medio) |
| HU-10 RF-04 | 1 / 8 | 1 / 8 | No | Usa las alertas de ejemplo `ALT-CP-001`, `ALT-MAICON-001/002`, que tampoco existen con base, y entra al Portal ECA sin sesión (401) |
| HU-11 RF-03 | 0 / 2 | 3 / 3 | Sí | Canal de WhatsApp: el envío manual sin sesión (401) y el historial de WhatsApp después de aprobar (el aviso hoy sale por el chat; el retiro de WhatsApp, HU-11 RF-17 a RF-19, está en pausa) |
| HU-11 RF-05 | 0 / 1 | **12 / 2** | Sí | Ídem: envíos e historial de WhatsApp |
| HU-11 RF-06 | 0 / 1 | **11 / 0** | Sí | — |
| HU-11 RF-11 | 3 / 7 | **10 / 0** | Sí | — |
| HU-11 RF-14 | 0 / 1 | 7 / 6 | Sí | Ídem: es el WhatsApp que el proveedor informa fallido después |
| HU-17 RF-03 | 5 / 4 | **9 / 0** | Sí | — |
| HU-17 RF-08 | verde (modo normal) | verde (modo normal) | Sólo en `--carga` | `--carga` manda los informes sin sesión: 401 |

Los dos scripts de capturas (`HU-11 RF-14-capturas.cjs` y `HU-12 RF-03-capturas.cjs`) usan ahora la M1 de «DEMO Corrientes 100», el
edificio de los datos de demo que tiene a `rt.beto` de RT. No se corrieron enteros: necesitan la web compilada y un navegador. Sí se probó
que encuentran la máquina.

## Lo que se encontró y no es de esta Tarea

1. **Ningún flujo deja una máquina en «Advertencia».** Una visita fallida no cambia el estado de la máquina; sólo existía en el semillero.
   Por eso el backoffice nunca muestra una advertencia y «Reclamar a Admin» siempre contesta 409. → **HU-07 RF-08** (REQ-1796069211848),
   ya resuelto: la visita fallida deja las máquinas del edificio en «Advertencia».
2. **Ningún flujo carga el checklist de una alerta.** El backoffice lo lee de `alertaCritica.checklist`, que sólo tenía el semillero: con
   datos reales, el visor de HU-05 muestra siempre el checklist vacío.
3. **Borrar un edificio no saca de la memoria de la API sus avisos de plazo ni sus reportes de parada**, hasta que se reinicia. La bandeja
   de la Secretaría muestra avisos de un edificio que ya no existe.
4. **Scripts que tocan usuarios que pueden ser reales** (ya lo hacían; no son el equipo, así que no se cambiaron):
   - HU-06 RF-04 y RF-05 borran y recrean `gonza` y `otro.firmante`.
   - HU-06 RF-05 deja a `rt.beto`, que es de los datos de demo, sin poder ingresar (`password_hash='sin-login'`). Después de correrlo,
     cualquier script que entre como `rt.beto` (los dos de capturas, por ejemplo) falla hasta volver a correr `RF-02-datos-demo.sh`.
   - `fallas-persistencia.int-spec` borraba `gonza` al empezar y al terminar; eso sí se arregló, porque ahí el Firmante era parte del equipo.
5. **Pruebas de integración que dejan datos**:
   - `firma_visitas` de `RF01inf-int-*`;
   - acuses de `H17RF09-int-*`;
   - la de HU-10 RF-09 (`H10RF09-int`), que ya volvió a desarrollo por eso.
6. **Seis scripts son de antes del login o de cambios posteriores de la API** (HU-06 RF-01, RF-03 y RF-04; HU-08 RF-01 y RF-03;
   HU-10 RF-04). Actualizarlos es cambiar lo que prueban: si se quieren en verde, son Tareas aparte.

## Cómo se vuelve a correr

```bash
npm run db:up
bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh   # con la API levantada
export BASE_URL=http://127.0.0.1:3050
bash docs/pruebas/hu-06-hu-06-gestion-de-fallas-critic/RF-06-entrega.sh       # primero: pide la API sin fallas en memoria
bash docs/pruebas/hu-06-hu-06-gestion-de-fallas-critic/RF-05-entrega.sh       # cualquiera de los demás
# HU-11 RF-11 y RF-14 levantan su propia API: necesitan DATABASE_URL y DATABASE_APP_PASSWORD en el entorno.
# HU-08 RF-05: … RF-05-entrega.sh antes; reiniciar la API; … RF-05-entrega.sh despues
```
