# HU-20 RF-03: cargar y editar el teléfono en «Usuarios y permisos»

Guía de prueba manual. Entorno: <https://localhost:8050> (certificado autofirmado: aceptá la advertencia del navegador).

**Hace falta:** una cuenta con rol Administrador y una con rol Secretaría (usuario y contraseña en las condiciones previas del Test) y al menos un edificio empadronado. La cuenta `qa.rf03.firmante` no tiene que existir: si quedó de una corrida anterior, usá otro nombre de usuario.

```mermaid
flowchart LR
  A[Administrador] --> B["Usuarios y permisos"]
  B --> C["Nueva cuenta con Teléfono (opcional)"]
  C --> D[(usuarios.telefono)]
  B --> E["Editar en Cuentas del sistema"]
  E --> D
  D --> F["GET /api/consorcios/responsables"]
  F --> G["Secretaría: Asignación de Roles de Trabajo"]
  G --> H[Teléfono y Email completados solos]
```

## Alta con teléfono

**Paso 1.** En la pantalla de ingreso, escribí el usuario Administrador en `Usuario / Email` y su clave en `Contraseña`, y apretá `Ingresar al Sistema`.

![Paso 1](imagenes/RF-03-paso-1.png)

**Paso 2.** En el menú lateral, apretá `Usuarios y permisos`.

![Paso 2](imagenes/RF-03-paso-2.png)

**Paso 3.** En `Nueva cuenta` completá:

| Campo | Valor |
|---|---|
| `Usuario` | `qa.rf03.firmante` |
| `Nombre y apellido` | `Paula Prueba RF03` |
| `Email` | `qa.rf03.firmante@demo.com` |
| `Rol (permisos)` | `Firmante AGC` |
| `Teléfono (opcional)` | `11 4444-0303` |

Dejá `Contraseña (opcional)` vacía.

![Paso 3](imagenes/RF-03-paso-3.png)

**Paso 4.** Apretá `Crear usuario`.

![Paso 4](imagenes/RF-03-paso-4.png)

**Paso 5.** Aparece el mensaje `Listo: qa.rf03.firmante tiene que entrar con "Olvidé mi contraseña" y el enlace le llega a qa.rf03.firmante@demo.com.` En `Cuentas del sistema`, la fila de `qa.rf03.firmante` muestra `11 4444-0303` en la columna `Teléfono`. Las cuentas sin número muestran `sin teléfono`.

![Paso 5](imagenes/RF-03-paso-5.png)

## Edición del teléfono

**Paso 6.** En la fila de `qa.rf03.firmante`, apretá `Editar` (columna `Teléfono`).

![Paso 6](imagenes/RF-03-paso-6.png)

**Paso 7.** Reemplazá el número por `11 5555-0303` y apretá `Guardar`.

![Paso 7](imagenes/RF-03-paso-7.png)

**Paso 8.** Aparece `Se guardó el teléfono de qa.rf03.firmante.` y la fila muestra `11 5555-0303`. Recargá la página (F5): el número sigue ahí.

![Paso 8](imagenes/RF-03-paso-8.png)

## La terna lo completa sola

**Paso 9.** Apretá `Cerrar sesión`, ingresá con la cuenta de Secretaría, abrí `Secretaría (Edificios y Máquinas)` y apretá la pestaña `Asignación de Roles de Trabajo`.

![Paso 9](imagenes/RF-03-paso-9.png)

**Paso 10.** En la lista `Edificios Empadronados`, apretá un edificio (en las capturas, `DEMO Corrientes 100`).

![Paso 10](imagenes/RF-03-paso-10.png)

**Paso 11.** En el bloque `Firmante AGC (25%)`, abrí `Responsable` y elegí `Paula Prueba RF03 (qa.rf03.firmante)`.

![Paso 11](imagenes/RF-03-paso-11.png)

**Paso 12.** Sin escribir nada, el campo `Teléfono` queda en `11 5555-0303` y el campo `Email` en `qa.rf03.firmante@demo.com`. **No aprietes `Guardar`** si no querés cambiar la terna de ese edificio.

![Paso 12](imagenes/RF-03-paso-12.png)

## Qué tiene que pasar en los casos de error

| Acción | Resultado |
|---|---|
| Escribir más de 50 caracteres en `Teléfono (opcional)` | El campo no admite el carácter 51 |
| Borrar el número en `Editar` y apretar `Guardar` | `Se borró el teléfono de <usuario>.` y la fila muestra `sin teléfono` |
| Apretar `Cancelar` durante la edición | El número queda como estaba |

## Limpieza

La aplicación no tiene baja de usuarios. Para borrar la cuenta de prueba en el entorno de desarrollo:

```bash
docker exec mant-asc-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM usuarios WHERE usuario = '\''qa.rf03.firmante'\''"'
```
