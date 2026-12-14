import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { renderInforme } from '../src/fallas-criticas/fallas-criticas.controller';
import { FallasCriticasService } from '../src/fallas-criticas/fallas-criticas.service';
import { InformeFalla } from '../src/fallas-criticas/fallas-criticas.types';
import { fechaHora } from '../src/fechas/formato';
import { FirmanteService } from '../src/firmante/firmante.service';
// El formateador de la tarjeta del aviso (la web): el informe tiene que dar lo mismo que ella.
import { fechaHora as fechaHoraDeLaTarjeta } from '../../web/src/fechas/formato';

// HU-20 RF-09: las fechas del informe de falla crítica, en 24 horas y hora de Buenos Aires (UTC-3).
const REGISTRADO = '2026-12-14T16:36:35.797Z'; // 13:36 del 14/12/2026 (el ejemplo del pedido)
const SOLUCIONADA = '2026-12-14T17:05:00.000Z'; // 14:05
const MEDIANOCHE = '2026-12-15T03:05:00.000Z'; // 00:05 del 15
const BASE = { maquinaId: 'MAQ-CALLAO-M1', inspector: 'dev-ma-2', cablesDesgastados: false, limitadorAnulado: true };

/**
 * Corre el formateador en un proceso aparte con la zona horaria `tz`. Dentro de Jest `process.env` es una copia y cambiarle
 * `TZ` no mueve el reloj del proceso, así que la única forma de probarlo de verdad es arrancar otro con esa zona.
 */
function enOtraZona(tz: string, momentos: string[]): { horaDelProceso: number; fechas: string[] } {
  const guion = `
    const ts = require('typescript'), fs = require('fs');
    require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2022' } }).outputText, f);
    const { fechaHora } = require(${JSON.stringify(join(__dirname, '../src/fechas/formato.ts'))});
    const momentos = ${JSON.stringify(momentos)};
    console.log(JSON.stringify({ horaDelProceso: new Date(momentos[0]).getHours(), fechas: momentos.map(fechaHora) }));
  `;
  const salida = execFileSync(process.execPath, ['-e', guion], { cwd: __dirname, env: { ...process.env, TZ: tz }, encoding: 'utf8' });
  return JSON.parse(salida);
}

function informe(extra: Partial<InformeFalla> = {}): InformeFalla {
  const service = new FallasCriticasService(new FirmanteService());
  return { ...service.registrarInforme(BASE).informe, registradoEn: REGISTRADO, ...extra };
}
const solucionado = () => informe({ solucionadaPor: 'secretaria', solucionadaEn: SOLUCIONADA });

describe('fechaHora de la API', () => {
  it('día/mes/año hora:minutos en 24 horas: una hora de la tarde se lee 13:36, nunca 01:36 ni con a. m./p. m.', () => {
    expect(fechaHora(REGISTRADO)).toBe('14/12/2026 13:36');
    expect(fechaHora('2026-11-21T18:15:07.000Z')).toBe('21/11/2026 15:15');
    expect(fechaHora(REGISTRADO)).not.toMatch(/(a|p)\. ?m\./i);
  });

  it('la medianoche es 00:05 (nunca 24:05) y acepta texto ISO, milisegundos y Date', () => {
    expect(fechaHora(MEDIANOCHE)).toBe('15/12/2026 00:05');
    expect(fechaHora(MEDIANOCHE)).not.toMatch(/24:/);
    expect(fechaHora(Date.parse(REGISTRADO))).toBe('14/12/2026 13:36');
    expect(fechaHora(new Date(REGISTRADO))).toBe('14/12/2026 13:36');
  });

  it('un valor vacío o inválido devuelve texto vacío', () => {
    for (const v of [null, undefined, '', 'ayer', Number.NaN]) expect(fechaHora(v)).toBe('');
  });

  it('da lo mismo que la tarjeta del aviso para cualquier momento, también en el cambio de día', () => {
    const momentos = [REGISTRADO, SOLUCIONADA, MEDIANOCHE, '2026-01-01T02:59:59.000Z', '2026-01-01T03:00:00.000Z', '2026-06-30T23:59:00.000Z', '2026-11-22T03:05:00.000Z'];
    for (const m of momentos) expect(fechaHora(m)).toBe(fechaHoraDeLaTarjeta(m));
  });
});

describe('renderInforme: fechas (HU-20 RF-09)', () => {
  it('criterio 1: «Registrado» se muestra como día/mes/año hora:minutos en 24 horas, no como el ISO guardado', () => {
    const html = renderInforme(informe());

    expect(html).toContain('<dt>Registrado</dt><dd>14/12/2026 13:36</dd>');
    expect(html).not.toContain(REGISTRADO);
    expect(html).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:/);
  });

  it('criterio 2: en una falla solucionada, «Solucionada el» usa el mismo formato', () => {
    const html = renderInforme(solucionado());

    expect(html).toContain('<dt>Solucionada por</dt><dd>secretaria</dd>');
    expect(html).toContain('<dt>Solucionada el</dt><dd>14/12/2026 14:05</dd>');
    expect(html).not.toContain(SOLUCIONADA);
  });

  it('criterio 3: las dos horas son las de Buenos Aires aunque el servidor esté en otra zona horaria, y coinciden con la tarjeta', () => {
    const momentos = [REGISTRADO, SOLUCIONADA, MEDIANOCHE];
    const horaLocal: Record<string, number> = { UTC: 16, 'Asia/Tokyo': 1, 'America/Los_Angeles': 8 };

    for (const tz of Object.keys(horaLocal)) {
      const { horaDelProceso, fechas } = enOtraZona(tz, momentos);
      expect(horaDelProceso).toBe(horaLocal[tz]); // el proceso de verdad está en otra zona: no son las 13
      expect(fechas).toEqual(['14/12/2026 13:36', '14/12/2026 14:05', '15/12/2026 00:05']);
      expect(fechas).toEqual(momentos.map((m) => fechaHoraDeLaTarjeta(m)));
    }
    const html = renderInforme(solucionado());
    expect(html).toContain(`<dt>Registrado</dt><dd>${fechaHoraDeLaTarjeta(REGISTRADO)}</dd>`);
    expect(html).toContain(`<dt>Solucionada el</dt><dd>${fechaHoraDeLaTarjeta(SOLUCIONADA)}</dd>`);
  });

  it('criterio 4: un informe ya guardado (ISO en UTC) también se ve con el formato, y el dato guardado no cambia', () => {
    const guardado = informe();
    const antes = JSON.stringify(guardado);

    const html = renderInforme(guardado);

    expect(html).toContain('<dt>Registrado</dt><dd>14/12/2026 13:36</dd>');
    expect(JSON.stringify(guardado)).toBe(antes);
    expect(guardado.registradoEn).toBe(REGISTRADO);
  });

  it('criterio 4: una falla sin solucionar sigue sin mostrar «Solucionada por» ni «Solucionada el»', () => {
    const html = renderInforme(informe());

    expect(html).not.toContain('Solucionada por');
    expect(html).not.toContain('Solucionada el');
  });

  it('si el valor guardado no es una fecha se muestra tal cual (escapado), no en blanco', () => {
    const html = renderInforme(informe({ registradoEn: '<b>ayer</b>' }));

    expect(html).toContain('<dt>Registrado</dt><dd>&lt;b&gt;ayer&lt;/b&gt;</dd>');
  });
});
