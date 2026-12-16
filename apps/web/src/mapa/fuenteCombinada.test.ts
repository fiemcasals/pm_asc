import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PMTiles, Protocol } from 'pmtiles';
import { describe, expect, it, vi } from 'vitest';
import { PROVINCIA, ZOOM_BASE_DEL_PAQUETE } from './config';
import { BlobSource } from './fuenteBlob';
import { combinarArchivos, cubreLaProvincia, type Archivo } from './fuenteCombinada';

// HU-20 RF-08 — primero lo guardado en el celular, y del servidor solo lo que falta.
const CABA_REAL = fileURLToPath(new URL('../../public/mapa/caba.pmtiles', import.meta.url));

const cabecera = (minLon: number, minLat: number, maxLon: number, maxLat: number) => ({ minLon, minLat, maxLon, maxLat, minZoom: 0, maxZoom: 15 });
const mosaico = (marca: number) => ({ data: new Uint8Array([marca]).buffer });

function archivo(getZxy: (z: number, x: number, y: number) => Promise<{ data: ArrayBuffer } | undefined>): Archivo {
  return {
    source: { getKey: () => 'falso', getBytes: vi.fn() },
    getHeader: async () => cabecera(-58.535, -34.705, -58.335, -34.525) as never,
    getZxy: vi.fn(getZxy) as never,
  };
}

/** El guardado tiene solo el mosaico del zoom 1; el servidor, todos. */
function armar({ red = true, servidor = async () => mosaico(2) as { data: ArrayBuffer } | undefined } = {}) {
  const guardado = archivo(async (z) => (z === 1 ? mosaico(1) : undefined));
  const abrir = vi.fn(() => archivo(servidor));
  const combinado = combinarArchivos(guardado, abrir, 'combinado', () => red);
  return { combinado, abrir };
}

const marcaDe = (r: { data: ArrayBuffer } | undefined) => (r ? new Uint8Array(r.data)[0] : null);

describe('cubreLaProvincia', () => {
  it('el paquete de la provincia sí; el mapa de antes, de CABA, no', () => {
    expect(cubreLaProvincia(cabecera(PROVINCIA.oeste, PROVINCIA.sur, PROVINCIA.este, PROVINCIA.norte))).toBe(true);
    expect(cubreLaProvincia(cabecera(-58.535, -34.705, -58.335, -34.525))).toBe(false);
  });

  it('el archivo de CABA del repositorio se reconoce como el de antes', async () => {
    const real = new PMTiles(new BlobSource(new Blob([readFileSync(CABA_REAL)]), 'caba'));
    expect(cubreLaProvincia(await real.getHeader())).toBe(false);
  });
});

describe('combinarArchivos', () => {
  it('lo que está guardado sale del celular, sin abrir el servidor', async () => {
    const { combinado, abrir } = armar();
    expect(marcaDe(await combinado.getZxy(1, 0, 0))).toBe(1);
    expect(abrir).not.toHaveBeenCalled();
  });

  it('lo que no está guardado se pide al servidor, que se abre una sola vez', async () => {
    const { combinado, abrir } = armar();
    expect(marcaDe(await combinado.getZxy(12, 1, 1))).toBe(2);
    expect(marcaDe(await combinado.getZxy(12, 1, 2))).toBe(2);
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('sin red no sale a la red: ese mosaico queda vacío', async () => {
    const { combinado, abrir } = armar({ red: false });
    expect(await combinado.getZxy(12, 1, 1)).toBeUndefined();
    expect(abrir).not.toHaveBeenCalled();
  });

  it('si el servidor falla, queda vacío y la vez siguiente se vuelve a abrir (la librería recuerda los pedidos fallidos)', async () => {
    let veces = 0;
    const { combinado, abrir } = armar({
      servidor: async () => {
        if (++veces === 1) throw new TypeError('Failed to fetch');
        return mosaico(2);
      },
    });
    expect(await combinado.getZxy(12, 1, 1)).toBeUndefined();
    expect(marcaDe(await combinado.getZxy(12, 1, 1))).toBe(2);
    expect(abrir).toHaveBeenCalledTimes(2);
  });

  it('un pedido que el mapa canceló no se confunde con un fallo del servidor', async () => {
    const corte = new AbortController();
    const { combinado } = armar({
      servidor: async () => {
        corte.abort();
        throw new DOMException('cancelado', 'AbortError');
      },
    });
    await expect(combinado.getZxy(12, 1, 1, corte.signal)).rejects.toThrow('cancelado');
  });

  it('con el protocolo del mapa: declara el recuadro de la provincia y entrega los mosaicos del archivo real de CABA', async () => {
    const local = new PMTiles(new BlobSource(new Blob([readFileSync(CABA_REAL)]), 'guardado'));
    const combinado = combinarArchivos(local, () => local, 'combinado', () => false);
    const protocolo = new Protocol();
    protocolo.add(combinado as PMTiles);
    const pedir = (url: string, type?: 'json') => protocolo.tilev4({ url, type } as never, new AbortController());

    const info = (await pedir('pmtiles://combinado', 'json')) as { data: { bounds: number[]; maxzoom: number } };
    expect(info.data.bounds).toEqual([PROVINCIA.oeste, PROVINCIA.sur, PROVINCIA.este, PROVINCIA.norte]);
    expect(info.data.maxzoom).toBe(15);

    const n = 2 ** 12;
    const x = Math.floor(((-58.435 + 180) / 360) * n);
    const y = Math.floor(((1 - Math.asinh(Math.tan((-34.615 * Math.PI) / 180)) / Math.PI) / 2) * n);
    const centro = (await pedir(`pmtiles://combinado/12/${x}/${y}`)) as { data: Uint8Array };
    expect(centro.data.byteLength).toBeGreaterThan(1000);
    const lejos = (await pedir(`pmtiles://combinado/12/0/0`)) as { data: Uint8Array };
    expect(lejos.data.byteLength).toBe(0);
  });
});

describe('la app y el generador usan las mismas medidas', () => {
  it('el recuadro de la provincia y el zoom de la base son los de `npm run mapa:provincia`', async () => {
    const generador = await import(/* @vite-ignore */ new URL('../../../../scripts/mapa/provincia-lib.mjs', import.meta.url).href);
    expect(generador.PROVINCIA).toEqual(PROVINCIA);
    expect(generador.ZOOM_BASE).toBe(ZOOM_BASE_DEL_PAQUETE);
  });
});
