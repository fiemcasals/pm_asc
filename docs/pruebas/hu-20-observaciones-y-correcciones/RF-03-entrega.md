# HU-20 RF-03: entrega

**Tarea:** `REQ-1797251132824`, «Permitir cargar y editar el teléfono en Usuarios y permisos». Depende de RF-01.
**Guía con capturas:** [RF-03-telefono-en-usuarios.md](RF-03-telefono-en-usuarios.md)

> `RF-02-RF-03-entrega.md`, en esta misma carpeta, usa «RF-03» para otra cosa (la terna en el alta de consorcios). Este documento es el del RF-03 del tablero.

## Qué quedó implementado

| Criterio de aceptación | Cómo se cumple |
|---|---|
| 1. Teléfono opcional en el alta, persistido en `usuarios.telefono` | Campo `Teléfono (opcional)` en `Nueva cuenta`; `POST /api/usuarios` acepta `telefono` y lo guarda |
| 2. `GET /api/consorcios/responsables` lo devuelve y la terna lo autocompleta con el email | El catálogo (RF-01) ya devolvía ambos; con el alta y la edición, ahora hay de dónde cargar el número |

## Pantallas y endpoints

- **Usuarios y permisos:** campo nuevo en el alta; columna `Teléfono` en `Cuentas del sistema` con `Editar`, `Guardar` y `Cancelar`.
- `POST /api/usuarios`: acepta `telefono` (opcional, hasta 50 caracteres, se guarda sin espacios al principio ni al final; vacío es `null`).
- `GET /api/usuarios` y la respuesta del alta: incluyen `telefono`. La sesión (`login` y `refresh`) no lo incluye.
- **Nuevo** `PUT /api/usuarios/:id/telefono` (solo Administrador), cuerpo `{"telefono": "..."}` o `{"telefono": null}` para borrarlo. Responde 400 si falta el campo o supera 50 caracteres, 404 si el usuario no existe.

No hay migraciones: la columna `usuarios.telefono` ya existía.

## Decisiones

- La edición usa un endpoint propio. `PUT /api/usuarios/:id/contacto` sigue como estaba (solo RT de Calle, HU-02 RF-05) y no cambia de comportamiento.
- Se modificó un test existente, `apps/api/test/usuarios-listado.e2e-spec.ts`: compara la respuesta exacta del listado, que ahora trae `telefono`.

## Qué quedó afuera

- Editar el email desde esta pantalla: la tarea pide el teléfono.
- Actualizar las ternas ya guardadas cuando cambia el teléfono de un usuario: la terna conserva el número con el que se guardó, y toma el nuevo al volver a elegir a la persona.

## Cómo se levanta y se prueba

```bash
npm install
npm run db:up
npm run dev          # API en 3050, web en https://localhost:8050
```

Datos necesarios: una cuenta Administrador. El script crea y borra el resto.

```bash
ADMIN_PASS='…' bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-03-entrega.sh
ADMIN_PASS='…' bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-03-entrega.sh --carga 200
```

## Pruebas en verde (14/12/2026)

| Corrida | Resultado |
|---|---|
| `npm run verify` | API: 123 suites, 1821 tests. Web: 54 archivos, 1087 tests |
| `npm run test:int` (PostgreSQL real) | 45 suites, 338 tests |
| `apps/api/test/usuarios-telefono.e2e-spec.ts` | 8 tests nuevos |
| `apps/api/test/usuarios-telefono.int-spec.ts` | 1 test nuevo |
| `apps/web/src/admin/usuarios.test.ts` | 1 test nuevo |
| `RF-03-entrega.sh --carga 200` (entorno local) | 200 ediciones y 200 lecturas, 0 errores; p95 10,1 ms la edición y 6,3 ms la lectura |

La tarea no tiene módulo asignado, así que la regresión es la batería completa del proyecto.
