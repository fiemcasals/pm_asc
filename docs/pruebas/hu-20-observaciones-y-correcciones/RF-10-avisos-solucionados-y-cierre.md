# HU-20 RF-10: «Avisos a la ECA» señala las fallas solucionadas y deja cerrar el aviso sin enviarlo

Guía de prueba manual. Entorno: <https://localhost:8050> (certificado autofirmado: aceptá la advertencia del navegador).

**Hace falta:** una cuenta de Secretaría, una de Administrador, una de RT de Calle, una de Firmante, una de ECA y los datos de demo (usuarios y contraseñas en las condiciones previas del Test).

```mermaid
flowchart TD
  F[El RT informa una falla crítica] --> P["Aviso: Pendiente de revisión"]
  P -->|Aprobar y enviar| E[Enviado]
  P -->|"la falla se marca como solucionada"| S["El aviso sigue igual y muestra: Falla solucionada por … el 14/12/2026 18:30"]
  S -->|Aprobar y enviar| E
  S -->|"Cerrar sin enviar + Sí, cerrar sin enviar"| C["Cerrado sin enviar: nada sale a la ECA ni al Firmante"]
```

## Qué cambió

Antes, al marcar una falla como solucionada, su aviso en `Avisos a la ECA` seguía `Pendiente de revisión`: se podía aprobar y enviar sin saber que ya estaba arreglada, y no había forma de cerrarlo sin enviarlo. Ahora:

- el aviso de una falla solucionada dice `Falla solucionada por <usuario> el <día/mes/año hora:minutos>` (hora de Buenos Aires);
- marcar la falla como solucionada **no** envía ni cierra el aviso: la Secretaría decide;
- un aviso que no salió, de una falla solucionada, tiene el botón `Cerrar sin enviar` (con confirmación) y pasa a `Cerrado sin enviar`.

## Cómo informar y solucionar una falla para la prueba

El RT la carga desde `Inspección Técnica (Checklist)`; para la prueba alcanza con darla por API. Las dos fallas de la guía se informan con el bloque de abajo; la que se va a solucionar se marca con el botón `Marcar como solucionada` de la tarjeta (o con el último comando).

```bash
BASE=http://127.0.0.1:3050/api
CLAVE='…'   # la de las cuentas de demo
token() { curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"usuario\":\"$1\",\"password\":\"$CLAVE\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).accessToken'; }
MAQ=$(curl -s -H "Authorization: Bearer $(token demo.firmante)" $BASE/firmante/maquinas | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))[0].id')
informar() { curl -s -X POST $BASE/fallas-criticas/informes -H "Authorization: Bearer $(token rt.beto)" -H 'Content-Type: application/json' \
  -d "{\"maquinaId\":\"$MAQ\",\"inspector\":\"Prueba RF-10\",\"cablesDesgastados\":true,\"limitadorAnulado\":false}" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).informe.id'; }
FALLA_A=$(informar); FALLA_B=$(informar)
# Para solucionar la B por API (en pantalla: Marcar como solucionada + Sí, está solucionada):
curl -s -X POST $BASE/fallas-criticas/informes/$FALLA_B/solucionar -H "Authorization: Bearer $(token demo.secretaria)"
```

## «Falla solucionada por…» (criterio 1)

**Paso 1.** Ingresá como Secretaría (`Ingresar al Sistema`), abrí `Secretaría (Edificios y Máquinas)` y la pestaña `Avisos a la ECA`. Informá la falla A y la B con el bloque de arriba y tocá `Actualizar estados`. Los dos avisos dicen `Pendiente de revisión` y no muestran nada de solución.

**Paso 2.** Marcá la B como solucionada y tocá `Actualizar estados`. El aviso de la B dice **`Falla solucionada por <usuario> el 14/12/2026 18:30`**: quién y cuándo, en día/mes/año hora:minutos de Buenos Aires. El de la A no cambia.

![Paso 2: el aviso de la falla solucionada](imagenes/RF-10-paso-2.png)

La pantalla se actualiza al abrir la pestaña o al tocar `Actualizar estados`: si la falla se soluciona con la bandeja abierta, el texto aparece recién entonces.

## Solucionar no envía ni cierra el aviso (criterio 2)

**Paso 3.** El aviso de la B sigue en `Pendiente de revisión`, no tiene ningún envío y conserva `Aprobar y enviar` (y `Descargar PDF Legal`). Si ya había fallado, sigue `Falló el envío` con `Reintentar envío`. Nada sale ni se cierra solo.

## `Cerrar sin enviar` (criterios 3 y 4)

**Paso 4.** El aviso de la B tiene el botón **`Cerrar sin enviar`**. No lo tiene el de la A (la falla no está solucionada) ni uno que ya dice `Enviado`.

![Paso 4: el botón Cerrar sin enviar](imagenes/RF-10-paso-4.png)

**Paso 5.** Tocalo: el aviso pregunta `¿Cerrar este aviso sin enviarlo? No le va a llegar a la ECA ni al Firmante y no se puede deshacer.`, con `Sí, cerrar sin enviar` y `Cancelar`. Probá primero `Cancelar`: la pregunta se cierra y el aviso sigue `Pendiente de revisión`, con `Cerrar sin enviar` disponible.

![Paso 5: la confirmación](imagenes/RF-10-paso-5.png)

**Paso 6.** Volvé a tocar `Cerrar sin enviar` y confirmá con `Sí, cerrar sin enviar`. El aviso pasa a `Cerrado sin enviar` y muestra **`Cerrado sin enviar por <usuario> el 14/12/2026 18:30`**. Queda al final de la lista, después de los `Pendiente de revisión`, de los `Falló el envío` y de los `Enviado`. Recargá la página y volvé a abrir `Avisos a la ECA`: sigue cerrado, con el mismo usuario y la misma fecha (también después de reiniciar la API).

![Paso 6: el aviso cerrado](imagenes/RF-10-paso-6.png)

## Un aviso cerrado no se envía (criterio 5)

**Paso 7.** El aviso cerrado ya no ofrece `Aprobar y enviar`, `Reintentar envío`, `Reintentar email PDF` ni `Cerrar sin enviar`. Sigue estando `Descargar PDF Legal`, que baja el PDF.

![Paso 7: lo único que queda es Descargar PDF Legal](imagenes/RF-10-paso-7.png)

La API también lo rechaza: aprobarlo o reintentar su correo da 409 (`Este aviso fue cerrado sin enviar: ya no se puede aprobar ni reintentar su envío.`). Ni la ECA ni el Firmante reciben mensaje por el chat ni correo por él: ingresá como Firmante y como ECA, abrí `Chat Operativo` y comprobá que no hay ningún mensaje nuevo de la Secretaría sobre esa falla.

## Quién puede cerrar (criterio 6)

Sólo la Secretaría y el Administrador. Los demás roles reciben 403, y sin sesión 401:

```bash
AV=$(curl -s -H "Authorization: Bearer $(token demo.secretaria)" $BASE/avisos | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).filter(a=>a.estado==="Pendiente de revisión"&&a.solucionadaPor).map(a=>a.id)[0]')
for u in rt.beto demo.firmante demo.eca; do curl -s -o /dev/null -w "$u: %{http_code}\n" -X POST -H "Authorization: Bearer $(token $u)" $BASE/avisos/$AV/cerrar; done   # 403 los tres
curl -s -o /dev/null -w "sin sesión: %{http_code}\n" -X POST $BASE/avisos/$AV/cerrar                                                                   # 401
curl -s -o /dev/null -w "administrador: %{http_code}\n" -X POST -H "Authorization: Bearer $(token demo.admin)" $BASE/avisos/$AV/cerrar                  # 201
```

Cerrar el aviso de una falla que todavía no se solucionó, o uno que ya dice `Enviado`, da 409 y no cambia nada. Cerrar dos veces el mismo aviso devuelve el primer cierre (no cambia quién ni cuándo).

## Qué no cambia

El texto del mensaje, del correo y del PDF legal que se mandan al enviar el aviso de una falla ya solucionada es el de siempre: no dice que se solucionó. Esta tarea no lo toca.
