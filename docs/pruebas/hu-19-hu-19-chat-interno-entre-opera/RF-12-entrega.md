# HU-19 · RF-12 · Entrega — La ECA entra al chat: sólo conversaciones privadas con la Secretaría, el Administrador y la gente de sus edificios

- **Tarea:** HU-19 / RF-12 — `REQ-1795892264215`
- **Rama:** `feature/hu-19-hu-19-chat-interno-entre-opera/req-1795892264215-la-eca-entra-al-chat-solo-conversaciones`
- **Script:** [RF-12-entrega.sh](RF-12-entrega.sh) · **Recorrido por la API real:** [RF-12-recorrido.cjs](RF-12-recorrido.cjs)
- **Decisión de la que sale:** [la ECA entra al chat](../../decisiones/2026-11-28-eca-en-el-chat/README.md) (28/11/2026). **Esta tarea es sólo el servidor y la base:** la pantalla de la ECA es HU-19 RF-13 y el aviso de falla crítica a la ECA por el chat es HU-11 RF-20.

## 1. Qué quedó implementado

- **La ECA usa las rutas del chat, pero sólo en privado.** Hasta ahora recibía 403 en todo el chat. Ahora `GET /api/chat/canales`, `GET /api/chat/mensajes`, `POST /api/chat/mensajes`, la foto, `GET /api/chat/no-leidos` y `POST /api/chat/lecturas` andan para ella con sus conversaciones privadas, igual que para el resto (texto, enlaces, foto con las reglas de HU-19 RF-05, no leídos y avisos).
- **Nunca el grupo general.** Pedir el grupo (con o sin decir «global»), escribirle o marcarlo leído responde **403**; su lista de conversaciones no lo trae; lo que se escribe ahí no le suma no leídos ni le llega como aviso; la foto de un mensaje del grupo le da 404.
- **Con quién habla una ECA** (los contactos salen de la terna de los edificios, HU-02): la Secretaría, el Administrador y los **Técnicos de Calle y Firmantes de los edificios en cuya terna figura su empresa**. Nunca otra ECA, ni la gente de edificios que no son de su empresa. Si escribe a alguien que no es su contacto: **400** («El destinatario no existe o no es un contacto del chat») y no se guarda nada.
- **Y al revés:** un Técnico o un Firmante ve a la ECA de la terna de **sus** edificios (y puede escribirle); la Secretaría y el Administrador ven a todas. Un Técnico o un Firmante no ve a las ECA de otros edificios ni puede escribirles.
- **La foto de un privado con una ECA** sólo la ven sus dos participantes: un tercero (otra ECA, un Firmante ajeno, la Secretaría) recibe 404 y sin sesión 401, como en HU-19 RF-05.
- **La base también la limita** (migración `041_chat_eca`, políticas RLS): una ECA sólo ve los mensajes **privados** donde es emisora o destinataria (ninguno del grupo, ni de otra ECA); sólo escribe **como ella misma, en un privado y a un contacto suyo** (la regla está en la base: `chat_eca_puede_escribirle`); y sólo lleva su propia lectura de privados. Si falla la API, la base no abre nada.
- **Una ECA sin empresa** (usuario con rol `eca` y sin ECA cargada) **no tiene con quién hablar**, ni siquiera con la Secretaría: es lo mismo que pasa con el resto de la aplicación, que sin empresa no le muestra nada (HU-15).

Archivos: `chat.repository.ts` (`ROLES_INTERNOS_DEL_CHAT`, `ROLES_DEL_CHAT` con la ECA, `contactosPosibles`, la foto del grupo cerrada a la ECA, y la misma regla en el repositorio en memoria con `setTernas`), `chat.service.ts` (`exigirGrupo`, lista de conversaciones y no leídos sin el grupo para la ECA), `chat.types.ts` (`QuienChatea`, `TernaChat`) y `migrations.ts` (`041_chat_eca`).

## 2. Cómo se levanta y se prueba

```bash
npm install
npm run db:up && npm run dev            # API en http://127.0.0.1:3050 (con DATABASE_APP_PASSWORD y AUTH_JWT_SECRET en el entorno)
bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh
bash docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-12-entrega.sh
```

## 3. Qué datos hacen falta

- **Para el recorrido:** los de demo de HU-04 RF-02: la ECA «ECA Demo» (`demo.eca`) con edificios cuyos Técnicos son `rt.ana` y `rt.beto` y cuyo Firmante es `demo.firmante`, y «ECA Otra» con un edificio de `rt.carla`. El recorrido crea una ECA temporal de «ECA Otra» y la borra, junto con los mensajes que escribe. Clave de demo: `Demo-Clave-2026`.
- **Cómo se reconoce a quién pertenece cada edificio** (igual que en el resto de la aplicación, `usuario_asignado_en_edificio`): el **nombre de la empresa de la terna** tiene que ser **exactamente** el de la ECA del usuario (mayúsculas incluidas: «MAICON» no es «MAICON Mantenimiento»), y el **nombre o el correo del Técnico y del Firmante de la terna** tiene que ser su **usuario** en la aplicación. Si en la terna figura «Ing. Pérez» y no un usuario, esa persona no es contacto de la ECA (y la ECA no es contacto suyo).

## 4. Qué endpoints o pantallas toca

- Rutas existentes, ahora abiertas al rol `eca` (sin grupo general): `GET /api/chat/canales`, `GET /api/chat/mensajes?sala=<id>`, `POST /api/chat/mensajes` (sólo `tipoSala: "directo"`), `GET /api/chat/mensajes/:id/foto`, `GET /api/chat/no-leidos`, `POST /api/chat/lecturas`.
- Cambia lo que **ven los demás**: `GET /api/chat/canales` de un Técnico, un Firmante, la Secretaría o el Administrador incluye a las ECA que les corresponden.
- **No toca pantallas**: «Chat» en el menú de la ECA y el rótulo «ECA · empresa» son HU-19 RF-13. Hasta entonces la ECA no puede usar el chat desde la web (la API ya la deja).

## 5. Cómo se corre integrado

```bash
bash docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-12-entrega.sh
```

Medido el 30/11/2026:

| Qué | Resultado |
|---|---|
| `RF-12-entrega.sh` | **14 bien, 0 mal, 0 omitidos** |
| Pruebas nuevas | 23 unitarias (`chat-eca.spec.ts`), 10 por HTTP con roles reales y dos ECA (`chat-eca.e2e-spec.ts`), 17 contra PostgreSQL real (`chat-eca.int-spec.ts`, con la seguridad por filas puesta) |
| API (unitarias y por HTTP) | **1755/1755** (antes 1722; las 33 nuevas) · chat: 366/366 · tipos bien |
| Integración con PostgreSQL | chat: **115/115** · completa: 290 bien y 36 mal, **las mismas 36 de siempre** (8 archivos, por los datos de ejemplo que retiró HU-08 RF-06: `acuse-persistencia`, `acuse-unico`, `alertas-avisos`, `avisos-persistencia`, `backoffice`, `fallas-persistencia`, `firmante-persistencia`, `portal-eca-sesion`) |
| Web | tipos bien · **1049/1049** (no cambia) |
| Recorrido por la API real (`RF-12-recorrido.cjs`) | 34 comprobaciones, ninguna falla |
| Pruebas de mutación | 34 cambios deliberados a las reglas: los 34 hacen fallar alguna prueba (ver abajo) |

| Condición de aprobación | ¿Cubierta? | Cómo se comprobó |
|---|---|---|
| 1. Contactos de la ECA: Secretaría, Administrador y Técnicos y Firmantes de los edificios de su empresa, y nadie más | Sí | unitaria (7) · e2e · int (dos ECA, un edificio de cada una; también con la ECA de otra empresa, sin empresa y con un integrante dado de baja) · recorrido |
| 2. Grupo general: 403 y ni un mensaje | Sí | unitaria · e2e (leerlo, escribirle, marcarlo leído, y que no le sume ni le avise) · int · recorrido |
| 3. Privado en los dos sentidos (texto, enlaces, foto, no leídos, avisos); a quien no es contacto, 400 y nada guardado | Sí | unitaria · e2e · int (con lecturas en la base) · recorrido |
| 4. Los demás ven a las ECA de sus edificios (la Secretaría y el Administrador, a todas) y pueden escribirles | Sí | unitaria · e2e · int · recorrido (rt.ana ve a demo.eca y no a la otra; rt.carla al revés) |
| 5. Foto de un privado con una ECA: tercero 404, sin sesión 401 | Sí | unitaria · e2e · int · recorrido |
| 6. Base de datos: la ECA sólo ve los privados donde es emisora o destinataria y ninguno del grupo; prueba con dos ECA | Sí | int: consulta con la conexión de la aplicación y el contexto de la ECA (con dos ECA), y los intentos de escribir de más rechazados por la base |
| 7. Las pruebas de HU-19 y HU-15 siguen en verde y hay pruebas nuevas de 1 a 6 con dos ECA | Sí | Tabla de arriba |

**Pruebas de mutación (34).** En la primera pasada 30 se detectaron y 4 no: dos cambios que ampliaban lo que ve la ECA en la consulta de contactos pasaban sin que nada fallara **porque la seguridad por filas de `roles_edificio` ya los tapaba** (la regla estaba repetida y una de las dos no se probaba sola); otro dejaba a la ECA escribir en el grupo si nombraba a un contacto válido (sólo lo impedía que faltaba destinatario); y el último tenía mal armado el texto del cambio. Se agregaron pruebas que cada una prueba su capa (la consulta de contactos con todas las filas visibles; escribir en el grupo nombrando a un contacto; un mensaje «del grupo» que nombra a la ECA como destinataria no se le muestra) y se rehicieron los cuatro: **los 34 se detectan.** Un caso se dejó fuera adrede: sacar de la consulta de la foto la condición «el grupo no es de la ECA» no se puede ver contra la base, porque la seguridad por filas ya oculta esas filas; sí lo cubre la prueba unitaria del repositorio en memoria.

## 6. Qué quedó afuera y qué se asumió

- **El diseño es una propuesta que el cliente tiene que confirmar** ([decisión del 28/11/2026](../../decisiones/2026-11-28-eca-en-el-chat/README.md)): sin grupo general, contactos por terna, sin ver a otra ECA. Si el cliente quiere otra cosa (por ejemplo que la ECA vea el grupo), cambia en las condiciones de esta tarea y de HU-19 RF-13 **antes** de seguir.
- **Pendiente de la decisión y asumido igual que para el resto del equipo:** las ECA reciben **avisos del navegador** del chat como los demás; el chat sólo muestra **nombre y rol** (no el teléfono ni el correo de los RT); no se resolvió si hace falta un acuerdo con MAICON y las otras ECA antes de abrirles el chat.
- **No se tocó la seguridad por filas del equipo interno.** Para el Técnico, el Firmante, la Secretaría y el Administrador la base sigue dejando ver todos los mensajes del chat por su rol y es la API la que filtra a sus participantes (como antes de esta tarea). La regla nueva de la base es para la ECA, que es la que no debe ver nada ajeno por HU-15.
- **Un usuario ECA sin empresa no tiene contactos** (decisión conservadora, ver arriba). Se puede cambiar si el cliente quiere que hable al menos con la Secretaría.
- **Hubo que adaptar 11 archivos de prueba existentes** porque cambió a propósito lo que verificaban («la ECA recibe 403 en todo el chat»): `chat.e2e-spec`, `chat-secretaria` (unitaria, e2e e int), `chat-avisos` (e2e e int), `chat-fotos.e2e-spec`, `chat-no-leidos` (e2e e int), `chat-validacion.e2e-spec` y `avisos-chat.e2e-spec` (HU-11 RF-16, que ahora comprueba que **al aprobar un aviso la ECA no recibe nada por el chat**: eso es HU-11 RF-20). En cada una se conservó lo que se verifica (el grupo cerrado, los permisos, que no le llegue nada del aviso) y se cambió lo que decidió el cliente. Otros cinco archivos sólo cambiaron por detalles de la firma: `avisos.e2e-spec`, `informe-aviso.e2e-spec`, `chat-validacion.spec` y `chat-validacion.int-spec` llaman a `listarContactos`/`esContacto`, que ahora reciben a quien pide (su rol y su empresa), y el ayudante `avisos-chat-e2e.ts` sigue armando los contactos sólo con el equipo interno.
- **Las 36 pruebas de integración que ya fallaban en `dev`** (ver arriba) siguen igual: no son de esta tarea.
- **Trampa al escribir la migración:** `String.replace` de JavaScript convierte `$$` en `$`; las funciones de PostgreSQL con `AS $$ … $$` se rompen en silencio al editarse con ese método. Se detectó por la propia prueba de integración (la migración fallaba al aplicarse).
