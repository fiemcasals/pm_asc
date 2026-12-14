# HU-11 · RF-20 · Entrega — El aviso aprobado también le llega a la ECA por un mensaje privado del chat

- **Tarea:** HU-11 / RF-20 — `REQ-1795892264624`
- **Rama:** `feature/hu-11-hu-11-avisos-automaticos-de-fa/req-1795892264624-el-aviso-aprobado-tambien-le-llega-a-la`
- **Script:** [RF-20-entrega.sh](RF-20-entrega.sh) · **Recorrido por la API real:** [RF-20-recorrido.cjs](RF-20-recorrido.cjs)
- **Decisión de la que sale:** [la ECA en el chat](../../decisiones/2026-11-28-eca-en-el-chat/README.md) (28/11/2026). Se apoya en [HU-11 RF-16](RF-16-entrega.md) (el mismo aviso al Firmante) y en [HU-19 RF-12](../hu-19-hu-19-chat-interno-entre-opera/RF-12-entrega.md) (la ECA dentro del chat).

## 1. Qué quedó implementado

- **Al aprobar un aviso, la ECA del edificio lo recibe por el chat.** La Secretaría (o el Administrador) aprueba en la bandeja y, además del mensaje al Firmante, **cada usuario activo de la ECA del edificio** recibe un **mensaje privado de quien aprobó**, con el mismo texto que el Firmante: la etiqueta del edificio y del equipo, el edificio, el equipo, la falla y el enlace al informe (sin contraseña, vence a los 7 días: es el mismo enlace). Lo ve en su chat, con el contador de no leídos y el aviso del navegador como cualquier mensaje.
- **La ECA sigue recibiendo todo lo de antes:** su Portal ECA (la alerta con acuse) y el correo con el PDF legal no cambian.
- **Si la ECA no tiene usuario en el chat, el aviso no se pierde:** el envío por el chat a la ECA queda **«Falló el envío»** con el motivo escrito («La ECA no tiene usuario en el chat.»; también «El edificio no tiene una ECA asignada.» o el error que haya dado el chat), el Firmante, el Portal y el correo salen igual, y la Secretaría ve el aviso «Falló el envío» en la bandeja con el botón «Reintentar envío».
- **Un reintento no repite lo que ya salió:** si el mensaje a la ECA o al Firmante ya salió, no se manda de nuevo (ni al volver a aprobar ni con «Reintentar correo»). Al corregir (por ejemplo, darle usuario a la ECA) y reintentar, sale **solo** lo que faltaba.
- **El aviso queda «Enviado» solo cuando salieron el mensaje al Firmante, el mensaje a la ECA y el correo.**

Archivos: `avisos.types.ts` (canal `chat_eca`), `avisos.service.ts` (`enviarPorChatALaEca`, `mandarAlChat` —el texto compartido con el Firmante—, `estadoTrasEnviar`), y en la web `avisos/avisos.ts` (nombra el canal: «Chat a la ECA»).

## 2. Cómo se levanta y se prueba

```bash
npm install
npm run db:up && npm run dev            # API en http://127.0.0.1:3050 (con DATABASE_APP_PASSWORD y AUTH_JWT_SECRET en el entorno)
bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh
bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-20-entrega.sh
```

## 3. Qué datos hacen falta

Los de demo (`RF-02-datos-demo.sh` de HU-04): `demo.admin`, `demo.secretaria`, `demo.firmante`, `demo.eca` (de «ECA Demo») y `rt.beto`, clave `Demo-Clave-2026`. El recorrido arma dos edificios de prueba con su terna, una ECA temporal de otra empresa y una ECA temporal que se da de alta en medio, y lo borra todo al terminar.

**Cómo se reconoce a la ECA del aviso:** el aviso lleva el nombre de la **empresa de la terna** del edificio, y los destinatarios son los usuarios con rol «eca» **de esa empresa, con el nombre exacto** (el mismo criterio del aislamiento entre ECA, HU-15: «MAICON» no es «MAICON Mantenimiento»). Si el nombre de la terna no coincide con el de ningún usuario ECA, el aviso queda «Falló el envío» con el motivo.

## 4. Qué endpoints o pantallas toca

- `POST /api/avisos/:id/aprobar`: ahora manda también el mensaje del chat a la ECA.
- `POST /api/avisos/:id/reintentar-email`: el estado del aviso cuenta el mensaje a la ECA.
- `GET /api/avisos`: los envíos traen el canal `chat_eca` (uno por usuario de la ECA) con su `mensajeChatId`.
- Pantallas: la bandeja de avisos (Secretaría › Avisos a la ECA), que nombra el canal nuevo «Chat a la ECA»; el Chat de la ECA (HU-19 RF-13).

## 5. Cómo se corre integrado

```bash
bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-20-entrega.sh
```

Medido el 30/11/2026:

| Qué | Resultado |
|---|---|
| `RF-20-entrega.sh` | **15 bien, 0 mal, 0 omitidos** |
| Pruebas nuevas | 19 unitarias (`avisos-chat-eca.spec.ts`), 10 por HTTP con roles reales (`avisos-chat-eca.e2e-spec.ts`), 7 contra PostgreSQL real (`avisos-chat-eca.int-spec.ts`) |
| API (unitarias y por HTTP) | tipos bien · **1786/1786** (antes 1757; las 29 nuevas) · avisos 166/166 |
| Integración con PostgreSQL | las del chat y los avisos por el chat: **122/122** · completa: 297 bien y 36 mal, **las mismas 36 de siempre** (8 archivos, por los datos de ejemplo que retiró HU-08 RF-06) |
| Web | tipos bien · **1072/1072** |
| Recorrido por la API real (`RF-20-recorrido.cjs`) | 22 comprobaciones, ninguna falla |
| Pruebas de mutación | 16 cambios deliberados (el mensaje a la ECA, el reintento, el estado del aviso, a quién le llega, la etiqueta, el canal en la web): los 16 hacen fallar alguna prueba |

| Condición de aprobación | ¿Cubierta? | Cómo se comprobó |
|---|---|---|
| 1. Al aprobar, un usuario de la ECA recibe en el chat un mensaje privado de quien aprobó, con la etiqueta del edificio y del equipo, la falla y el enlace | Sí | unitaria · e2e (lo lee con su propia sesión: sale a nombre de la Secretaría o del Administrador, con etiqueta, falla y enlace, y le suma un no leído) · int (fila en `chat_mensajes` de cada usuario de la ECA; otra ECA y un Técnico no la ven, ni por la API ni con la conexión de la aplicación) · recorrido |
| 2. ECA sin usuario en el chat: «Falló el envío» con el motivo, el Portal y el correo salen igual, y la Secretaría puede reintentar sin duplicar | Sí | unitaria (motivo exacto; sin ECA asignada; sin chat; quien aprobó no encontrado; error del chat) · e2e · int (usuarios dados de baja, se reintenta y sale una sola vez a cada uno y el del Firmante no se repite) · recorrido (una ECA sin usuarios a la que se le da de alta uno y se reintenta) |
| 3. Un reintento no manda de nuevo el mensaje a la ECA ni al Firmante que ya salió | Sí | unitaria (volver a aprobar y «Reintentar correo», y los cruces: salió uno y falló el otro) · e2e · int (cuenta las filas de `chat_mensajes`) |
| 4. La ECA abre el enlace y ve la foto y el informe firmado; vence a los 7 días | Sí | e2e (abre sin sesión, ve el informe, `410` pasado el vencimiento) · int · recorrido (el mismo enlace que el del Firmante) |
| 5. Las pruebas de avisos y del chat siguen en verde y hay nuevas de 1 a 3 | Sí | Tabla de arriba |

## 6. Qué quedó afuera y qué se asumió

- **«Un usuario de la ECA» se hizo «cada usuario activo de la ECA».** La tarjeta dice «un usuario»; elegir uno solo era arbitrario (¿cuál?, ¿y si está de vacaciones?). Si la ECA tiene tres usuarios, los tres reciben el mensaje y la bandeja muestra tres envíos «Chat a la ECA». **Si el cliente prefiere uno solo**, es un cambio chico en `enviarPorChatALaEca`.
- **El mensaje a la ECA «salió» si le llegó a alguno de sus usuarios.** Si le llega a uno y a otro no, el aviso queda «Enviado» y el fallo queda registrado en la bandeja. Un reintento no se lo manda de nuevo a nadie, ni siquiera al que había fallado (si el mensaje a la ECA ya salió, no se repite). Es lo que dice el criterio 3 y evita duplicados; el costo es que un usuario que falló no lo recibe solo. Con usuarios activos y contactos del chat, falla muy poco.
- **Avisos aprobados antes de esta tarea** no tienen ningún envío por el chat a la ECA (no existía) y **no se les exige**: «Reintentar correo» los deja «Enviado» si el correo sale. Volver a aprobar uno que figura «Falló el envío» sí le manda el mensaje a la ECA.
- **Sin SMTP el correo «no sale» (queda «no_configurado») y el aviso queda «Enviado»**, como antes. En ese caso un reintento vuelve a registrar un envío «no_configurado», pero no manda ningún correo.
- **Hubo que adaptar los archivos de prueba de avisos existentes** porque cambió a propósito lo que verificaban («aprobar manda dos envíos»): `avisos-chat.spec`, `avisos-chat.e2e-spec` (su prueba de «la ECA no recibe nada por el chat», de HU-19 RF-12, que ahora dice lo contrario), `avisos.e2e-spec`, `avisos-persistencia.e2e-spec` y `avisos-chat.int-spec` (que ahora crea el usuario de la ECA). Se conservó lo que verifican (cuenta los mensajes **al Firmante**, y los de la ECA aparte) y los ayudantes de las pruebas (`avisos-chat-doble.ts`, `avisos-chat-e2e.ts`) saben de la ECA.
- **Las 36 pruebas de integración que ya fallaban en `dev`** (ver arriba) siguen igual y **no se pueden ver** por esas fallas: entre ellas hay dos de avisos (`avisos-persistencia.int-spec` y `alertas-avisos.int-spec`) que ya estaban rotas y que no se pueden usar para comprobar esta tarea.
- **La bandeja todavía habla de WhatsApp** en su texto y su cartel: lo limpia HU-11 RF-18. Aquí solo se nombra el canal nuevo (probado con la prueba de la web; no se sacó captura porque esta tarea es del servidor).
- **El código de WhatsApp sigue en el repositorio** hasta HU-11 RF-17, que ahora depende de esta tarea (decisión del 28/11/2026).
