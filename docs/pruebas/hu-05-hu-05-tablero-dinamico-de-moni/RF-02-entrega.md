# HU-05 · RF-02 — Script de entrega

Este Requerimiento no tenía documento de entrega. Éste registra sólo el cambio de HU-08 RF-10 en su script.

## HU-08 RF-10 (30/11/2026): el script usa su propio equipo

Las máquinas de ejemplo con que probaba (las de Corrientes, Santa Fe o Callao del semillero viejo) ya no existen cuando la API corre con
base (HU-08 RF-06). Ahora `RF-02-entrega.sh` arma su propio edificio, con sus máquinas y la misma terna que tenían, usando
`docs/pruebas/_comun/datos-propios.sh`, y lo borra al terminar. **Lo único que cambió es el equipo**: las comprobaciones son las mismas.

- Contra la API en vivo con los datos de demo: antes **4 / 15**, ahora **11 / 8** (bien / con error).
- De las 8 que fallaban, las 5 de «Advertencia» pasan desde HU-07 RF-08: el script da **16 / 3**. Las 3 que quedan son el checklist de la alerta, que ningún flujo carga, y la foto de cables vacía, que la API ya no acepta.
- El detalle está en la cabecera del script y en [la tabla de HU-08 RF-10](../../decisiones/2026-11-30-scripts-de-entrega-con-equipos-propios/README.md).
