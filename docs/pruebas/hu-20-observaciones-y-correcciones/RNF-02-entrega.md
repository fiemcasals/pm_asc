# HU-20 · RNF-02 — Generar los dos archivos del mapa: la provincia en línea y el paquete sin señal

**Historia de Usuario:** HU-20: Observaciones y correcciones
**Requerimiento:** RNF-02 (`REQ-1797342616931`)
**Tipo:** No funcional. Es una de las tareas en que se partió RF-08 («Ampliar los mapas de la Capital Federal a toda la provincia de Buenos Aires»): ésta sólo produce los archivos. Subirlos al servidor es RO-02 y usarlos en la app es RF-08.

## Qué quedó implementado

Un solo comando, `npm run mapa:provincia`, arma con el programa oficial `pmtiles` los dos archivos del mapa de la provincia de Buenos Aires y los deja en `apps/web/public/mapa/archivos/` (git la ignora):

| Archivo | Qué trae | Medido (compilación Protomaps del 15/12/2026) |
|---|---|---|
| `provincia-ba.pmtiles` | La provincia entera, zoom 0 a 15. Es el mapa con conexión. | 265.729.909 bytes = **253,4 MiB** |
| `sin-senal.pmtiles` | La provincia hasta zoom 10, más el detalle de zoom 11 a 15 en CABA, conurbano y Gran La Plata. Es lo que el celular baja para usar el mapa sin señal. | 52.082.233 bytes = **49,7 MiB** |
| `LEEME.txt` | De qué compilación salieron, con qué licencia (ODbL, OpenStreetMap) y cómo subirlos al servidor. | 1.338 bytes |

El script se apoya en `pmtiles extract` y `pmtiles merge` (versión 1.31.2). Antes de dar los archivos por buenos hace **13 verificaciones** y, si alguna falla, no reemplaza nada de lo que ya estaba:

- Los dos archivos: zoom 0 a 15 y el recuadro de la provincia (-63.4, -41.1, -56.6, -33.2) en el encabezado.
- Pesos: la provincia, menos de 300 MiB; el paquete sin señal, 60 MiB o menos. Se miden en MiB (1 MiB = 2²⁰ bytes), el mismo cálculo que usa la app.
- Mosaicos: en línea, zoom 14 con contenido en La Plata, Mar del Plata y Bahía Blanca; sin señal, zoom 15 con contenido en CABA y La Plata, y Mar del Plata con contenido a zoom 10 y **vacío** a zoom 11 (el detalle no llega hasta ahí: es lo que mantiene el paquete en ~50 MiB).

La corrida tarda ~50 s y baja ~320 MB. La compilación de Protomaps (`--build AAAAMMDD`) se elige sola (la última) o se indica.

## Cómo se levanta y cómo se prueba

Hace falta Internet, `npm ci` hecho y el programa `pmtiles` 1.31.2 ([descarga](https://github.com/protomaps/go-pmtiles/releases)), en el PATH o indicado con `--pmtiles <ruta>` o con la variable `PMTILES_BIN`.

```bash
npm run mapa:provincia                                  # la última compilación, en apps/web/public/mapa/archivos/
npm run mapa:provincia -- --build 20261214              # una compilación puntual
npm run mapa:provincia -- --salida deploy/mapa          # otra carpeta
npm run mapa:provincia -- --pmtiles C:\bin\pmtiles.exe  # si el programa no está en el PATH
npm run mapa:provincia -- --ayuda
```

Las pruebas:

```bash
npm run test:scripts        # 30 pruebas del script, sin red (el CLI y Protomaps se simulan): ~0,2 s
npm run verify              # typecheck + las pruebas de la API (1.852) y de la web (1.127) + las 30 del script
bash docs/pruebas/hu-20-observaciones-y-correcciones/RNF-02-entrega.sh             # el recorrido completo, con el CLI y la compilación reales
bash docs/pruebas/hu-20-observaciones-y-correcciones/RNF-02-entrega.sh --carga 3   # ... y además genera los archivos 3 veces y mide
```

`npm run test:scripts` quedó dentro de `npm run verify`.

**En el servidor (RO-02):** generar con `--salida deploy/mapa` y **no** dejar los archivos dentro de `apps/web/public/`. Esa carpeta se copia entera a `dist/` cuando se arma la web, y los ~320 MB terminarían dentro de la imagen de Docker, que es justo lo que RO-02 evita. En el repo no pasa nada: `archivos/` está ignorada y el `globPatterns` del service worker (`apps/web/vite.config.ts`) no incluye `.pmtiles`, así que esos archivos nunca se precachean.

## Qué datos hacen falta

Ninguno de la aplicación: no hay sesión, ni base de datos, ni usuario. Sólo Internet y el programa `pmtiles`.

## Qué endpoints o pantallas toca

Ninguna pantalla y ningún endpoint de la API. Lo único «servido» es la carpeta `public/`, que el servidor de la web entrega como estático:

| Método y ruta | Qué responde |
|---|---|
| `GET /mapa/archivos/provincia-ba.pmtiles` con `Range: bytes=0-6` | `206`, `Content-Range: bytes 0-6/265729909`, `Accept-Ranges: bytes`, y los 7 bytes «PMTiles» |
| `GET /mapa/archivos/sin-senal.pmtiles` con `Range: bytes=0-6` | `206`, `Content-Range: bytes 0-6/52082233`, «PMTiles» |
| `GET /mapa/caba.pmtiles` | Sigue donde estaba (11.190.165 bytes): no se tocó |

Archivos que cambian: `scripts/mapa/provincia.mjs` (el script), `scripts/mapa/provincia-lib.mjs` (medidas, mosaicos, textos), `scripts/mapa/provincia.test.mjs` (pruebas), `package.json` (`mapa:provincia`, `test:scripts`, y éste dentro de `verify`), `.gitignore` (`apps/web/public/mapa/archivos/`) y `apps/web/src/mapa/archivo-en-el-repositorio.test.ts` (ver «Qué quedó afuera»).

## Cómo se corre integrado

```bash
PMTILES_BIN=/ruta/a/pmtiles bash docs/pruebas/hu-20-observaciones-y-correcciones/RNF-02-entrega.sh
```

Corre, en orden: las 30 pruebas del script; los **cuatro errores** (sin el programa, compilación que ya no existe, sin conexión, argumento inválido), comprobando que cada uno corta con un mensaje que dice qué hacer y no deja archivos; la **generación real** en la carpeta por defecto con sus 13 verificaciones; las comprobaciones de **git** (la carpeta se ignora, `git status` queda limpio, `caba.pmtiles` sigue versionado); y el pedido **por rangos al servidor de Vite** (sin HTTPS, en `127.0.0.1:8061`, se cierra solo).

Qué datos deja: ninguno. Si los archivos ya estaban en `apps/web/public/mapa/archivos/` no los pisa y comprueba los que hay; lo que crea, lo borra al terminar. Con `--carga N` repite la generación N veces en una carpeta temporal y reporta cuántas fallaron, el promedio y la más lenta.

Resultado en la máquina de desarrollo (Windows 11, Node 24.19, pmtiles 1.31.2, compilación `20261215`): **21 bien, 0 mal**; con `--carga 2`, 2 corridas de 50 s cada una, 0 fallas.

## Qué quedó afuera y qué se asumió

- **No sube nada a ningún servidor ni cambia la app**: eso es RO-02 y RF-08. La app todavía lee sólo `/mapa/caba.pmtiles`.
- **MB y MiB.** La tarea habla de «unos 265 MB» y «unos 52 MB» (decimal, como los muestra el CLI); los límites (300 y 60) se miden en MiB, que es más estricto y es lo que muestra la app. En la corrida: 265,7 MB = 253,4 MiB y 52,1 MB = 49,7 MiB.
- **Compilación de Protomaps.** Se midió con la del 15/12/2026; las mediciones de la planificación usaban la del 14/12/2026 y daban lo mismo (±1 %). La del 25/11/2026, que usa `caba.pmtiles`, ya no existe en Protomaps (404): sólo guardan las recientes. Por eso `LEEME.txt` recomienda guardar una copia de los dos archivos generados fuera del servidor.
- **Un cambio mínimo en una prueba de RF-06.** `archivo-en-el-repositorio.test.ts` exigía que `.gitignore` no tuviera ninguna regla sobre `public/mapa`, para proteger `caba.pmtiles`. Ahora permite exactamente la regla de `archivos/` y comprueba que no puede alcanzar al archivo de CABA, que está un nivel más arriba. Sin ese ajuste `npm test` fallaba.
- **El servidor de desarrollo se probó sin HTTPS.** En esa máquina no hay certificados locales y `npm run certs` instala una autoridad de certificados en el sistema, así que el script de entrega levanta Vite sin HTTPS. El servido de archivos estáticos no depende de eso.
- **Sólo se probó en Windows.** El script no tiene nada específico de Windows (usa `path` y `spawn`), pero no se corrió en Linux ni en macOS, ni dentro del VPS.
- **Una versión distinta del CLI no corta**: avisa y sigue. Lo que sí corta es que el programa no exista.
- **Los puntos de control** de las verificaciones son los centros de La Plata, Mar del Plata, Bahía Blanca y el Obelisco. Si Protomaps cambiara algo y alguna verificación fallara sin motivo, los valores están en `scripts/mapa/provincia-lib.mjs`.
- **Pruebas de integración de QA.** Quedaron preparadas con sus pasos (se corren contra `dev` con todo mergeado, con el script de arriba). La condición 7 se prueba contra el servidor de desarrollo; contra el servidor desplegado no se puede hasta que RO-02 deje la carpeta montada y alguien suba los archivos.
