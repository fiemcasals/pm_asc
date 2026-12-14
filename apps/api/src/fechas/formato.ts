import { ZONA_HORARIA } from '../horarios/horarios.types';

/**
 * Fecha y hora para lo que la API escribe como texto o HTML (HU-20 RF-09): `14/12/2026 13:36`.
 *
 * Da el mismo resultado que `fechaHora()` de la web (`apps/web/src/fechas/formato.ts`), que es el que muestra la tarjeta del
 * aviso: día/mes/año, hora de 24 horas (`hourCycle: 'h23'`, así la medianoche es 00:xx y nunca 24:xx) y siempre la hora de
 * Buenos Aires, esté donde esté el servidor. Un valor vacío o inválido devuelve '' y quien llama decide qué mostrar en su lugar.
 * Es sólo cómo se muestra: el dato guardado sigue siendo el ISO en UTC.
 */
export type ValorFecha = string | number | Date | null | undefined;

const PARTES = new Intl.DateTimeFormat('es-AR', {
  timeZone: ZONA_HORARIA,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** «14/12/2026 13:36». */
export function fechaHora(valor: ValorFecha): string {
  if (valor === null || valor === undefined || valor === '') return '';
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '';
  const p = Object.fromEntries(PARTES.formatToParts(fecha).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}
