import { describe, expect, it, vi } from 'vitest';

vi.mock('../auth/sesion', () => ({
  fetchConSesion: (url: string, init?: RequestInit) =>
    init === undefined ? (globalThis.fetch as typeof fetch)(url) : (globalThis.fetch as typeof fetch)(url, init),
}));

import { esDireccionGeocodificable, geocodificarDireccion } from './consorcios';

describe('geocodificación automática de consorcios (HU-01 RF-07)', () => {
  describe('esDireccionGeocodificable', () => {
    it('acepta calle con altura suficiente', () => {
      expect(esDireccionGeocodificable('Av. Corrientes 1234')).toBe(true);
      expect(esDireccionGeocodificable('Callao 450, CABA')).toBe(true);
    });

    it('ignora textos demasiado cortos o sin altura numérica', () => {
      expect(esDireccionGeocodificable('')).toBe(false);
      expect(esDireccionGeocodificable('Av.')).toBe(false);
      expect(esDireccionGeocodificable('Av. Corrientes')).toBe(false);
      expect(esDireccionGeocodificable('12345')).toBe(false);
    });
  });

  describe('geocodificarDireccion', () => {
    it('devuelve las coincidencias exactas de CABA desde la API', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          estado: 'ok',
          resultados: [
            {
              direccionNormalizada: 'CORRIENTES AV. 1234, CABA',
              calle: 'CORRIENTES AV.',
              altura: 1234,
              ubicacion: { latitud: -34.603939, longitud: -58.384222 },
            },
          ],
        }),
      }) as unknown as typeof fetch;

      const res = await geocodificarDireccion('Av. Corrientes 1234');
      expect(res.estado).toBe('ok');
      expect(res.resultados).toHaveLength(1);
      expect(res.resultados[0].ubicacion).toEqual({ latitud: -34.603939, longitud: -58.384222 });
    });

    it('devuelve no_disponible sin romper la pantalla si la API responde error o sin conexión', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 }) as unknown as typeof fetch;
      const r1 = await geocodificarDireccion('Av. Cabildo 1540');
      expect(r1.estado).toBe('no_disponible');
      expect(r1.resultados).toEqual([]);

      globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
      const r2 = await geocodificarDireccion('Av. Cabildo 1540');
      expect(r2.estado).toBe('no_disponible');
      expect(r2.resultados).toEqual([]);
    });
  });
});
