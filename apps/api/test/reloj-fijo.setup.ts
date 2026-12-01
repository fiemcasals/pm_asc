/**
 * HU-09 RF-03: las pruebas de la API no dependen del día en que se corren. Antes de cada archivo de pruebas, la fecha se fija en
 * RELOJ_FIJO (por defecto el 25/11/2026 a las 12:00 en Buenos Aires, el mes del semillero de máquinas de ejemplo) y el tiempo sigue
 * pasando desde ahí. Las pruebas que necesitan otro momento (el borde de un mes, por ejemplo) llaman a fijarReloj (test/reloj.ts).
 *
 *   RELOJ_FIJO=2026-12-01T02:00:00Z npm test        # la suite entera en otro instante
 */
import { fijarReloj } from './reloj';

fijarReloj(process.env.RELOJ_FIJO || '2026-11-25T15:00:00Z');
