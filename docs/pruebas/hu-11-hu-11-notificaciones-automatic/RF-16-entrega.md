# HU-11 · RF-16 · Entrega — Los avisos aprobados por la Secretaría llegan al Firmante por el chat interno

- **Tarea:** HU-11 / RF-16 — `REQ-1795872286993`
- **Rama:** `feature/hu-11-hu-11-avisos-automaticos-de-fa/req-1795872286993-los-avisos-aprobados-por-la-secretaria-l`
- **Script:** [RF-16-entrega.sh](RF-16-entrega.sh) · **Guía visual con capturas:** [RF-16-aviso-por-el-chat.md](RF-16-aviso-por-el-chat.md)
- **Decisión de la que sale:** [retiro de WhatsApp](../../decisiones/2026-11-28-retiro-de-whatsapp/README.md) y [la ECA en el chat](../../decisiones/2026-11-28-eca-en-el-chat/README.md)

## 1. Qué quedó implementado

- **Al aprobar un aviso, el Firmante lo recibe por el chat.** La Secretaría (o el Administrador) aprueba en la bandeja y el Firmante del edificio recibe un **mensaje privado de quien aprobó**, con la etiqueta del edificio y del equipo (HU-19 RF-07), el edificio, el equipo, la falla y el enlace al informe (sin contraseña, vence a los 7 días). Aparece en su lista de conversaciones con el contador de no leídos.
- **Ya no sale ningún WhatsApp al aprobar.** El código de WhatsApp sigue en el repositorio, sin usarse, hasta la tarea siguiente (HU-11 RF-17). Los envíos de WhatsApp de avisos viejos se siguen leyendo.
- **Si el Firmante no puede recibirlo, el aviso no se pierde:** queda «Falló el envío» con el motivo escrito (por ejemplo «El Firmante no tiene usuario en el chat.» o «El edificio no tiene un Firmante asignado.»), conserva quién aprobó, y volver a aprobarlo manda sólo lo que no salió.
- **Un reintento no repite lo que ya salió:** si el mensaje del chat salió pero el correo falló, «Reintentar correo» no vuelve a mandar el mensaje, y el aviso pasa a «Enviado» si el correo sale.
- **La etiqueta es un adorno:** si el chat no la acepta, o el edificio no está en la base por su dirección **exacta**, el mensaje sale igual, sin etiqueta y con el edificio escrito en el texto. Una falla crítica no queda sin salir por eso.
- **La ECA no cambia:** sigue recibiendo el aviso por su Portal ECA y por correo con el PDF legal. Su mensaje por el chat es HU-11 RF-20 (decisión del 28/11/2026).

Archivos: `avisos.types.ts` (canal `chat_firmante`, `mensajeChatId`, `QuienAprueba`), `avisos.service.ts` (`enviarPorChat`, `estadoTrasEnviar`; se quitó el envío por WhatsApp y `resolverTelefonoEca`), `avisos.controller.ts` (pasa el id y el rol de quien aprueba), y en la web `avisos/avisos.ts` (nombra el canal nuevo: «Chat al Firmante»).

## 2. Cómo se levanta y se prueba

```bash
npm install
npm run db:up && npm run dev            # API en http://127.0.0.1:3050
bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh
npm run build -w apps/web && npm run preview -w apps/web     # https://localhost:4173
bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-16-entrega.sh
```

## 3. Qué datos hacen falta

Los de demo (`RF-02-datos-demo.sh` de HU-04): `demo.admin`, `demo.secretaria`, `demo.firmante` y `rt.beto`, clave `Demo-Clave-2026`. El recorrido arma un edificio de prueba con su terna y lo borra al terminar.

**Cómo se reconoce al Firmante:** el aviso lleva el nombre del Firmante de la **terna** del edificio, y ese nombre tiene que ser el **usuario** del Firmante en la aplicación. Si en la terna figura un nombre que no es un usuario (por ejemplo «Ing. Pérez»), el aviso queda «Falló el envío» con el motivo, no se pierde.

## 4. Qué endpoints o pantallas toca

- `POST /api/avisos/:id/aprobar`: ahora manda el mensaje del chat (y el correo); ya no el WhatsApp. El cuerpo con `telefonoEca` y `telefonoFirmante` se acepta y se ignora.
- `POST /api/avisos/:id/reintentar-email`: el estado del aviso cuenta el mensaje del chat.
- `GET /api/avisos`: los envíos traen el canal `chat_firmante` y el `mensajeChatId`.
- Pantallas: la bandeja de avisos (Secretaría › Avisos a la ECA), con la etiqueta «Chat al Firmante»; el Chat Operativo del Firmante.

## 5. Cómo se corre integrado

```bash
bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-16-entrega.sh
bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-16-entrega.sh --carga 30
```

Medido el 28/11/2026:

| Qué | Resultado |
|---|---|
| `RF-16-entrega.sh --carga 30` | **14 bien, 0 mal, 0 omitidos** |
| Pruebas nuevas | 17 unitarias (`avisos-chat.spec.ts`), 7 por HTTP con roles reales (`avisos-chat.e2e-spec.ts`), 5 contra PostgreSQL real (`avisos-chat.int-spec.ts`) |
| `npm run verify` | Tipos bien · API **1722/1722** (24 nuevas) · web **1049/1049** |
| Recorrido con Playwright | 14 comprobaciones, 4 capturas |
| Carga: 30 avisos aprobados seguidos | 0 fallidos · 30 mensajes en el chat del Firmante, 30 enlaces distintos · aprobar: promedio 71 ms, p95 88 ms |

| Condición de aprobación | ¿Cubierta? | Cómo se comprobó |
|---|---|---|
| 1. Al aprobar, el Firmante recibe en el chat un mensaje privado de quien aprobó, con la etiqueta del edificio y del equipo, la falla y el enlace, y queda registrado quién aprobó y cuándo | Sí | `avisos-chat.spec` · `avisos-chat.e2e-spec` (lo lee con su propia sesión) · `avisos-chat.int-spec` (fila en `chat_mensajes`) · recorrido con Playwright · capturas |
| 2. Un edificio cuyo Firmante no tiene usuario en el chat: «Falló el envío» con el motivo, no se pierde, se puede reintentar | Sí | `avisos-chat.spec` (motivo exacto) · e2e (el Firmante deja de ser contacto) · int (usuario dado de baja, se reintenta y sale una sola vez) |
| 3. La ECA lo recibe por Portal y correo, y ningún mensaje del aviso va a la ECA por el chat | Sí | e2e (la ECA sigue sin acceso al chat, 403; el correo sale) · el script comprueba que `AvisosService` ya no llama a WhatsApp |
| 4. Reintento con el correo caído y el mensaje ya salido: no se repite el mensaje | Sí | unitaria (por `reintentarEmail` y por aprobar de nuevo) · e2e · int (cuenta las filas de `chat_mensajes`) |
| 5. El Firmante abre el enlace sin contraseña y ve la foto y el informe; vence a los 7 días | Sí | e2e (abre sin sesión, ve la foto, `410` pasado el vencimiento) · Playwright (abre el enlace del mensaje) |
| 6. Las pruebas de avisos y del chat siguen en verde y hay nuevas de 1, 2 y 4 | Sí | Tabla de arriba |

## 6. Qué quedó afuera y qué se asumió

- **Hubo que adaptar 7 archivos de prueba existentes (31 pruebas fallaban), porque cambió a propósito lo que verificaban:** aprobar ya no manda WhatsApp. En cada una se **conservó lo que verifica** (el token y su vencimiento, el reintento sin duplicar, la persistencia al reiniciar, el estado del aviso) y se cambió el canal: `avisos.e2e-spec`, `avisos-enlace.spec`, `informe-aviso.e2e-spec`, `pdf-legal-email.e2e-spec`, `avisos-persistencia.e2e-spec`, `aviso-fallo-posterior.e2e-spec` (RF-14) y `whatsapp-proveedor.e2e-spec` (RF-08, criterio 3). Dos casos para tener presentes:
  - **RF-14 (el proveedor informa un fallo tardío):** como aprobar ya no manda WhatsApp, esas pruebas arman el aviso «como lo dejaba aprobar() antes de RF-16» (`avisos-viejo-whatsapp.ts`) y siguen cuidando que un aviso viejo refleje lo que el proveedor informe. El reintento de un aviso viejo ahora sale por el chat y el correo. **Esas pruebas se retiran con el código de WhatsApp en RF-17.**
  - **RF-08, criterio 3:** antes comprobaba que sin plantilla el envío quedaba «no_configurado» en el historial; ahora comprueba que aprobar no manda ni intenta ningún WhatsApp.
- **El texto de la bandeja todavía habla de WhatsApp** («aprobá el envío del WhatsApp y el correo…», el cartel «WhatsApp no configurado»). Se ve en las capturas. Lo limpia HU-11 RF-18, que es la tarea de las pantallas.
- **El código de WhatsApp sigue** (conector, rutas `/api/whatsapp/*`, historial, variables de entorno) hasta HU-11 RF-17.
- **Tres pruebas de integración que ya estaban rotas en `dev`** (dos en `avisos-persistencia.int-spec` y una en `fallas-persistencia.int-spec`) dan 404 porque usan `MAQ-CORRIENTES-M1`, una máquina de ejemplo que HU-08 RF-06 retiró de la API en vivo. Se verificó que fallan igual **sin** estos cambios. Es el mismo problema de los scripts de entrega viejos y se sumó a la tarea HU-08 RF-10.
- **`npm run test:int` completo no se corrió:** sólo `avisos-chat.int-spec` (5 de 5) y los dos archivos de arriba para comprobar que ya estaban rotas.
- **Etiqueta del edificio sólo por dirección exacta:** una dirección que es prefijo de otra no etiqueta (rotularía mal). Si el aviso lleva una dirección que no coincide al carácter con la del edificio, el mensaje sale sin etiqueta.
- **Sin SMTP el correo «no sale» pero el aviso queda «Enviado»** (es el comportamiento de antes: «no configurado» no cuenta como fallo). Se ve en las capturas: «Correo a la ECA: no salió — El correo no está configurado (SMTP)».
- **Avisos en memoria de la API:** si se borran filas de `avisos_falla` por fuera de la aplicación, la API en marcha las sigue mostrando hasta que se reinicie. Las corridas de prueba esperan a que termine el guardado en segundo plano antes de limpiar.
- **Observación ajena a la tarea:** el usuario de demo `secretaria1` tiene el nombre «Laura Secretar�a» guardado con el carácter de reemplazo (U+FFFD), y así se ve en la lista del chat. Es un dato de la base local, no del código.
