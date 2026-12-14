import { Injectable, Optional } from '@nestjs/common';
import { PuntoGeografico } from './consorcio.types';

export interface CoincidenciaGeocodificacion {
  direccionNormalizada: string;
  calle: string;
  altura: number | null;
  ubicacion: PuntoGeografico;
}

export interface ResultadoGeocodificacion {
  estado: 'ok' | 'sin_resultados' | 'no_disponible';
  resultados: CoincidenciaGeocodificacion[];
  mensaje?: string;
}

export type FetchGeocodificador = (url: string, init?: { signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

interface UsigItemRaw {
  direccion?: unknown;
  nombre_calle?: unknown;
  altura?: unknown;
  cod_partido?: unknown;
  nombre_partido?: unknown;
  nombre_localidad?: unknown;
  coordenadas?: {
    x?: unknown;
    y?: unknown;
  } | null;
}

const USIG_BASE_URL = 'https://servicios.usig.buenosaires.gob.ar/normalizar/';
const TIMEOUT_MS = 5000;
const MAX_OPCIONES = 5;

/** Límites geográficos generosos de CABA para descartar coordenadas corruptas o fuera de jurisdicción. */
const CABA_LAT_MIN = -34.72;
const CABA_LAT_MAX = -34.52;
const CABA_LON_MIN = -58.55;
const CABA_LON_MAX = -58.32;

function esDeCaba(item: UsigItemRaw): boolean {
  const partido = typeof item.cod_partido === 'string' ? item.cod_partido.trim().toLowerCase() : '';
  const nombrePartido = typeof item.nombre_partido === 'string' ? item.nombre_partido.trim().toLowerCase() : '';
  const localidad = typeof item.nombre_localidad === 'string' ? item.nombre_localidad.trim().toLowerCase() : '';
  return partido === 'caba' || nombrePartido === 'caba' || localidad === 'caba';
}

function parsearCoordenadasCaba(coords: UsigItemRaw['coordenadas']): PuntoGeografico | null {
  if (!coords || typeof coords !== 'object') return null;
  const lat = Number(coords.y);
  const lon = Number(coords.x);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < CABA_LAT_MIN || lat > CABA_LAT_MAX || lon < CABA_LON_MIN || lon > CABA_LON_MAX) return null;
  return {
    latitud: Number(lat.toFixed(6)),
    longitud: Number(lon.toFixed(6)),
  };
}

/**
 * Asegura que las búsquedas sin jurisdicción explícita prioricen CABA en USIG
 * (evita ambigüedad con calles homónimas del conurbano bonaerense).
 */
export function prepararConsultaCaba(direccion: string): string {
  const limpia = direccion.trim().replace(/\s+/g, ' ');
  if (!limpia) return '';
  if (/\b(caba|ciudad\s+aut[oó]noma|capital\s+federal|buenos\s+aires)\b/i.test(limpia)) {
    return limpia;
  }
  return `${limpia}, CABA`;
}

/**
 * Servicio de geocodificación de direcciones de CABA usando el Normalizador oficial y gratuito de USIG (GCBA).
 * (HU-01 RF-07).
 *
 * - Nunca bloquea ni lanza 500 si USIG no responde o tarda demasiado (timeout 5 s): devuelve `no_disponible`
 *   para que la Secretaría pueda marcar el pin manualmente.
 * - En pruebas automatizadas (Jest), no hace llamadas de red reales salvo que la prueba inyecte un transporte con `setFetch`.
 */
@Injectable()
export class GeocodificadorUsigService {
  private fetchCustom: FetchGeocodificador | null = null;

  constructor(@Optional() fetchPersonalizado?: FetchGeocodificador) {
    if (typeof fetchPersonalizado === 'function') {
      this.fetchCustom = fetchPersonalizado;
    }
  }

  /** Permite inyectar un transporte en pruebas unitarias / e2e sin depender de Internet. */
  setFetch(fn: FetchGeocodificador | null): void {
    this.fetchCustom = fn;
  }

  async geocodificar(direccion: string): Promise<ResultadoGeocodificacion> {
    const consulta = prepararConsultaCaba(direccion);
    if (!consulta) {
      return {
        estado: 'sin_resultados',
        resultados: [],
        mensaje: 'Ingresá una dirección para ubicarla en el mapa.',
      };
    }

    // En Jest nunca salimos a Internet salvo que el test configure explícitamente un mock.
    if (!this.fetchCustom && process.env.JEST_WORKER_ID !== undefined) {
      return {
        estado: 'no_disponible',
        resultados: [],
        mensaje: 'Geocodificación externa desactivada en entorno de pruebas.',
      };
    }

    const fetchFn: FetchGeocodificador =
      this.fetchCustom ??
      ((url, init) =>
        globalThis.fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: init?.signal,
        }));

    const params = new URLSearchParams({
      direccion: consulta,
      geocodificar: 'true',
      maxOptions: String(MAX_OPCIONES),
    });
    const url = `${USIG_BASE_URL}?${params.toString()}`;

    try {
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
      const res = await fetchFn(url, { signal });
      if (!res.ok) {
        return {
          estado: 'no_disponible',
          resultados: [],
          mensaje: 'No se pudo consultar el servicio de direcciones de CABA (USIG). Podés marcar el pin a mano en el mapa.',
        };
      }

      const cuerpo = (await res.json()) as { direccionesNormalizadas?: unknown };
      const lista = Array.isArray(cuerpo?.direccionesNormalizadas) ? (cuerpo.direccionesNormalizadas as UsigItemRaw[]) : [];

      const vistos = new Set<string>();
      const resultados: CoincidenciaGeocodificacion[] = [];

      for (const item of lista) {
        if (!esDeCaba(item)) continue;
        const ubicacion = parsearCoordenadasCaba(item.coordenadas);
        if (!ubicacion) continue;

        const direccionNormalizada = typeof item.direccion === 'string' ? item.direccion.trim() : '';
        if (!direccionNormalizada) continue;

        const clave = direccionNormalizada.toLowerCase();
        if (vistos.has(clave)) continue;
        vistos.add(clave);

        const calle = typeof item.nombre_calle === 'string' ? item.nombre_calle.trim() : direccionNormalizada;
        const alturaNum = typeof item.altura === 'number' && Number.isFinite(item.altura) ? item.altura : null;

        resultados.push({
          direccionNormalizada,
          calle,
          altura: alturaNum,
          ubicacion,
        });

        if (resultados.length >= MAX_OPCIONES) break;
      }

      if (resultados.length === 0) {
        return {
          estado: 'sin_resultados',
          resultados: [],
          mensaje: 'No se encontró esa dirección en CABA. Revisá el nombre de la calle y altura, o marcá el pin manualmente en el mapa.',
        };
      }

      return { estado: 'ok', resultados };
    } catch {
      return {
        estado: 'no_disponible',
        resultados: [],
        mensaje: 'No se pudo conectar con USIG en este momento. Podés marcar el pin manualmente en el mapa.',
      };
    }
  }
}
