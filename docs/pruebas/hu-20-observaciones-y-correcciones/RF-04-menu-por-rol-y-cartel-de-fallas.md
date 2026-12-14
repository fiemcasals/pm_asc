# HU-20 RF-04: menú por rol y cartel de falla crítica

Guía de prueba manual. Entorno: <https://localhost:8050> (certificado autofirmado: aceptá la advertencia del navegador).

**Hace falta:** una cuenta de cada rol Firmante, ECA y Secretaría (usuarios y contraseñas en las condiciones previas del Test) y los datos de demo.

```mermaid
flowchart TD
  L[Ingreso] --> R{Rol}
  R -->|Firmante| F["Portal Firmante · Chat Operativo · Mapa sin conexión"]
  R -->|ECA| E["Portal ECA · Chat Operativo · Mapa sin conexión"]
  R -->|Secretaría| S[Todos los portales]
  RT[El RT informa una falla crítica] --> C["Cartel abajo a la derecha"]
  S --> C
  C --> A["+ Alta de Nuevo Consorcio y las pestañas quedan libres"]
```

## Menú del Firmante y de la ECA

**Paso 1.** Ingresá con la cuenta de Firmante. En el menú lateral, bajo `Portales`, hay tres entradas: `Portal Firmante (RT Legal)`, `Chat Operativo` y `Mapa sin conexión`.

![Paso 1](imagenes/RF-04-paso-1.png)

**Paso 2.** Apretá el buscador de arriba (`Buscar máquina (M1, M2) o portal…`). Bajo `Navegación` sólo aparecen `Portal Firmante (RT Legal)` y `Mapa sin conexión`, y ningún edificio.

![Paso 2](imagenes/RF-04-paso-2.png)

**Paso 3.** Apretá `Cerrar sesión` e ingresá con la cuenta de ECA. El menú muestra `Portal ECA (Conservadoras)`, `Chat Operativo` y `Mapa sin conexión`. El buscador dice `Buscar portal…`.

![Paso 3](imagenes/RF-04-paso-3.png)

## Cartel de falla crítica

Para que aparezca el cartel tiene que haber una falla crítica informada. El RT la carga desde el checklist de `Inspección Técnica (Checklist)`; para la prueba alcanza con darla por API (dos veces, si querés ver `1 de 2`):

```bash
BASE=http://127.0.0.1:3050/api
CLAVE='…'   # la de las cuentas de demo
token() { curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d "{\"usuario\":\"$1\",\"password\":\"$CLAVE\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).accessToken'; }
MAQ=$(curl -s -H "Authorization: Bearer $(token demo.firmante)" $BASE/firmante/maquinas | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))[0].id')
curl -s -X POST $BASE/fallas-criticas/informes -H "Authorization: Bearer $(token rt.beto)" -H 'Content-Type: application/json' \
  -d "{\"maquinaId\":\"$MAQ\",\"inspector\":\"Prueba RF-04\",\"cablesDesgastados\":true,\"limitadorAnulado\":false}"
```

El informe queda guardado en la base: es un dato de prueba del entorno de desarrollo.

> Desde [RF-07](RF-07-aviso-hasta-solucionar.md), si la cuenta ya apretó `Entendido` para esa falla, en vez del cartel se ve un círculo 🚨: tocalo para volver a abrirlo.

**Paso 4.** Ingresá con la cuenta de Secretaría. El cartel `🚨 Falla crítica reportada` aparece **abajo a la derecha**.

![Paso 4](imagenes/RF-04-paso-4.png)

**Paso 5.** Sin cerrar el cartel, apretá `+ Alta de Nuevo Consorcio`.

![Paso 5](imagenes/RF-04-paso-5.png)

**Paso 6.** Se abre `Alta de Consorcio y Empadronamiento de Máquinas AGC`. Probá también las pestañas `Asignación de Roles de Trabajo`, `Semáforo`, `Avisos a la ECA` y `Monitoreo`: todas responden al primer click. Al bajar hasta el final de `Asignación de Roles de Trabajo`, el botón `Guardar` queda por encima del cartel.

![Paso 6](imagenes/RF-04-paso-6.png)

**Paso 7.** En un celular (o con la ventana a 390 px de ancho) el cartel queda arriba de la barra de pestañas, sin taparla.

![Paso 7](imagenes/RF-04-paso-7.png)
