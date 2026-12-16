# HU-20 · RF-08 — Ampliar los mapas de la Capital Federal a toda la provincia de Buenos Aires

**Historia de Usuario:** HU-20: Observaciones y correcciones
**Requerimiento:** RF-08 (`REQ-1797258032370`)
**Depende de:** RNF-02 (`REQ-1797342616931`, los archivos), RO-02 (`REQ-1797342156027`, la carpeta del servidor) y HU-16 RF-03 (el mapa base).

> ⚠️ **No integrar a `testing` hasta que RO-02 esté hecha y los dos archivos estén subidos al servidor.** La app pide `/mapa/archivos/provincia-ba.pmtiles` y `/mapa/archivos/sin-senal.pmtiles`. Sin ellos, quien no tenga un mapa bajado ve «El mapa no está disponible».
>
> ⚠️ **Falta el criterio 7** (cuadros por segundo en un Android de gama baja): necesita un celular. Cómo medirlo, abajo.

## Qué quedó implementado

Los mapas del Mapa del RT, el Semáforo, la Vista Mapa, el alta, la ficha y «Mapa sin conexión» cubren el recuadro de la provincia (-63.4, -41.1, -56.6, -33.2) y siguen abriendo donde abrían.

| Situación del celular | Qué lee el mapa |
|---|---|
| Sin mapa bajado, con conexión | La provincia del servidor, por pedidos de rango |
| Con el paquete nuevo bajado (49,7 MB), con conexión | Lo guardado; al servidor le pide solo los mosaicos que no tiene |
| Con el paquete nuevo, sin señal | Solo lo guardado: todas las calles en CABA, conurbano y La Plata; rutas, localidades y costa en el resto |
| Con el mapa viejo de CABA bajado (10,7 MB), con conexión | Lo guardado para CABA y el servidor para el resto. Avisa que hay una versión nueva |
| Con el mapa viejo, sin señal | Solo CABA, sin poder salir de su recuadro |

Sin señal, el paquete se dibuja en **doble capa**: la base de zoom 0 a 10 se estira y el detalle de zoom 11 a 15 va encima donde lo hay. Con una sola capa, fuera de la zona de detalle el mapa quedaba gris desde el zoom 11.

## Cómo se levanta y cómo se prueba

```bash
npm ci
npm run mapa:provincia   # una vez: deja ~320 MB en apps/web/public/mapa/archivos/ (ver RNF-02-entrega.md)
npm run db:up && npm run dev
```

Para probar sin señal hace falta la app compilada: `npm run build -w apps/web && npm run preview -w apps/web` (https://localhost:4173).

```bash
npm run verify   # tipos + API + web + scripts
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-08-entrega.sh
```

### Criterio 7: medir en el celular

1. Seguir [la guía de Android](../../android/INSTALAR-Y-PROBAR-EN-ANDROID.md) hasta abrir la app en el celular.
2. En «Mapa sin conexión», bajar el mapa y poner el celular en modo avión.
3. En la PC: `chrome://inspect` › **inspect** › ⋮ › Más herramientas › Rendering › **Frame rendering stats**.
4. Acercar en el conurbano (por ejemplo San Justo) hasta zoom 13 y arrastrar 10 segundos seguidos.
5. Anotar el promedio de cuadros por segundo, el modelo del celular y la versión de Android.

Si da **30 o más**, el criterio se cumple. Si da menos, la tarea pide reemplazar la doble capa por el cartel «Sin señal: calles con detalle solo en CABA, conurbano y La Plata»: ese cambio **no está programado**.

## Qué datos hacen falta

Los de demo de HU-04 RF-02 (`demo.secretaria`, `demo.admin`, `rt.beto`; clave `Demo-Clave-2026`). El script de entrega los carga y los borra. El recorrido crea un edificio en Mar del Plata («DEMO RF08 …»), que se borra con ellos.

## Qué endpoints o pantallas toca

Ningún endpoint de la API cambia. Pantallas: las seis de arriba. Archivos estáticos que pide la web:

| Pedido | Cuándo |
|---|---|
| `GET /mapa/archivos/provincia-ba.pmtiles` con `Range` | Mapa con conexión |
| `GET` y `HEAD /mapa/archivos/sin-senal.pmtiles` | Descarga, tamaño y aviso de versión nueva |
| `GET /mapa/caba.pmtiles` | Ya no lo pide. Queda para los celulares con la versión anterior |

## Cómo se corre integrado

```bash
BASE_URL=http://127.0.0.1:3050 WEB_URL=https://localhost:4173 \
  bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-08-entrega.sh [--carga 5] [--sin-navegador]
```

Tarda unos 16 minutos, casi todos en el navegador. Corre las pruebas del mapa, comprueba el encabezado y el peso de los dos archivos, busca «Mapa de CABA» en la app y en los documentos, y recorre las pantallas con Playwright ([RF-08-navegador.cjs](RF-08-navegador.cjs)). La «franja gris» se mide contando píxeles del color de fondo del tema; el primer paso corta los mosaicos a propósito para comprobar que la medición la detecta.

Última corrida completa (16/12/2026): recorrido con 39 comprobaciones bien y 0 mal. Con `--carga 3`, desde entrar a «Mapa sin conexión» hasta ver el mapa dibujado: promedio 642 ms, p95 765 ms (PC de escritorio y servidor local: no dice nada de la velocidad en un celular).

## Condiciones de aprobación

| # | Condición (resumida) | ¿Cubierta? | Cómo se comprobó |
|---|---|---|---|
| 1 | Se recorre toda la provincia, sin salir del borde ni franja gris | Sí | Alta, ficha, Semáforo, Mapa del RT y «Mapa sin conexión»: los 4 bordes, gris máximo 0,03 % |
| 2 | Con conexión, calles en La Plata, Mar del Plata y Bahía Blanca | Sí | Zoom 15, gris 0,00 %, y capturas con nombres de calles |
| 3 | Abren donde abrían | Sí | Alta y «Mapa sin conexión» en (-34.615, -58.435) zoom 11; RT en sus edificios |
| 4 | Pin a mano fuera de la Capital, visible en los demás mapas | Sí | Edificio en -38.005, -57.557: ficha, Vista Mapa y Semáforo |
| 5 | Descarga de 60 MB o menos; sin señal, detalle y resto sin blancos | Sí | 49,7 MB; 5 lugares sin señal, gris máximo 0,01 % |
| 6 | Quien tenía el mapa viejo ve el aviso y le sigue funcionando | Sí | Mapa viejo cargado en la caché: aviso, 4 bordes de CABA sin señal, actualización y Mar del Plata sin señal |
| 7 | 30 cuadros por segundo en un Android de gama baja | **No medido** | Hace falta el celular |
| 8 | Ninguna pantalla dice «Mapa de CABA»; README, manual y guía hablan de la provincia | Sí, menos el PDF del manual | Texto y etiquetas de cada pantalla; documentos revisados |

## Qué quedó afuera y qué se asumió

- **El PDF del manual (`docs/manual/MANUAL-DE-USO.pdf`) no se regeneró**: sigue diciendo «CABA» y «10,7 MB». El programa con el que se armó no está en el repositorio. El `.md` y el `.html` sí están actualizados, y la captura de «Mapa sin conexión» es nueva.
- **Con conexión, quien bajó el paquete no lee todo del servidor** (decisión de esta entrega; la tarea no lo aclaraba). Sin ese orden, o se gastaban datos en lo ya guardado, o en Mar del Plata no se veían calles aunque hubiera conexión.
- **La búsqueda automática de direcciones sigue siendo solo de CABA** (HU-01 RF-07). Fuera de la Capital el punto se marca a mano; el formulario de alta lo dice. Con «…, Mar del Plata» en la dirección responde que no la encontró y no mueve el pin. Una dirección sin localidad que exista también en CABA se ubica en CABA.
- **Se corrigió una franja gris que ya pasaba**: con el mapa viejo, al arrastrar hasta el borde sur de CABA se veía gris, porque el mapa dejaba pasar 300 m del límite del archivo.
- **«Dirección (CABA)» pasó a «Dirección»** en el alta. La marca «AGC · CABA» del menú, el título del README y la descripción de la app no se tocaron: hablan del organismo y del negocio, no del mapa.
- **`/mapa/caba.pmtiles` sigue en el repositorio** para los celulares con la versión anterior.
- **Probado solo en Chrome de escritorio** (también con pantalla de 360 px), sobre HTTP en `127.0.0.1`. No se probó en un Android real ni en iPhone. El «sin señal» es el de Playwright (`setOffline`), no un celular en modo avión.
- **RO-02 sin verificar**: se desarrolló contra los archivos generados en local; el servido desde la carpeta del servidor no se comprobó.
