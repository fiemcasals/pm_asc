import type { PMTiles } from 'pmtiles';
import { PROVINCIA } from './config';

/** Lo que el protocolo `pmtiles://` le pide a un archivo. */
export type Archivo = Pick<PMTiles, 'getHeader' | 'getZxy' | 'source'>;

interface Recuadro {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

/** ¿El archivo guardado es de toda la provincia? El que se bajaba antes llega solo hasta el borde de CABA. */
export function cubreLaProvincia(h: Recuadro): boolean {
  const margen = 0.01;
  return (
    h.minLon <= PROVINCIA.oeste + margen &&
    h.minLat <= PROVINCIA.sur + margen &&
    h.maxLon >= PROVINCIA.este - margen &&
    h.maxLat >= PROVINCIA.norte - margen
  );
}

/**
 * Primero lo guardado en el celular; lo que no está ahí se pide al servidor (HU-20 RF-08). Así, con conexión se ven las calles de toda la
 * provincia sin gastar datos en lo que ya se bajó, y sin conexión, o con una señal que no llega, se dibuja igual lo guardado.
 */
export function combinarArchivos(
  guardado: Archivo,
  abrirServidor: () => Archivo,
  clave: string,
  hayRed: () => boolean = () => navigator.onLine,
): Archivo {
  let servidor: Archivo | null = null;
  return {
    source: { getKey: () => clave, getBytes: (...args) => guardado.source.getBytes(...args) },
    async getHeader() {
      const h = await guardado.getHeader();
      // Al mapa se le declara el recuadro de la provincia: con el del archivo de antes (solo CABA) no pediría nada fuera de él.
      return { ...h, minLon: PROVINCIA.oeste, minLat: PROVINCIA.sur, maxLon: PROVINCIA.este, maxLat: PROVINCIA.norte };
    },
    async getZxy(z, x, y, signal) {
      const local = await guardado.getZxy(z, x, y, signal);
      if (local || !hayRed()) return local;
      try {
        servidor ??= abrirServidor();
        return await servidor.getZxy(z, x, y, signal);
      } catch (e) {
        if (signal?.aborted) throw e;
        servidor = null; // la librería recuerda el pedido que falló: la próxima vez se abre de nuevo
        return undefined;
      }
    },
  };
}
