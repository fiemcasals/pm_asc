# HU-20 RF-10: entrega

**Tarea:** `REQ-1797267290872`, «Señalar en «Avisos a la ECA» las fallas ya solucionadas y permitir cerrar su aviso sin enviarlo». Depende de RF-07.
**Guía con capturas:** [RF-10-avisos-solucionados-y-cierre.md](RF-10-avisos-solucionados-y-cierre.md)

## Qué quedó implementado

| Criterio de aceptación | Cómo se cumple |
|---|---|
| 1. El aviso de una falla solucionada muestra «Falla solucionada por <usuario> el <fecha>» (hora de Buenos Aires) al abrir la pestaña o tocar «Actualizar estados»; los de fallas sin solucionar, nada | La API de la bandeja agrega `solucionadaPor` y `solucionadaEn` a cada aviso, leídos de la falla en cada pedido (no se guardan en el aviso). La pantalla los muestra con el formato de la tarjeta: `dd/mm/aaaa hh:mm` en 24 horas |
| 2. Marcar la falla como solucionada no envía ni cierra el aviso; se puede seguir usando «Aprobar y enviar» o «Reintentar envío» | No se tocó el flujo de la solución (RF-07) ni el del envío: el aviso conserva su estado, sin envíos |
| 3. Un aviso no enviado de una falla solucionada tiene «Cerrar sin enviar», con confirmación; al cancelar no cambia nada; no aparece en fallas sin solucionar ni en avisos enviados | Botón nuevo con una pregunta en el mismo aviso (`Sí, cerrar sin enviar` / `Cancelar`). Sólo en `Pendiente de revisión` y `Falló el envío`, y sólo si la falla está solucionada |
| 4. Al confirmar pasa a «Cerrado sin enviar», con quién y cuándo, ordenado después de los pendientes y de los fallidos, y sigue igual tras reiniciar la API | Estado nuevo; `cerradoPor` y `cerradoEn` van dentro del aviso guardado. Migración `042_avisos_cerrados` (la base sólo admitía tres estados). En la lista queda al final: pendientes, fallidos, enviados y cerrados |
| 5. Un aviso cerrado no ofrece enviar ni reintentar, la API rechaza aprobarlo, y ni la ECA ni el Firmante reciben mensaje ni correo; «Descargar PDF Legal» sigue | La pantalla oculta `Aprobar y enviar`, `Reintentar envío` y `Reintentar email PDF`. La API responde 409 a aprobar, a reintentar el correo y al disparo de WhatsApp de ese aviso. El PDF legal se sigue generando |
| 6. Sólo Secretaría y Administrador cierran un aviso; los demás roles reciben 403 | `POST /api/avisos/:id/cerrar` cuelga del controlador de avisos, que ya es sólo de esos dos roles |

## Endpoints y datos

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `POST /api/avisos/:id/cerrar` | Secretaría, Administrador | Cierra sin enviar. 201 con el aviso (`estado: "Cerrado sin enviar"`, `cerradoPor`, `cerradoEn`). 404 si no existe; 409 si ya se envió, si la falla no está solucionada o si se está enviando en ese momento; 403 los demás roles, 401 sin sesión. Repetirlo devuelve el primer cierre |
| `GET /api/avisos` y `GET /api/avisos/:id` | Como antes | Cada aviso trae `solucionadaPor` y `solucionadaEn` (`null` si la falla no está solucionada) y `cerradoPor` y `cerradoEn`. `?estado=Cerrado sin enviar` filtra los cerrados |
| `POST /api/avisos/:id/aprobar` y `/reintentar-email` | Como antes | 409 si el aviso está cerrado |
| `POST /api/whatsapp/trigger-alerta-critica` | Como antes | 409 si el aviso está cerrado |

**Migración `042_avisos_cerrados`:** reemplaza la restricción `avisos_falla_estado_check` para admitir `Cerrado sin enviar`. No agrega columnas: quién y cuándo cerró van en el JSON del aviso. Los avisos guardados antes no traen esos dos datos; al cargarlos se toman como no cerrados (hay una prueba).

**Archivos:** API, `avisos/avisos.{controller,service,types}.ts`, `fallas-criticas/fallas-criticas.service.ts` (`solucionDe`), `whatsapp/whatsapp-trigger.service.ts`, `database/migrations.ts`. Web, `avisos/avisos.ts` y `avisos/BandejaAvisos.tsx`.

## Decisiones y supuestos para revisar

- **Cerrar es idempotente:** cerrar un aviso ya cerrado devuelve el primer cierre y no cambia quién ni cuándo (igual que `solucionar` de RF-07). No da error porque dos personas que tocan a la vez no tienen por qué ver un fallo.
- **También se puede cerrar un aviso que «Falló el envío»**, aunque algún canal sí haya salido (por ejemplo el chat al Firmante y no el correo). El criterio pide el botón en avisos «no enviados»; se tomó como no enviado todo lo que no llegó a «Enviado». Pasa a `Cerrado sin enviar` aunque ya hubiera mensajes mandados. Conviene confirmar si se prefiere ofrecer el botón sólo cuando no salió nada.
- **No se puede cerrar mientras se está enviando** (409): evita que un cierre y una aprobación en curso se pisen.
- **Los cerrados van al final de la lista**, después de los enviados. El criterio sólo pide que vayan después de los pendientes y de los fallidos.
- **La solución se lee de la falla en cada pedido**, no se copia al aviso: si más adelante una falla pudiera reabrirse, el aviso lo reflejaría solo. Los avisos de la alerta de una máquina (no de un informe) no tienen solución y nunca muestran la línea ni el botón.
- **No se puede deshacer un cierre desde la app** (la confirmación lo dice). Sigue pudiéndose descargar el PDF legal.
- **La confirmación es sólo de la pantalla:** por API, `POST /api/avisos/:id/cerrar` cierra de una vez, sin preguntar.

## Qué quedó afuera

- Cambiar el texto del mensaje, del correo y del PDF legal cuando se envía el aviso de una falla ya solucionada (el criterio lo deja afuera).
- El cartel de arriba de la bandeja sigue hablando de WhatsApp (`Los avisos de falla crítica no salen solos: revisá cada falla y aprobá el envío del WhatsApp y el correo…`): es de antes y depende del retiro de WhatsApp, que está suspendido.
- `docs/manual/MANUAL-DE-USO.md` todavía no describe `Cerrar sin enviar`.
- El script de HU-11 `RF-05-entrega.sh` está desactualizado desde que los avisos salen por el chat (HU-11 RF-16 y RF-20): espera los canales `whatsapp_eca,whatsapp_firmante,email_eca` y 2 registros en el historial de WhatsApp, y hoy el aviso aprobado sale por `chat_firmante`, `chat_eca` y `email_eca`. Son sus 2 verificaciones con error (`envíos` e `historial`); el resto, incluidos el 409 por «pendiente de revisión» y los 403, pasa. No se tocó.

## Cómo se levanta y se prueba

```bash
npm install
npm run db:up
npm run dev          # API en 3050, web en https://localhost:8050
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-10-entrega.sh
bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-10-entrega.sh --carga 200
```

Necesita los datos de demo y Chrome instalado (o `CHROMIUM_PATH`). El script crea sus cuentas, su edificio y sus fallas; al terminar marca sus fallas como solucionadas, cierra sin enviar sus avisos abiertos y borra lo que creó de la base. Los avisos que ya estaban cargados en la memoria de la API quedan en la bandeja como `Cerrado sin enviar` (o `Enviado`) hasta que se reinicie la API: la aplicación no puede borrar avisos. Con `CAPTURAS=1` vuelve a sacar las cinco capturas de la guía.

## Pruebas en verde (14/12/2026)

| Corrida | Resultado |
|---|---|
| `npm run verify` | API: 126 suites, 1842 tests. Web: 55 archivos, 1115 tests |
| `npm run test:int` (PostgreSQL real) | 47 suites, 343 tests |
| `apps/api/test/avisos-cierre.e2e-spec.ts` | 14 tests por HTTP con roles reales (los 6 criterios: solución en el aviso, el envío intacto, 409, no se cierra mientras se envía, cierre y su lista filtrada, aprobar/reintentar/WhatsApp rechazados sin mensajes ni correos, PDF legal, roles 403/401) |
| `apps/api/test/avisos-cierre.int-spec.ts` | 4 tests contra PostgreSQL: el cierre y la solución siguen tras reiniciar la API, avisos viejos sin los datos nuevos, la migración |
| `apps/web/src/avisos/avisos.test.ts` | 8 tests nuevos (texto de la solución y del cierre, cuándo aparece cada botón, orden, `cerrarAvisoSinEnviar`) |
| `RF-10-entrega.sh` en el navegador | Los 6 criterios, 5 capturas. La solución y el cierre salen en la hora de Buenos Aires; el cierre sobrevive a recargar la página |
| `RF-10-entrega.sh --carga 200` (entorno local) | 200 recorridos, 0 errores. Abrir la bandeja: p95 22,8 ms, máximo 36,9 ms. Cerrar sin enviar: p95 19,3 ms, máximo 28,6 ms |
| Regresión: HU-20 `RF-07-entrega.sh` y `RF-04-entrega.sh` | Todas las verificaciones |
| Regresión: HU-06 `RF-02`, `RF-07` y `RF-08-entrega.sh` | 5, 10 y 11 verificaciones, 0 errores |
| Regresión: HU-11 `RF-06-entrega.sh` | 11 verificaciones, 0 errores |
| Regresión: HU-11 `RF-05-entrega.sh` | 12 verificaciones bien y 2 con error, que no vienen de esta tarea (ver «Qué quedó afuera») |

La tarea no tiene módulo asignado, así que la regresión es la batería completa del proyecto.
