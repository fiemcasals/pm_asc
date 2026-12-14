# HU-20 RF-06 — Paradas críticas visibles en Secretaría › Avisos a la ECA

**Requerimiento:** `REQ-1797253773547` (`HU-20 RF-06`)  
**Rama:** `feature/hu-20-hu-20-observaciones-y-correcci/req-1797253773547-registrar-aviso-en-secretaria-avisos-a-l`

## Qué se implementó
- En [paradas.service.ts](../../../apps/api/src/paradas/paradas.service.ts), se inyectó `AvisosService` mediante `@Optional() @Inject(forwardRef(() => AvisosService))` y al guardar un reporte de parada (`Fuera de Servicio` o `Reparación Urgente`) se llama a `this.avisos.paraAlertaDeMaquina(maquina)`.
- De esta forma, toda parada crítica reportada por un RT de Calle:
  1. Aparece de inmediato en `GET /api/avisos` y en **Secretaría › Avisos a la ECA** con estado **`Pendiente de revisión`** (nunca sale sola sin aprobación humana).
  2. Permite descargar el **PDF Legal** (`GET /api/avisos/:id/pdf-legal`, HTTP 200 con `%PDF-`) y aprobar/enviar el aviso a la ECA y al Firmante (`POST /api/avisos/:id/aprobar`).
  3. Mantiene **idempotencia total**: reintentos con el mismo `clientReportId` no duplican ni la parada ni el aviso.

## Verificación
- **Jest e2e (`apps/api`):** nueva suite [paradas-avisos.e2e-spec.ts](../../../apps/api/test/paradas-avisos.e2e-spec.ts) verificando los 3 criterios en verde (`123/123` suites API).
- **Playwright (Chrome real + PostgreSQL):**
  - Parada `Fuera de Servicio` visible de inmediato en *Secretaría › Avisos a la ECA* como `Pendiente de revisión`: ![Aviso pendiente](imagenes/RF-06-01-secretaria-aviso-parada-pendiente.png)
  - Descarga de PDF Legal (`HTTP 200`, `3.749 bytes`, `%PDF-`) y aprobación/envío por Chat al Firmante y a la ECA: ![Aviso enviado](imagenes/RF-06-02-secretaria-aviso-parada-enviado.png)
