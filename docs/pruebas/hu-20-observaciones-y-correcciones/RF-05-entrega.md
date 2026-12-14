# HU-20 RF-05 — Alertas de parada con Confirmar/Rechazar en Portal Firmante y correcciones visuales

**Requerimiento:** `REQ-1797253773265` (`HU-20 RF-05`)  
**Rama:** `feature/hu-20-hu-20-observaciones-y-correcci/req-1797253773265-mostrar-alertas-de-parada-con-confirmar`

## Qué se implementó
1. **Portal Firmante ([PortalFirmante.tsx](../../../apps/web/src/firmante/PortalFirmante.tsx) y [firmante.ts](../../../apps/web/src/firmante/firmante.ts)):**
   - Carga los reportes de parada activos desde `GET /api/paradas` en paralelo con las máquinas asignadas.
   - Muestra un aviso destacado en rojo (`🚨 Fuera de Servicio`) o ámbar (`⚠️ Reparación Urgente`) dentro de la tarjeta del equipo con el motivo y el estado de confirmación (`Pendiente de confirmación` / `Confirmado`).
   - Cuando el usuario es Firmante y la parada está pendiente, habilita los botones **«✓ Confirmar parada»** (`POST /api/paradas/:id/confirmar`) y **«✕ Rechazar parada»** con campo de motivo (`POST /api/paradas/:id/rechazar`), actualizando el estado en tiempo real. En modo lectura (Secretaría/Admin) muestra la alerta pero oculta los botones de decisión.
2. **Modal de Auditoría ([ModalAuditoria.tsx](../../../apps/web/src/firmante/ModalAuditoria.tsx)):**
   - El recuadro de la firma del encargado ahora usa fondo blanco (`#ffffff`) para que los trazos oscuros sean 100 % legibles en Modo Oscuro.
   - `formatearTituloMaquina` evita duplicar el prefijo `M1: M1:` en el encabezado del modal.
3. **Portal ECA ([AlertasCriticas.tsx](../../../apps/web/src/eca/AlertasCriticas.tsx)):**
   - Corrige singular/plural en el encabezado: `1 equipo requiere intervención inmediata` vs `N equipos requieren intervención inmediata`.

## Verificación
- **Vitest (`apps/web`):** 55 archivos / **1.092 tests en verde** (incluye 6 tests nuevos en `apps/web/src/firmante/paradas-y-auditoria.test.ts`).
- **Playwright (Chrome real):**
  - Alerta `Fuera de Servicio` + `PENDIENTE DE CONFIRMACIÓN` visible en Portal Firmante: ![Pendiente](imagenes/RF-05-01-firmante-alerta-parada-pendiente.png)
  - Confirmación en vivo desde Portal Firmante pasando a `CONFIRMADO`: ![Confirmado](imagenes/RF-05-02-firmante-parada-confirmada.png)
  - Título sin `M1: M1:` en Modal de Auditoría y singular en Portal ECA: ![ECA singular](imagenes/RF-05-04-eca-singular.png)
