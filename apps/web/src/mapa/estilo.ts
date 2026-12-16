import { layers, namedFlavor } from '@protomaps/basemaps';
import type { StyleSpecification } from 'maplibre-gl';
import { ATRIBUCION, ZOOM_BASE_DEL_PAQUETE } from './config';

export type TemaMapa = 'light' | 'dark';

/** El tema del mapa sigue al de la app (`data-theme` en <html>). */
export function temaDelDocumento(raiz: Pick<HTMLElement, 'dataset'> = document.documentElement): TemaMapa {
  return raiz.dataset.theme === 'dark' ? 'dark' : 'light';
}

/**
 * Estilo del mapa: las capas de Protomaps (calles, manzanas, parques, agua y nombres, en castellano). Las tipografías y los
 * íconos salen de `/mapa/…`, de esta misma app: nada se le pide a un tercero, porque sin señal no habría a quién pedírselo.
 *
 * Con `urlDetalle` va en doble capa (HU-20 RF-08), para el paquete sin señal: ese archivo tiene la provincia entera solo hasta
 * el zoom 10, así que la base se estira desde ahí y el detalle se dibuja encima donde lo haya. Con una sola fuente, fuera de
 * CABA, el conurbano y La Plata el mapa quedaba gris al acercarse.
 *
 * @param origen      la dirección de la app (`https://…`); MapLibre pide las tipografías y los íconos con URL absoluta.
 * @param urlFuente   lo que va después de `pmtiles://`: la clave de una fuente registrada, o la URL del archivo en el servidor.
 * @param urlDetalle  de dónde salen los mosaicos del zoom 11 en adelante, si no es de la misma capa.
 */
export function estiloMapa(tema: TemaMapa, origen: string, urlFuente: string, urlDetalle?: string): StyleSpecification {
  const colores = namedFlavor(tema);
  const estilo: StyleSpecification = {
    version: 8,
    glyphs: `${origen}/mapa/fuentes/{fontstack}/{range}.pbf`,
    sprite: `${origen}/mapa/sprites/${tema}`,
    sources: {
      protomaps: { type: 'vector', url: `pmtiles://${urlFuente}`, attribution: ATRIBUCION },
    },
    layers: layers('protomaps', colores, { lang: 'es' }),
  };
  if (!urlDetalle) return estilo;

  const desde = ZOOM_BASE_DEL_PAQUETE + 1;
  estilo.sources.protomaps = { type: 'vector', url: `pmtiles://${urlFuente}`, attribution: ATRIBUCION, maxzoom: ZOOM_BASE_DEL_PAQUETE };
  estilo.sources.detalle = { type: 'vector', url: `pmtiles://${urlDetalle}`, attribution: ATRIBUCION, minzoom: desde };
  // El fondo no se repite: taparía la base donde no hay detalle.
  const encima = layers('detalle', colores, { lang: 'es' })
    .filter((capa) => capa.type !== 'background' && (capa.maxzoom === undefined || capa.maxzoom > desde))
    .map((capa) => ({ ...capa, id: `detalle-${capa.id}`, minzoom: Math.max(capa.minzoom ?? 0, desde) }));
  estilo.layers = [...estilo.layers, ...encima];
  return estilo;
}
