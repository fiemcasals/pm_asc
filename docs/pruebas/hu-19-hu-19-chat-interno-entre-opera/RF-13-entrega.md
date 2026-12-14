# HU-19 · RF-13 · Entrega — La ECA ve el Chat en su Portal: sus conversaciones privadas, sin grupo general

- **Tarea:** HU-19 / RF-13 — `REQ-1795892264438`
- **Rama:** `feature/hu-19-hu-19-chat-interno-entre-opera/req-1795892264438-la-eca-ve-el-chat-en-su-portal-sus-conve`
- **Script:** [RF-13-entrega.sh](RF-13-entrega.sh) · **Prueba con Playwright (celular de 360 px):** [RF-13-navegador.cjs](RF-13-navegador.cjs)
- **Decisión de la que sale:** [la ECA entra al chat](../../decisiones/2026-11-28-eca-en-el-chat/README.md) (28/11/2026). Esta tarea es **la pantalla**; el servidor y la base son [RF-12](RF-12-entrega.md) y el aviso de falla crítica a la ECA por el chat es HU-11 RF-20.

## 1. Qué quedó implementado

- **El usuario ECA ve «Chat» en el menú** (el lateral y la barra del celular) y la pantalla le muestra **sus contactos y sus conversaciones privadas**, con texto, enlaces, fotos, no leídos, contador en el menú y avisos del navegador, igual que al resto del equipo. **No tiene «Grupo General»** y no hay nada abierto hasta que elige un contacto: en una pantalla ancha ve el cartel «Elegí una conversación de la lista para empezar.».
- **Rótulo «ECA · nombre de la empresa».** Un Firmante, un Técnico, la Secretaría o el Administrador ven a las ECA que les corresponden con ese rótulo (insignia y avatar de otro color, para distinguirlas de los internos) en la lista, en la cabecera de la conversación y en la insignia de quien escribe. La API ahora trae la empresa de cada contacto ECA en `GET /api/chat/canales` (campo `eca`).
- **Escribir, fotos y estado de la conexión andan igual** (HU-19 RF-05 y RF-06): la foto se reduce en el aparato, el aviso de envío fallido y el estado de la conexión son los de siempre.
- **El selector de edificio** de la ECA ofrece solo los edificios de su empresa: sale de `GET /api/consorcios`, que para una ECA ya devuelve solo los suyos (HU-15); la pantalla no los filtra de más ni de menos.
- **El chat se puede usar en un celular de 360 px** (ver «Qué se asumió»): en una pantalla de hasta 720 px la lista de conversaciones y la conversación se ven **de a una**, con «← Conversaciones» para volver a la lista. Lo que no se ve no se marca como leído ni cuenta como «ya visto» para los avisos del navegador.

Archivos: `ChatOperativoView.tsx` (sin grupo ni conversación abierta para la ECA, rótulos, lista/conversación de a una), `etiquetaRol.ts` (`etiquetaDeContacto`), `movil.ts` y `useCelular.ts` (nuevos), `chat.css`, `ui/navegacion.ts` y `App.tsx` (ya no le quitan el chat a la ECA) y, en la API, `chat.types.ts` y `chat.service.ts` (la empresa en el canal).

## 2. Cómo se levanta y se prueba

```bash
npm install
npm run db:up && npm run dev            # API en http://127.0.0.1:3050 (con DATABASE_APP_PASSWORD y AUTH_JWT_SECRET en el entorno)
bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh
npm run build -w apps/web && npm run preview -w apps/web     # https://localhost:4173
bash docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-13-entrega.sh
```

## 3. Qué datos hacen falta

Los de demo de HU-04 RF-02 (`demo.admin`, `demo.secretaria`, `rt.beto`, `rt.carla`; clave `Demo-Clave-2026`). El recorrido crea **dos ECA temporales** («RF13 ECA A» y «RF13 ECA B»), **un Firmante para cada una** y **un edificio de cada una** con su terna (el nombre de la empresa de la terna tiene que ser exactamente el de la ECA del usuario, como se explica en [RF-12](RF-12-entrega.md)), y lo borra todo al terminar. Un usuario ECA sin empresa no tiene contactos.

## 4. Qué endpoints o pantallas toca

- Pantalla: **Chat Operativo** (menú lateral y barra del celular). Para la ECA: lista sin «Grupo General», conversaciones privadas y selector de edificio de su empresa.
- API: `GET /api/chat/canales` suma `eca` (la empresa) en el canal de cada contacto ECA. Nada más cambia en el servidor.

## 5. Cómo se corre integrado

```bash
bash docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-13-entrega.sh
```

Medido el 30/11/2026:

| Qué | Resultado |
|---|---|
| `RF-13-entrega.sh` | **14 bien, 0 mal, 0 omitidos** |
| Pruebas nuevas | 16 de la pantalla ECA y el celular (`eca.test.ts`), 7 del rótulo (`etiquetaRol.test.ts`) y 2 de la API (la empresa en el canal) |
| Web | tipos bien · **1072/1072** (antes 1049) |
| API | tipos bien · **1757/1757** (antes 1755) · integración del chat con PostgreSQL: **115/115** |
| Prueba con Playwright, 360 px (`RF-13-navegador.cjs`) | **37 comprobaciones, ninguna falla**, con 7 capturas |
| Pruebas de mutación | 30 cambios deliberados (rótulo, estado inicial de la ECA, lista y conversación de a una, lo leído, menú, estilos, API): los 30 hacen fallar alguna prueba |

| Condición de aprobación | ¿Cubierta? | Cómo se comprobó |
|---|---|---|
| 1. La ECA ve «Chat» en el menú, con sus contactos y conversaciones privadas, sin «Grupo General» | Sí | `eca.test.ts`, `navegacion.test.ts` · Playwright (barra del celular, lista sin grupo, contactos: Secretaría, Administrador y el Firmante y el Técnico de su edificio; pantalla ancha con el cartel «Elegí una conversación») · capturas 1 y 6 |
| 2. Escribir, foto y abrir una foto andan igual (foto reducida, aviso de envío fallido, estado de la conexión) | Sí | Playwright: la ECA elige edificio, escribe un texto con enlace y adjunta una foto (se reduce y sale: 900 px de ancho en pantalla), la foto se ve para ella y para el Firmante · el aviso de envío fallido y el estado de la conexión son el mismo código de RF-06 (pruebas existentes en verde) · capturas 2 y 4 |
| 3. Los demás ven a las ECA que les corresponden con «ECA · empresa», distinguidas de los internos | Sí | `etiquetaRol.test.ts` · e2e de la API (la empresa en el canal) · Playwright: el Firmante ve «ECA · RF13 ECA A» con su contador y no ve a la otra; la Secretaría ve a las dos · capturas 3 y 7 |
| 4. El selector de edificio de la ECA ofrece solo los de su empresa | Sí | Playwright: cada ECA ve solo «(Opcional) Vincular Edificio…» y el edificio de su empresa · `eca.test.ts` (la lista sale de la API sin filtrar en la pantalla) |
| 5. La web compila, sus pruebas siguen en verde y hay una prueba con Playwright, en un celular de 360 px, con una ECA y un Firmante conversando (texto y foto) y una segunda ECA que no ve nada de eso, con capturas | Sí | Tabla de arriba · capturas 1 a 7 |

Capturas (celular de 360 px salvo la 6 y la 7, de pantalla ancha):

1. [La ECA en su celular: «Comunicaciones» con su rótulo, y sus contactos, sin «Grupo General»](imagenes/RF-13-paso-1.png)
2. [La ECA le escribe al Firmante: edificio de su empresa, enlace y foto](imagenes/RF-13-paso-2.png)
3. [El Firmante ve a la ECA con el rótulo «ECA · RF13 ECA A» y el contador de un mensaje sin leer](imagenes/RF-13-paso-3.png)
4. [El Firmante lee el mensaje y la foto y responde](imagenes/RF-13-paso-4.png)
5. [La segunda ECA: su conversación vacía; no ve nada de la otra](imagenes/RF-13-paso-5.png)
6. [Pantalla ancha: la ECA sin conversación abierta («Elegí una conversación de la lista para empezar.»)](imagenes/RF-13-paso-6.png)
7. [La Secretaría ve a las ECA con su empresa y de otro color](imagenes/RF-13-paso-7.png)

## 6. Qué quedó afuera y qué se asumió

- **Hubo que hacer usable el chat en un celular, algo que la tarea no pedía pero el criterio 5 exige.** A 360 px la lista de conversaciones (280 px) dejaba la conversación cortada (se medía 382 px de ancho en una pantalla de 332): no se podía ni escribir. Se agregó la vista de a una (lista, o conversación con «← Conversaciones») para **todos los roles**; en una pantalla ancha no cambia nada. El diseño de escritorio es el de siempre.
- **Un defecto propio que encontró la prueba con Playwright, ya corregido:** el botón «← Conversaciones» se veía también en pantallas anchas, porque la clase genérica de los botones le pisaba el `display: none`. Se arregló y la prueba ahora abre una conversación en pantalla ancha y mira que no esté.
- **Lo que encontré y NO se tocó (es de otra pantalla):** a 360 px el **portal del Firmante** es más ancho que la pantalla y la barra de abajo (que para este rol tiene 6 pestañas en una grilla de 4 columnas) deja la segunda fila —donde está «Chat»— fuera de la pantalla: en la prueba el Firmante no pudo tocar «Chat» y entró por el enlace `/?chat=<conversación>`, que es lo que hace tocar un aviso del navegador. El mismo menú de 6 pestañas lo tiene ahora también la ECA, pero en su portal sí se alcanza. Conviene una tarjeta aparte para el ancho del portal del Firmante y la barra del celular.
- **No se probó en un aparato real:** es Chrome con el celular emulado (360 × 740, táctil). Los avisos del sistema al tocarlos siguen siendo de RF-10 (pendiente de confirmar a mano).
- **Textos que no se cambiaron:** el cartel de una conversación privada vacía sigue diciendo «Escribe un mensaje directo a tu compañero.» (también para una ECA). La caja de texto de un privado dice ahora «Escribe un mensaje privado…» y la del grupo, «…para el equipo…».
- **Decisiones del cliente todavía por confirmar** ([ver la decisión](../../decisiones/2026-11-28-eca-en-el-chat/README.md)): el diseño de la ECA sin grupo general y con contactos por terna, si las ECA reciben avisos del navegador del chat y si hace falta un acuerdo con MAICON y las otras ECA antes de abrirles el chat.
- **Se adaptaron 7 pruebas existentes** (4 archivos: `avisos.test.ts`, `noLeidos.test.ts`, `navegacion.test.ts` y `etiquetaRol.test.ts`) que describían el código anterior: el menú de la ECA sin chat y las que miran el texto de la pantalla (canal activo, marcar como leído, aviso del navegador, insignias); se conservó lo que verifican.
- **Integración completa con PostgreSQL:** no cambia con esta tarea (las mismas 36 pruebas que ya fallaban en `dev` por los datos de ejemplo que retiró HU-08 RF-06); las del chat dan 115/115.
