import { CABECERAS_INFORME_REMITO, renderRemitoInforme } from '../src/eca/remito-informe';
import { RemitoTecnicoResponse } from '../src/eca/eca.types';

// El informe del remito se abre sin sesión desde un enlace y muestra textos que escriben las personas (la causa de la parada, las
// observaciones del checklist, los nombres). Todo sale escapado y la página no ejecuta nada.
const ATAQUE = '<img src=x onerror="document.title=\'INYECTADO\'">';

function remito(cambios: Partial<RemitoTecnicoResponse> = {}): RemitoTecnicoResponse {
  return {
    id: 'REM-1',
    alertaId: 'ALT-1',
    maquinaId: 'MAQ-1',
    codigoAGC: 'AGC-001',
    nombreMaquina: 'M1',
    edificio: { direccion: 'Av. Callao 850', consorcio: 'Consorcio Callao', administracion: 'Admin' },
    eca: 'MAICON Mantenimiento',
    tipoAlerta: 'cabina_trabada',
    titulo: 'Cabina trabada',
    motivo: 'La cabina quedó entre pisos',
    fotografiaCabinaTrabada: null,
    checklist: [{ item: 'Botón de PARE', estado: 'Falla', observaciones: 'No responde' }],
    fechaDeteccion: '2026-12-18T10:00:00.000Z',
    acuseLegal: { registrado: false, fechaHora: '', usuario: '' },
    ...cambios,
  } as RemitoTecnicoResponse;
}

describe('Informe del remito (enlace sin sesión)', () => {
  it('conserva lo que ya mostraba: marca, viewport, checklist y datos del equipo', () => {
    const html = renderRemitoInforme(remito());
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('MAICON S.R.L.');
    expect(html).toContain('viewport');
    expect(html).toContain('Checklist de Seguridad');
    expect(html).toContain('AGC-001 - M1');
    expect(html).toContain('Av. Callao 850 (Consorcio Callao)');
    expect(html).toContain('La cabina quedó entre pisos');
  });

  it('escapa todo lo que escribe una persona, en cada lugar donde sale', () => {
    const html = renderRemitoInforme(
      remito({
        titulo: ATAQUE,
        codigoAGC: ATAQUE,
        nombreMaquina: ATAQUE,
        eca: ATAQUE,
        motivo: ATAQUE,
        edificio: { direccion: ATAQUE, consorcio: ATAQUE, administracion: ATAQUE },
        checklist: [{ item: ATAQUE, estado: ATAQUE as never, observaciones: ATAQUE }],
        acuseLegal: { registrado: true, fechaHora: '2026-12-18T10:00:00.000Z', usuario: ATAQUE },
      }),
    );
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('onerror="');
    expect(html).toContain('&lt;img src=x onerror=&quot;document.title=&#39;INYECTADO&#39;&quot;&gt;');
    // Lo único con etiqueta <img> en la página sería la foto, y acá no hay.
    expect(html).not.toMatch(/<img\b/);
  });

  it('una foto que intenta salirse del atributo o usar otro esquema no se muestra', () => {
    for (const foto of [
      'x" onerror="document.title=\'INYECTADO\'',
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      'https://sitio.com/a.png" onload="alert(1)',
      'https://sitio.com/a b.png',
    ]) {
      const html = renderRemitoInforme(remito({ fotografiaCabinaTrabada: foto }));
      expect(html).not.toMatch(/<img\b/);
      expect(html).not.toContain('onerror=');
      expect(html).not.toContain('onload=');
    }
  });

  it('una foto legítima (data URL de imagen, https o ruta de la API) sigue mostrándose', () => {
    for (const foto of ['data:image/jpeg;base64,/9j/4AAQSkZJRg==', 'https://sitio.com/foto.png', '/api/paradas/PAR-1/foto']) {
      const html = renderRemitoInforme(remito({ fotografiaCabinaTrabada: foto }));
      expect(html).toContain(`<img src="${foto}"`);
    }
  });

  it('el navegador no ejecuta nada de esta página, aunque algo se escapara mal', () => {
    const csp = CABECERAS_INFORME_REMITO['Content-Security-Policy'];
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toMatch(/script-src/);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'none'");
    expect(CABECERAS_INFORME_REMITO['X-Content-Type-Options']).toBe('nosniff');
    expect(CABECERAS_INFORME_REMITO['Content-Type']).toContain('text/html');
  });
});
