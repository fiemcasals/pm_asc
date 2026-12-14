# HU-20 — OBSERVACIONES Y CORRECCIONES (`RF-02` y `RF-03`)

**Rama de desarrollo:** `feature/hu-20-observaciones-y-correcciones/rf-02-rf-03-terna-usuarios-reales`  
**Responsable:** Gonzalo  
**Estado:** Implementado, verificado con Playwright (26/26) y tests automatizados, pendiente de aprobación para promoción a `dev`.

---

## 1. Resumen de lo implementado

### `HU-20 RF-02` — Elegir usuarios reales en «Asignación de Roles de Trabajo»
- Se incorporó el endpoint `GET /api/consorcios/responsables` (solo accesible para `secretaria` y `administrador`, devuelve `403` a otros roles) que entrega los usuarios activos de **«Usuarios y permisos»** separados por rol: **RT de Calle**, **Firmante AGC** y **ECA** (agrupadas por nombre de empresa sin duplicados).
  > *Nota de coordinación con `RF-01` (Germán):* este endpoint cubre la consulta base del catálogo de responsables para poder probar `RF-02` y `RF-03` de punta a punta contra PostgreSQL real; Germán puede reutilizarlo o ampliarlo si suma campos adicionales en `RF-01` y `RF-04`.
- Se creó el componente reutilizable `CamposTerna.tsx` y el helper `combinarDirectorioConUsuarios()` (`apps/web/src/consorcios/roles.ts`):
  - Lista primero el grupo **«Usuarios del sistema»** mostrando `Nombre y Apellido (usuario)` (o el nombre de la empresa en el caso de ECA), guardando el identificador exacto (`usuario` o `eca`) que usan los portales y RLS.
  - Autocompleta teléfono y email desde la ficha del usuario (y hereda el último contacto usado en ternas previas si faltaba en la ficha).
  - Muestra confirmación verde (`✓ Vinculado a la cuenta del sistema: ...`) cuando el elegido corresponde a un usuario activo.
  - Mantiene compatibilidad con nombres históricos ya guardados en otro grupo (`Otros nombres ya usados · (sin cuenta vinculada)`) y muestra un aviso claro en ámbar si se escribe un nombre suelto que no corresponde a ningún usuario o si faltan teléfono y email.

### `HU-20 RF-03` — Cargar edificio y asignar su terna en el mismo formulario
- En **Secretaría › + Alta de Nuevo Consorcio** (`FormularioConsorcio.tsx`) se agregó la sección opcional **«4. Terna de Responsables (Opcional)»** reutilizando `CamposTerna` junto con el botón **«Limpiar terna»**.
- Validación inteligente (`validarTernaOpcional`):
  - Si se dejan los 3 roles vacíos: el edificio se crea normalmente sin terna (se puede asignar después).
  - Si se empieza a completar alguno pero faltan roles o contacto: bloquea el envío **antes** de crear el edificio (no genera edificios huérfanos).
  - Si están los 3 completos: registra el edificio (con ubicación automática USIG GCBA) y guarda su terna en el mismo flujo, dejando el edificio inmediatamente visible para el RT, el Firmante y la ECA.

---

## 2. Cacería de bugs y hallazgos durante las pruebas con Playwright

Durante las pruebas reales de punta a punta con usuarios recién creados (sin edificios previos), se buscaron fallas en toda la cadena **Secretaría → PostgreSQL/RLS → Mapa del RT → Portal Firmante → Portal ECA → Chat Operativo**:

### Bugs reales encontrados y corregidos en esta rama
1. **Portal ECA arrancaba fijo en `Noviembre 2026` (`2026-11`) en lugar del mes actual (`2026-12`)**:
   - *Impacto:* Al asignar hoy (diciembre 2026) un edificio nuevo a una ECA y loguearse con ese usuario ECA, el portal mostraba **0 máquinas** hasta cambiar manualmente el mes.
   - *Corrección (`apps/web/src/eca/PortalEca.tsx`):* Ahora el mes inicial se calcula dinámicamente en zona horaria de Buenos Aires (`America/Argentina/Buenos_Aires`) y el selector genera la ventana de meses en torno al mes vigente.
2. **Portal ECA (vista Secretaría / Administrador) tenía solo 3 ECAs fijas en código (`EMPRESAS_DISPONIBLES`)**:
   - *Impacto:* Si Secretaría creaba una ECA nueva (ej. `Conservadora Prueba HU20 S.R.L.` o `ECA Demo`), no podía elegirla en el desplegable de Portal ECA.
   - *Corrección (`apps/web/src/eca/PortalEca.tsx`):* Cuando ingresa Secretaría o Administrador, el selector consulta `GET /api/consorcios/responsables` y agrega automáticamente todas las ECAs reales activas del sistema.

### Hallazgos fuera de alcance (para tener en cuenta / tareas de seguimiento)
1. **Alta de usuarios (`POST /api/usuarios`) no guarda campo `telefono`**: aunque la tabla `usuarios` en PostgreSQL tiene columna `telefono`, el formulario de *Usuarios y permisos* y `POST /api/usuarios` actualmente solo reciben `email`. Hoy el sistema lo compensa autocompletando el email (que ya alcanza para guardar la terna) y heredando el teléfono si se cargó en alguna terna previa, pero conviene habilitar `telefono` en *Usuarios y permisos* como mejora menor.
2. **Cartel flotante de alertas críticas (`alerta-falla-critica`) en Secretaría**: si hay varias alertas críticas sin cerrar en cola, el toast se posiciona arriba a la derecha sobre el botón `+ Alta de Nuevo Consorcio` hasta que se descartan.
3. **Menú lateral visible para Firmante y ECA**: al iniciar sesión como Firmante o ECA, la barra lateral sigue mostrando enlaces a otras pantallas (el backend bloquea los datos con `403`, pero a nivel UX conviene ocultar accesos que no corresponden al rol en una mejora futura).

---

## 3. Evidencia de pruebas Playwright (26/26 en verde, 0 errores HTTP 5xx)

| Caso verificado en Chrome real (Playwright) | Resultado |
|---|---|
| Creación de 4 usuarios nuevos (`rt.prueba.hu20`, `firmante.prueba.hu20`, `eca.prueba.hu20`, `rt.sincontacto.hu20`) y aparición inmediata en `GET /api/consorcios/responsables` | ✅ PASS |
| Bloqueo de `GET /api/consorcios/responsables` para rol `rt_calle` (`403 Forbidden`) | ✅ PASS |
| Selectores de `Alta de Consorcio` listan los usuarios recién creados con `Nombre (usuario)` / empresa ECA | ✅ PASS |
| Aviso inline para usuario sin contacto (`rt.sincontacto.hu20`) y para nombre manual sin cuenta | ✅ PASS |
| Autocompletado de email y badge verde `✓ Vinculado a la cuenta del sistema` | ✅ PASS |
| Terna parcial en Alta bloquea envío antes de guardar y **no** crea edificio huérfano | ✅ PASS |
| Alta de consorcio + ubicación automática USIG + terna completa en un solo paso | ✅ PASS |
| Alta de consorcio dejando la terna vacía sigue funcionando sin errores | ✅ PASS |
| Pantalla «Asignación de Roles de Trabajo» preselecciona los usuarios reales guardados | ✅ PASS |
| **Cross-rol RT:** `rt.prueba.hu20` ve el edificio en su Mapa y en Chat Operativo al instante | ✅ PASS |
| **Cross-rol Firmante:** `firmante.prueba.hu20` ve exactamente las 2 máquinas (`M1`, `M2`) al instante | ✅ PASS |
| **Cross-rol ECA:** `eca.prueba.hu20` abre directo en `Diciembre 2026` y ve las 2 máquinas (`M1`, `M2`) al instante | ✅ PASS |
| **Portal ECA (Secretaría):** El desplegable incluye la nueva ECA `Conservadora Prueba HU20 S.R.L.` | ✅ PASS |
| **Reasignación de terna:** Al cambiar de `rt.prueba.hu20` a `rt.beto`, el primero deja de ver el edificio y `rt.beto` lo ve de inmediato | ✅ PASS |
| **RLS PostgreSQL:** `consorcios.eca_nombre` sincronizado con la ECA elegida en la terna | ✅ PASS |

### Capturas de evidencia

1. **Bloqueo de terna parcial sin crear edificio huérfano (`RF-03`):**  
   ![Terna parcial bloqueada](imagenes/01-rf03-terna-parcial-bloqueada.png)

2. **Sección 4 «Terna de Responsables» completa con cuentas vinculadas (`RF-03`):**  
   ![Alta con terna completa](imagenes/02-rf03-alta-terna-completa.png)

3. **Edificio creado con ubicación USIG automática y ficha visible (`RF-03`):**  
   ![Alta exitosa](imagenes/03-rf03-alta-exito.png)

4. **Pantalla «Asignación de Roles de Trabajo» con usuarios reales preseleccionados (`RF-02`):**  
   ![Asignación de Roles](imagenes/04-rf02-asignacion-roles-usuarios-reales.png)

5. **Portal RT de Calle (`rt.prueba.hu20`) viendo el edificio recién asignado y su pin en el mapa:**  
   ![RT ve edificio](imagenes/05-crossrol-rt-ve-edificio.png)

6. **Portal Firmante (`firmante.prueba.hu20`) viendo exactamente `M1` y `M2` al instante:**  
   ![Firmante ve máquinas](imagenes/06-crossrol-firmante-ve-edificio.png)

7. **Portal ECA (`eca.prueba.hu20`) abriendo directo en Diciembre 2026 con `M1` y `M2`:**  
   ![ECA ve flota](imagenes/07-crossrol-eca-ve-edificio.png)

---

## 4. Pruebas automatizadas ejecutadas

- `npm run verify` (`typecheck` API + Web + `jest` + `vitest`): **100 % en verde** (incluye `apps/api/test/consorcios-responsables.e2e-spec.ts` y los nuevos tests en `apps/web/src/consorcios/roles.test.ts`).
- Script de verificación en vivo de API: `docs/pruebas/hu-20-observaciones-y-correcciones/RF-02-RF-03-entrega.sh`.
