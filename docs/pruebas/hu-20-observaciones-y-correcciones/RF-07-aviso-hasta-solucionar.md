# HU-20 RF-07: el aviso de falla crítica queda hasta que se soluciona

Guía de prueba manual. Entorno: <https://localhost:8050> (certificado autofirmado: aceptá la advertencia del navegador).

**Hace falta:** una cuenta de Secretaría, una de Firmante con un edificio asignado y los datos de demo (usuarios y contraseñas en las condiciones previas del Test).

```mermaid
flowchart TD
  I[El RT informa una falla crítica] --> T["Tarjeta abajo a la derecha, en cualquier sección"]
  T -->|Entendido| C["Círculo 🚨 con la cantidad sin solucionar"]
  C -->|tocarlo| T
  N[Llega otra falla] --> T
  T -->|"Marcar como solucionada + Sí, está solucionada (Secretaría o Administrador)"| S[Desaparece de todas las pantallas y queda anotado en el informe]
```

## Cómo informar una falla para la prueba

El RT la carga desde `Inspección Técnica (Checklist)`; para la prueba alcanza con darla por API (dos veces, si querés ver `1 de 2`):

```bash
BASE=http://127.0.0.1:3050/api
CLAVE='…'   # la de las cuentas de demo
token() { curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"usuario\":\"$1\",\"password\":\"$CLAVE\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).accessToken'; }
MAQ=$(curl -s -H "Authorization: Bearer $(token demo.firmante)" $BASE/firmante/maquinas | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))[0].id')
curl -s -X POST $BASE/fallas-criticas/informes -H "Authorization: Bearer $(token rt.beto)" -H 'Content-Type: application/json' \
  -d "{\"maquinaId\":\"$MAQ\",\"inspector\":\"Prueba RF-07\",\"cablesDesgastados\":true,\"limitadorAnulado\":false}"
```

## La tarjeta y el círculo

**Paso 1.** Ingresá como Secretaría y quedate en `Chat Operativo`. Informá una falla con el bloque de arriba. Sin recargar, aparece la tarjeta `🚨 Falla crítica reportada` abajo a la derecha y suena la alarma, que se repite cada 6 segundos.

![Paso 1: la tarjeta en Chat Operativo](imagenes/RF-07-paso-1.png)

**Paso 2.** Apretá `Entendido`.

![Paso 2: botón Entendido](imagenes/RF-07-paso-2.png)

**Paso 3.** Queda un círculo 🚨 abajo a la derecha con la cantidad de fallas sin solucionar (en la captura, `2`: la nueva y una que ya estaba). La alarma deja de sonar en todas las pantallas y el círculo no suena.

![Paso 3: el círculo](imagenes/RF-07-paso-3.png)

**Paso 4.** Tocá el círculo (al pasar el mouse dice `Ver fallas críticas sin solucionar (2)`): vuelve la tarjeta.

![Paso 4: la tarjeta abierta desde el círculo](imagenes/RF-07-paso-4.png)

**Paso 5.** Ingresá en otra ventana como el Firmante del edificio e informá dos fallas. La tarjeta dice `1 de 2`; `Entendido` pasa a la siguiente y después de la última queda el círculo. Cambiá de sección, recargá la página o entrá con la misma cuenta desde otro navegador: sigue el círculo. El Firmante no tiene el botón `Marcar como solucionada`.

![Paso 5: dos fallas](imagenes/RF-07-paso-5.png)

## Marcar como solucionada

**Paso 6.** Como Secretaría (o Administrador), abrí la tarjeta. Apretá primero `Ver informe técnico`: el informe se abre en otra pestaña, dejala abierta. Volvé y apretá `Marcar como solucionada`.

![Paso 6: botón Marcar como solucionada](imagenes/RF-07-paso-6.png)

**Paso 7.** La tarjeta pregunta `¿La falla quedó solucionada? El aviso deja de verse en todas las pantallas.` Con `Cancelar` no cambia nada. Apretá `Marcar como solucionada` de nuevo y después `Sí, está solucionada`.

![Paso 7: confirmación](imagenes/RF-07-paso-7.png)

**Paso 8.** La falla desaparece sin recargar de todas las pantallas abiertas, también la del Firmante, y el número del círculo baja en uno (en la captura, de 4 a `3`). Cuando no queda ninguna, no se ve ni tarjeta ni círculo.

![Paso 8: el círculo con una menos](imagenes/RF-07-paso-8.png)

**Paso 9.** Recargá la pestaña del informe que dejaste abierta en el paso 6: dice `Solucionada por` (el usuario) y `Solucionada el` (día/mes/año hora:minutos de Buenos Aires en 24 horas, como la tarjeta; así se muestra desde HU-20 RF-09, antes salía en formato técnico y en hora UTC).

![Paso 9: el informe](imagenes/RF-07-paso-9.png)

## En el celular

**Paso 10.** En un celular (o con la ventana a 390 px de ancho) el círculo queda arriba de la barra de pestañas. En cualquier sección, desplazando la pantalla se llega a todos los botones: ninguno queda tapado.

![Paso 10: el círculo en el celular](imagenes/RF-07-paso-10.png)
