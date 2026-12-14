# HU-20 RF-09: las fechas del informe de falla crítica, en 24 horas y hora de Buenos Aires

Guía de prueba manual. Entorno: <https://localhost:8050> (certificado autofirmado: aceptá la advertencia del navegador).

**Hace falta:** una cuenta de Secretaría, una de RT de Calle y los datos de demo (usuarios y contraseñas en las condiciones previas del Test).

```mermaid
flowchart TD
  I[El RT informa una falla crítica] --> T["Tarjeta 🚨 Falla crítica reportada: Informó … · ECA … · 14/12/2026 17:48"]
  T -->|Ver informe técnico| R["Informe: Registrado 14/12/2026 17:48 (la misma fecha y hora que la tarjeta)"]
  T -->|"Marcar como solucionada + Sí, está solucionada"| S["Informe: Solucionada por + Solucionada el 14/12/2026 17:48"]
```

## Qué cambió

El informe que abre `Ver informe técnico` mostraba `Registrado` y `Solucionada el` como se guardan: `2026-12-14T20:48:27.918Z`, en formato técnico y en hora UTC (tres horas adelantada). Ahora muestran día/mes/año hora:minutos, en 24 horas y en la hora de Buenos Aires, igual que la tarjeta del aviso. Cambia cómo se ven: el dato guardado no cambia.

## Cómo informar una falla para la prueba

El RT la carga desde `Inspección Técnica (Checklist)`; para la prueba alcanza con darla por API:

```bash
BASE=http://127.0.0.1:3050/api
CLAVE='…'   # la de las cuentas de demo
token() { curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"usuario\":\"$1\",\"password\":\"$CLAVE\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).accessToken'; }
MAQ=$(curl -s -H "Authorization: Bearer $(token demo.firmante)" $BASE/firmante/maquinas | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))[0].id')
curl -s -X POST $BASE/fallas-criticas/informes -H "Authorization: Bearer $(token rt.beto)" -H 'Content-Type: application/json' \
  -d "{\"maquinaId\":\"$MAQ\",\"inspector\":\"Prueba RF-09\",\"cablesDesgastados\":true,\"limitadorAnulado\":false}"
```

## «Registrado» (criterios 1 y 3)

**Paso 1.** Ingresá como Secretaría (`Ingresar al Sistema`) y quedate en cualquier sección. Informá la falla con el bloque de arriba. Sin recargar, aparece la tarjeta `🚨 Falla crítica reportada` abajo a la derecha. La última línea dice quién informó, la ECA y **cuándo**: en la captura, `14/12/2026 17:48`. Anotá esa fecha y hora.

![Paso 1: la fecha y hora de la tarjeta](imagenes/RF-09-paso-1.png)

**Paso 2.** Apretá `Ver informe técnico`: el informe se abre en otra pestaña. `Registrado` dice `14/12/2026 17:48`: día/mes/año, hora y minutos en 24 horas, **igual que la tarjeta**. No tiene que aparecer ninguna fecha como `2026-12-14T20:48:27.918Z`, y la hora no es la UTC (la del servidor), que en este caso sería `20:48`.

![Paso 2: «Registrado» en el informe](imagenes/RF-09-paso-2.png)

Mientras la falla no esté solucionada, el informe no muestra `Solucionada por` ni `Solucionada el` (criterio 4).

## «Solucionada el» (criterio 2)

**Paso 3.** Volvé a la pestaña de la app y apretá `Marcar como solucionada`.

![Paso 3: botón Marcar como solucionada](imagenes/RF-09-paso-3.png)

**Paso 4.** La tarjeta pregunta `¿La falla quedó solucionada? El aviso deja de verse en todas las pantallas.` Apretá `Sí, está solucionada`.

![Paso 4: botón Sí, está solucionada](imagenes/RF-09-paso-4.png)

**Paso 5.** Volvé a la pestaña del informe y recargala. Ahora dice `Solucionada por` (el usuario) y `Solucionada el`, con el mismo formato: en la captura, `14/12/2026 17:48`. `Registrado` sigue igual.

![Paso 5: «Solucionada el» en el informe](imagenes/RF-09-paso-5.png)

## Las fallas que ya estaban cargadas (criterio 4)

Abrí con `Ver informe técnico` (o escribiendo `/api/fallas-criticas/informes/<id>` en el navegador) cualquier falla informada antes de este cambio: `Registrado` también sale como día/mes/año hora:minutos. Lo que se guardó no se tocó: sólo cambia cómo se muestra, así que no hace falta ninguna migración.

## Servidor en otra zona horaria (criterio 3)

El servidor de esta máquina ya está en hora de Buenos Aires, así que a ojo no se distingue. Eso lo prueba `apps/api/test/informe-fechas.spec.ts`: arranca el formateador en procesos con el reloj en UTC, en Tokio y en Los Ángeles y comprueba que las tres dan `14/12/2026 13:36` para `2026-12-14T16:36:35.797Z` y lo mismo que la web.
