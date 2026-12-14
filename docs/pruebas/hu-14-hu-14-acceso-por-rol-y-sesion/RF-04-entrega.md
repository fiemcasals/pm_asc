# HU-14 · RF-04 — Cerrar la sesión y volver al ingreso cuando la sesión vence con la app abierta

**Historia de Usuario:** HU-14: Acceso por rol y sesión en el celular
**Tarea:** RF-04 (`REQ-1797291745950`)
**Tipo:** Funcional (arreglo). Trae al circuito el cambio del PR #157 (commit 58616d19, de Mauricio Casals). Ese cambio estaba aplicado a mano en el servidor desde el 08/12/2026, sin estar en ningún commit.

## El problema

Si la sesión vencía con la pestaña abierta, el refresco de la sesión devolvía 401 y la app lo dejaba pasar. Los pedidos automáticos (el chat, las fallas críticas) seguían chocando contra ese 401 y nadie volvía a la pantalla de ingreso. Solo se cerraba la sesión cuando un Administrador la revocaba.

## Qué cambia

| | Antes | Ahora |
|---|---|---|
| El servidor rechaza el refresco (sesión vencida, inválida o sin cookie) | La app seguía «abierta», sin funcionar | Vuelve al ingreso con **el motivo del servidor**, por ejemplo «La sesión venció. Volvé a ingresar.» |
| Rechazo sin motivo | — | «**Tu sesión terminó. Volvé a ingresar.**» |
| Revocación por un Administrador | Volvía al ingreso | Igual: «Tu sesión fue cerrada por un Administrador. Volvé a ingresar.» |
| Sin señal o error 5xx | No cerraba | **Sigue sin cerrar**: el RT sigue trabajando sin conexión y lo pendiente queda guardado |
| Pedidos automáticos con la sesión cerrada | Se repetían | Se cortan |

En el código:

- **`apps/web/src/auth/sesion.ts`:**
  - `alRevocarse` pasa a ser `alCerrarseLaSesion(aviso)`, y quien la escucha recibe el motivo.
  - Cualquier rechazo menor a 500 del refresco cierra la sesión.
  - `MENSAJE_SESION_TERMINADA` es el texto de respaldo cuando el servidor no da motivo.
- **`apps/web/src/App.tsx`:** muestra el motivo en la pantalla de ingreso.
- **Pruebas:** `sesion.test.ts` tiene los casos nuevos y queda en 25.

## Cómo probarlo

```bash
npm run db:up && npm run build
(cd apps/api && npm start)                      # la API en http://127.0.0.1:3050
(cd apps/web && npx vite preview --port 4173)   # la web en https://localhost:4173
bash docs/pruebas/hu-14-hu-14-acceso-por-rol-y-sesion/RF-04-entrega.sh --carga 50
```

Da **6 OK y 0 con error**. Crea una Secretaría y un Administrador temporales y los borra, con sus sesiones, al terminar.

- **Por la API:** qué contesta el servidor al refresco cuando la sesión está vigente, cuando está vencida en la base y cuando falta la cookie.
- **Carga:** 50 refrescos con la sesión vencida. Los 50 dieron 401, nunca un 5xx; el más lento tardó 26 ms.
- **En Chrome (Playwright, `RF-04-navegador.cjs`, 5 comprobaciones):** solo se simula que el token de acceso (dura 15 minutos) ya caducó, haciendo que **un** pedido del chat responda 401. Todo lo demás es real:
  - la sesión se vence en la base;
  - el refresco lo contesta el servidor;
  - la revocación la hace un Administrador por la API;
  - la red se corta en el navegador.

**A mano:**

1. Ingresar y dejar el **Chat Operativo** abierto.
2. Vencer la sesión en la base:

   ```sql
   update sesiones set expira_en = now() - interval '1 minute' where usuario_id = '<id>';
   ```

3. Esperar a que venza el token de acceso, que dura 15 minutos. La app vuelve sola al ingreso con «La sesión venció. Volvé a ingresar.».

## Capturas (Playwright, Chrome, 1280 × 800)

1. Sesión vencida: el ingreso muestra el motivo que da el servidor.
   ![Sesión vencida](imagenes/RF-04-paso-1.png)
2. El servidor rechazó sin motivo: se muestra el mensaje de respaldo.
   ![Sin motivo](imagenes/RF-04-paso-2.png)
3. Un Administrador revocó la sesión.
   ![Revocada](imagenes/RF-04-paso-3.png)
4. Sin señal y con un 503 en el refresco, la app sigue abierta.
   ![Sigue abierta](imagenes/RF-04-paso-4.png)

## Qué quedó afuera o se asumió

- **`SesionRevocadaError` conserva su nombre** por compatibilidad, aunque ahora también se usa para la sesión vencida; su mensaje dice cuál de los dos casos fue.
- **El PR #157 se cierra sin mergear.** Su rama salió de `testing` y traía 56 commits de promociones que no son de esta Tarea. Su único cambio real, el commit 58616d19, entra por esta Tarea con su autor original.
