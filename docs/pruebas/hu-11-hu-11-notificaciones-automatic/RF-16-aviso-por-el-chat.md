# HU-11 · RF-16 · Guía visual — El aviso de falla crítica le llega al Firmante por el chat

Capturas hechas con Playwright por [RF-16-navegador.cjs](RF-16-navegador.cjs) (escritorio, 1280 × 900), con un edificio de prueba que se borra al terminar. El elemento de cada paso está resaltado en rosa.

**Antes de empezar:** datos de demo de HU-04 RF-02 (`bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh`), la API y la web compilada (`npm run build -w apps/web && npm run preview -w apps/web`, https://localhost:4173). Usuarios: `demo.secretaria` y `demo.firmante`, clave `Demo-Clave-2026`.

## Paso 1 · Secretaría › Avisos a la ECA: el aviso espera su revisión

Entrá como `demo.secretaria` › **Secretaría (Edificios y Máquinas)** › solapa **Avisos a la ECA**. Cuando el RT informa una falla crítica, el aviso aparece **«Pendiente de revisión»** y todavía no salió ningún mensaje.

![El aviso pendiente de revisión en la bandeja](imagenes/RF-16-paso-1.png)

**Qué tenés que ver:** el aviso del edificio con «Pendiente de revisión», la falla («Botón de PARE: Falla») y el botón **Aprobar y enviar**.

## Paso 2 · Aprobar y enviar

Tocá **Aprobar y enviar**. El aviso pasa a **Enviado**.

![El aviso enviado, con el chat al Firmante y el correo a la ECA](imagenes/RF-16-paso-2.png)

**Qué tenés que ver:** «Aprobado por demo.secretaria», el enlace del informe (sin contraseña, con su vencimiento a los 7 días) y **dos envíos**: **«Chat al Firmante (Firmante Demo (demo.firmante)): enviado»** y «Correo a la ECA». Ya no hay envíos de WhatsApp. En el desarrollo el correo figura «no salió — El correo no está configurado (SMTP)» porque no hay servidor de correo; el aviso queda «Enviado» igual, como siempre.

> **Pendiente de otra tarea:** el texto de arriba («aprobá el envío del WhatsApp…») y el cartel «WhatsApp no configurado» todavía no se actualizaron: es HU-11 RF-18.

## Paso 3 · El Firmante ve un mensaje nuevo en su chat

Entrá como `demo.firmante` › **Chat Operativo**. La conversación con la Secretaría tiene un **contador de no leídos**, también en el menú.

![La lista de conversaciones del Firmante, con el contador de la Secretaría](imagenes/RF-16-paso-3.png)

**Qué tenés que ver:** arriba de la lista, «Secretaria Demo» con el contador **1** y el comienzo del mensaje («🚨 Falla crítica ap…»); el menú «Chat Operativo» también muestra **1**.

## Paso 4 · Abrir la conversación

Tocá **Secretaria Demo**.

![El mensaje del aviso en el chat del Firmante](imagenes/RF-16-paso-4.png)

**Qué tenés que ver:** un mensaje de **Secretaria Demo** (rol Secretaría), con la etiqueta **«📍 DEMO HU11 aviso por el chat · Ascensor M1 - M1»** y el texto: «🚨 Falla crítica aprobada por la Secretaría», el edificio, el equipo, la falla, el enlace al informe («sin contraseña, vence en 7 días») y «Aprobó: demo.secretaria».

Al tocar el enlace se abre el informe de la falla **sin pedir contraseña** (el recorrido lo comprueba: 200, con el edificio y las observaciones).

## Casos que no tienen captura (se comprueban con las pruebas)

- **El Firmante no tiene usuario en el chat:** el aviso queda «Falló el envío» con «El Firmante no tiene usuario en el chat.», no se pierde y al volver a aprobarlo sale el mensaje (`avisos-chat.spec`, `avisos-chat.e2e-spec`, `avisos-chat.int-spec`).
- **El correo falla y el mensaje ya salió:** «Reintentar correo» no repite el mensaje (`avisos-chat.spec`, `.e2e-spec`, `.int-spec`).
