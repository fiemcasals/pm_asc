# HU-07 · Entrega — RF-08: una visita fallida deja las máquinas del edificio en «Advertencia»

- **Requerimiento:** HU-07 / RF-08 — `REQ-1796069211848`
- **Rama:** `feature/hu-07-hu-07-protocolo-de-visitas-fal/req-1796069211848-fix-una-visita-fallida-deja-las-maquinas`
- **Script:** [RF-08-entrega.sh](RF-08-entrega.sh)

## 1. Qué quedó implementado

Antes, `POST /api/visitas-fallidas` registraba la visita fallida y la advertencia del edificio, pero las máquinas seguían en «Pendiente de
Visita»: sólo el informe de visita cambiaba su estado. «Advertencia» existía únicamente en el semillero de ejemplo.

Ahora `VisitasFallidasService`, después de guardar la visita fallida, deja **cada máquina del edificio en «Advertencia»** con su visita:
- la fecha: la del dispositivo, o la del servidor si no viene;
- el RT como inspector;
- la causa como `motivoAdvertencia`.

Lo hace con `FirmanteService.registrarVisita`, el mismo camino que usa el informe para «Recorrida». Por eso queda guardado en
`firma_visitas`, sobrevive a un reinicio y **no pisa una firma ya autorizada**.

Con eso, sin tocar nada más, funcionan con datos reales:
- el estado y el filtro «Advertencia» del backoffice (HU-05);
- «Reclamar a Admin»;
- la vista de firma;
- el conteo de advertencias del Portal ECA.

Si una máquina no se pudo guardar, la visita fallida igual queda registrada (es la constancia legal) y el error queda escrito en el log.

## 2. Condiciones de aprobación

| # | Condición | Cómo se verifica |
|---|---|---|
| 1 | Las 2 máquinas en «Advertencia» con la fecha, el RT como inspector y la causa como motivo | e2e criterio 1 (monitoreo, detalle y vista de firma) y int contra PostgreSQL; guía, paso 1 |
| 2 | «Reclamar a Admin» → 201 con la administración; el segundo, 409 | e2e criterio 2 e int; guía, paso 2 |
| 3 | Sigue en «Advertencia» con la misma visita después de reiniciar; un informe con la máquina en uso la pasa a «Recorrida» | e2e criterio 3 (con los repositorios en memoria conservados) e int (PostgreSQL real) |
| 4 | El Portal ECA cuenta esas máquinas en advertencias | e2e criterio 4 (`GET /api/eca/cobertura`: +2) |
| 5 | Pruebas por HTTP y contra PostgreSQL real de 1 a 3, con su propio edificio | `visita-fallida-advertencia.e2e-spec.ts` (4) e `.int-spec.ts` (1), que crea y borra su edificio. Sin el cambio, las 4 del e2e fallan. |

## 3. Guía de prueba en pantalla

Datos: un edificio con 2 máquinas, con su terna. El RT registra una visita fallida (`⚠️ Registrar Visita Fallida`, o
`POST /api/visitas-fallidas`).

### Paso 1 — Secretaría › Monitoreo: las máquinas en «Advertencia»

La Secretaría entra a `Secretaría (Edificios y Máquinas)` › `Monitoreo`. Las 2 máquinas del edificio dicen `Advertencia`, con la fecha y
hora de la visita fallida y el RT como inspector, y ofrecen `Reclamar a Admin`.

![Paso 1: máquinas en Advertencia con «Reclamar a Admin»](imagenes/RF-08-paso-1.png)

### Paso 2 — «Reclamar a Admin»

Al apretarlo, la fila pasa a mostrar `Reclamo enviado a <administración> el <fecha>`.

![Paso 2: reclamo enviado](imagenes/RF-08-paso-2.png)

Verificado el 30/11/2026 en Chrome, contra la API de esta rama y PostgreSQL.

## 4. Cómo se prueba

```bash
npm run db:up
DATABASE_URL=… DATABASE_APP_PASSWORD=… bash docs/pruebas/hu-07-hu-07-protocolo-de-visitas-fal/RF-08-entrega.sh [--carga 5]
```

Con la API levantada y los datos de demo, corre además HU-05 RF-01.

## 5. Pruebas en verde

| Comando | Resultado |
|---|---|
| `RF-08-entrega.sh --carga 3` | 7 ok, 0 con error |
| `npm test -w apps/api` | 118 suites, 1795 tests (4 nuevos) |
| `npm run test:int` | sólo fallan las 6 suites de HU-08 RF-11, como antes de este cambio |
| HU-05 RF-01 (script de entrega) | antes 20 / 2, ahora **22 / 0** |
| HU-05 RF-02 (script de entrega) | antes 11 / 8, ahora **16 / 3** (las 3 son el checklist de la alerta y la foto vacía) |

## 6. Qué quedó afuera o se asumió

- **La fecha de la visita es la del dispositivo del RT** cuando la manda (la del servidor si no), igual que el informe de visita.
- **Con 3 advertencias el edificio queda bloqueado**, como antes (HU-07). Las máquinas siguen en «Advertencia» hasta que un informe de
  visita con la máquina en uso las pase a «Recorrida».
- **Un informe que deja una máquina «fuera de servicio»** conserva su «Advertencia», como ya lo hacía `informes.service`.
