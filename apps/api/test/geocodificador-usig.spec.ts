import { GeocodificadorUsigService, prepararConsultaCaba } from '../src/consorcios/geocodificador-usig.service';

describe('GeocodificadorUsigService (HU-01 RF-07)', () => {
  describe('prepararConsultaCaba', () => {
    it('agrega ", CABA" si la dirección no aclara jurisdicción', () => {
      expect(prepararConsultaCaba('  Av. Corrientes   1234  ')).toBe('Av. Corrientes 1234, CABA');
    });

    it('no duplica jurisdicción si ya dice CABA o Buenos Aires', () => {
      expect(prepararConsultaCaba('Av. Corrientes 1234, CABA')).toBe('Av. Corrientes 1234, CABA');
      expect(prepararConsultaCaba('Av. Santa Fe 3200, Ciudad Autónoma de Buenos Aires')).toBe(
        'Av. Santa Fe 3200, Ciudad Autónoma de Buenos Aires',
      );
    });
  });

  it('devuelve coincidencia exacta de CABA con coordenadas normalizadas', async () => {
    const fetchMock = jest.fn(async (url: string) => {
      expect(url).toContain('servicios.usig.buenosaires.gob.ar/normalizar/');
      expect(url).toContain('geocodificar=true');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          direccionesNormalizadas: [
            {
              direccion: 'CORRIENTES AV. 1234, CABA',
              nombre_calle: 'CORRIENTES AV.',
              altura: 1234,
              cod_partido: 'caba',
              coordenadas: { x: '-58.384222', y: '-34.603939' },
            },
          ],
        }),
      };
    });

    const svc = new GeocodificadorUsigService(fetchMock);
    const res = await svc.geocodificar('Av. Corrientes 1234');

    expect(res.estado).toBe('ok');
    expect(res.resultados).toEqual([
      {
        direccionNormalizada: 'CORRIENTES AV. 1234, CABA',
        calle: 'CORRIENTES AV.',
        altura: 1234,
        ubicacion: { latitud: -34.603939, longitud: -58.384222 },
      },
    ]);
  });

  it('filtra direcciones fuera de CABA o con coordenadas fuera de rango y evita duplicados', async () => {
    const svc = new GeocodificadorUsigService(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        direccionesNormalizadas: [
          {
            direccion: 'RIVADAVIA AV. 1200, SAN ISIDRO',
            nombre_calle: 'RIVADAVIA AV.',
            altura: 1200,
            cod_partido: 'san_isidro',
            coordenadas: { x: '-58.510000', y: '-34.470000' },
          },
          {
            direccion: 'RIVADAVIA AV. 1200, CABA',
            nombre_calle: 'RIVADAVIA AV.',
            altura: 1200,
            cod_partido: 'caba',
            coordenadas: { x: '-58.383100', y: '-34.608500' },
          },
          {
            direccion: 'RIVADAVIA AV. 1200, CABA',
            nombre_calle: 'RIVADAVIA AV.',
            altura: 1200,
            cod_partido: 'caba',
            coordenadas: { x: '-58.383100', y: '-34.608500' },
          },
          {
            direccion: 'COORDENADA INVALIDA 100, CABA',
            nombre_calle: 'COORDENADA INVALIDA',
            altura: 100,
            cod_partido: 'caba',
            coordenadas: { x: '-65.0', y: '-40.0' },
          },
        ],
      }),
    }));

    const res = await svc.geocodificar('Rivadavia 1200');
    expect(res.estado).toBe('ok');
    expect(res.resultados).toHaveLength(1);
    expect(res.resultados[0].direccionNormalizada).toBe('RIVADAVIA AV. 1200, CABA');
  });

  it('devuelve sin_resultados si USIG no encuentra coincidencias válidas en CABA', async () => {
    const svc = new GeocodificadorUsigService(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ direccionesNormalizadas: [] }),
    }));

    const res = await svc.geocodificar('Calle Inexistente 99999');
    expect(res.estado).toBe('sin_resultados');
    expect(res.resultados).toEqual([]);
    expect(res.mensaje).toMatch(/No se encontró/i);
  });

  it('devuelve no_disponible sin lanzar excepción si USIG responde error HTTP o falla la red', async () => {
    const svc503 = new GeocodificadorUsigService(async () => ({
      ok: false,
      status: 503,
      json: async () => ({}),
    }));
    const r1 = await svc503.geocodificar('Av. Cabildo 1540');
    expect(r1.estado).toBe('no_disponible');
    expect(r1.resultados).toEqual([]);

    const svcNet = new GeocodificadorUsigService(async () => {
      throw new Error('timeout');
    });
    const r2 = await svcNet.geocodificar('Av. Cabildo 1540');
    expect(r2.estado).toBe('no_disponible');
    expect(r2.resultados).toEqual([]);
  });
});
