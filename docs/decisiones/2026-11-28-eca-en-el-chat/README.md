# Decisión del 28/11/2026: la ECA entra al chat interno

**Decidió:** German (todos los roles del proyecto), el 28/11/2026, al preguntársele qué hacer con la ECA en el chat: *«Que entre ECA al chat»*.
**Qué es la ECA:** Empresa Conservadora Aliada, la que mantiene los ascensores. Figura en la terna de cada edificio (RT, Firmante y ECA, HU-02).

## Qué cambia

Hasta hoy el criterio 7 de HU-19 decía: *«Las empresas conservadoras (ECA) y personas ajenas no tienen acceso a este chat interno.»* Y HU-11 y HU-11 RF-16 daban por hecho que la ECA recibía los avisos de fallas críticas sólo por su Portal ECA y por correo (*«a confirmar por el cliente»*). Con esta decisión:

1. **La ECA entra al chat, sólo en conversaciones privadas.** Nunca en el grupo general.
2. **El aviso de falla crítica aprobado también le llega a la ECA por el chat**, además del Portal ECA (alerta con acuse) y del correo con el PDF legal, que se mantienen (el correo es la constancia legal).

## Diseño propuesto (lo eligió quien escribió las tareas; el cliente lo tiene que confirmar)

La decisión de German fue «que entre la ECA». **Los límites son una propuesta conservadora**, para que el aislamiento entre ECA (HU-15) no se rompa por el chat:

| Pregunta | Propuesta | Por qué |
|---|---|---|
| ¿La ECA ve el grupo general? | **No.** | El grupo habla de todos los edificios y de todas las ECA, con fotos. Es justo lo que HU-15 prohíbe que una ECA vea. |
| ¿Con quién habla una ECA? | Con la Secretaría, el Administrador y los Firmantes y Técnicos de calle de los edificios **en cuya terna figura su empresa**. | Es la gente con la que ya trabaja. |
| ¿Quién puede escribirle a una ECA? | Los mismos, en sentido inverso: la Secretaría y el Administrador a todas; un Firmante o un Técnico, a la ECA de sus edificios. | Idem. |
| ¿Ve a otra ECA? | **Nunca**, ni sus mensajes ni sus fotos. | HU-15. Se aplica en la API **y** en las políticas de la base (RLS), como el resto del aislamiento. |
| ¿Selector de edificio de la ECA? | Sólo los edificios de su empresa. | Idem. |
| ¿Foto de un privado con una ECA? | Sólo los dos participantes (404 a un tercero, 401 sin sesión), como HU-19 RF-05. | Sin cambios de regla. |

**Si el cliente quiere otra cosa** (por ejemplo, que la ECA vea el grupo general, o que hable con cualquier Técnico), se cambia en las condiciones de aprobación de HU-19 RF-12 y RF-13 **antes** de desarrollarlas.

## Tareas

| Tarea | Qué hace | Horas | Depende de |
|---|---|---|---|
| **HU-19 RF-12** `REQ-1795892264215` | API y base: la ECA usa las rutas del chat sólo en privado; contactos por terna; RLS; pruebas con dos ECA contra PostgreSQL real. | 12 h | HU-19 RF-07 (hecha) |
| **HU-19 RF-13** `REQ-1795892264438` | Pantalla: «Chat» en el menú de la ECA, sin grupo general; rótulo «ECA · empresa» para los demás roles. | 8 h | HU-19 RF-12 |
| **HU-11 RF-20** `REQ-1795892264624` | El aviso aprobado también le llega a la ECA por un mensaje privado del chat. | 6 h | HU-11 RF-16, HU-19 RF-12 |

**Orden de trabajo:** HU-11 RF-16 (el aviso al Firmante por el chat; no cambia) → HU-19 RF-12 → HU-19 RF-13 → HU-11 RF-20 → HU-11 RF-17 → RF-18 → RF-19 (retirar WhatsApp; **RF-17 ahora espera también a RF-20**, porque el aviso a la ECA por el chat es parte del canal nuevo).

## Texto que cambió en el tablero

Respaldo completo del texto anterior de HU-19, HU-11 y de las tareas HU-11 RF-16 a RF-19: [texto-anterior.json](texto-anterior.json).

**HU-19**

- Descripción: *«Como operario en la calle o ingeniero a cargo»* → *«Como operario en la calle, ingeniero a cargo o empresa conservadora (ECA)»*.
- Criterio 1: la sección «Chat» aparece también para las ECA, «con los límites del criterio 7».
- Criterio 2: se agregó *«La ECA sólo tiene chats privados, no el grupo general.»*
- **Criterio 7**, antes: *«Las empresas conservadoras (ECA) y personas ajenas no tienen acceso a este chat interno.»* Ahora: *«Las empresas conservadoras (ECA) entran al chat sólo en conversaciones privadas, nunca en el grupo general: una ECA habla con la Secretaría, el Administrador y los Firmantes y Técnicos de calle de los edificios en cuya terna figura su empresa, y ellos con ella. Nunca ve a otra ECA, ni sus mensajes, ni sus fotos. Las personas ajenas a la aplicación no tienen acceso a este chat interno.»*

**HU-11:** la descripción y el criterio 3 ahora dicen que la ECA recibe el aviso en su Portal, por correo **y por un mensaje privado del chat**.

**HU-11 RF-16:** ya no dice que la ECA queda fuera del chat ni «a confirmar por el cliente»; aclara que **esa tarea no toca a la ECA** y manda a RF-20. **RF-17, RF-18 y RF-19:** el chat a la ECA se suma a los canales del aviso, a las pantallas y al manual.

## Lo que costó (para no repetirlo)

Reescribir una condición de aprobación **crea tests nuevos para esa condición y deja los viejos**, que exigirían verificar un texto que ya no es cierto. Se borraron a mano 10 tests huérfanos, todos `Pendiente` y sin evidencia (RF-16 criterio 3, RF-17 criterio 2, RF-18 criterios 1 y 3, RF-19 criterio 3). Al editar criterios de una tarea, revisar siempre sus tests.

## Qué NO se decidió

- Si el cliente acepta el diseño de arriba (lo tiene que confirmar).
- Si las ECA reciben **avisos del navegador** (notificaciones) del chat: se tratan como las del resto del equipo, salvo que se diga otra cosa.
- Si la ECA ve el **teléfono y el correo** de los RT con los que habla: el chat sólo muestra nombre y rol, igual que hoy.
- Si hace falta un **acuerdo con MAICON y las otras ECA** antes de abrirles el chat (la foto obligatoria de HU-17 RF-11 sigue pendiente de confirmar con MAICON).
