import { obtenerFallasCriticasDefinidas } from '../checklist/checklist.config';
import { abrirCanalConSesion } from './canalSesion';

export type FallaCritica = 'CABLES_DESGASTADOS' | 'LIMITADOR_ANULADO' | (string & {});

export interface EventoFallaCritica {
  tipo: 'falla-critica';
  informeId: string;
  maquinaId: string;
  codigoAGC: string;
  nombreMaquina: string;
  direccion: string;
  consorcio: string;
  eca: string;
  inspector: string;
  fallas: FallaCritica[];
  registradoEn: string;
  enlaceInforme: string;
  /** El Firmante asignado al edificio (HU-06 RF-04). */
  firmanteUsername?: string;
  /** Quién abrió la alerta primero; null/ausente mientras nadie la abrió. */
  abiertaPor?: string | null;
  abiertaEn?: string | null;
  /** Viene en la lista si quien la pide ya apretó «Entendido» (HU-20 RF-07). */
  entendida?: boolean;
}

export interface EventoSolucionFalla {
  tipo: 'falla-solucionada';
  informeId: string;
}

export interface EventoAperturaFalla {
  tipo: 'falla-abierta';
  informeId: string;
  abiertaPor: string;
  abiertaEn: string;
}

/** Las fallas críticas de un evento agrupadas por zona, con su nombre legible, en el orden de las zonas del checklist. */
export interface GrupoFallasPorZona {
  zona: string;
  fallas: { codigo: string; nombre: string }[];
}

export const URL_EVENTOS_FALLAS = '/api/fallas-criticas/eventos';

const ETIQUETAS_CHECKLIST: Record<string, string> = Object.fromEntries(
  obtenerFallasCriticasDefinidas().map((f) => [
    f.codigoFallaCritica,
    `${f.itemEtiqueta}: ${f.opcionEtiqueta}`,
  ]),
);

export const ETIQUETA_FALLA: Record<string, string> = {
  ...ETIQUETAS_CHECKLIST,
  CABLES_DESGASTADOS: 'Cables de tracción desgastados',
  LIMITADOR_ANULADO: 'Limitador de velocidad anulado',
};

const FALLAS_VALIDAS = new Set<string>(Object.keys(ETIQUETA_FALLA));
const CAMPOS_TEXTO = [
  'informeId',
  'maquinaId',
  'codigoAGC',
  'nombreMaquina',
  'direccion',
  'consorcio',
  'eca',
  'inspector',
  'registradoEn',
  'enlaceInforme',
] as const;

/**
 * Interpreta el `data` de un evento SSE. Devuelve null si no es un evento de falla crítica bien
 * formado: el panel no muestra una alerta a medias. El enlace tiene que ser una ruta local de la
 * API, así nunca se abre un destino que no sea el informe.
 */
export function parsearEventoFalla(raw: string): EventoFallaCritica | null {
  let datos: unknown;
  try {
    datos = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof datos !== 'object' || datos === null) return null;
  const d = datos as Record<string, unknown>;
  if (d.tipo !== 'falla-critica') return null;
  if (!CAMPOS_TEXTO.every((c) => typeof d[c] === 'string')) return null;
  if (!Array.isArray(d.fallas) || d.fallas.length === 0) return null;
  if (!d.fallas.every((f) => typeof f === 'string' && FALLAS_VALIDAS.has(f))) return null;
  if (!(d.enlaceInforme as string).startsWith('/api/fallas-criticas/informes/')) return null;
  return d as unknown as EventoFallaCritica;
}

/** Lo mínimo de EventSource que usa el panel, para poder probarlo sin navegador. */
export interface FuenteEventos {
  addEventListener(tipo: string, fn: (e: { data: string }) => void): void;
  close(): void;
}

/**
 * Se suscribe al canal de fallas críticas, que pide sesión (HU-06 RF-07): se lee con `abrirCanalConSesion` (no con EventSource, que no
 * puede mandar la sesión), que lo reabre solo si se corta o si el servidor lo cierra. `onReconexion` avisa que el canal volvió después
 * de un corte: lo que pasó mientras tanto no llegó por acá y conviene volver a pedir la lista.
 * Devuelve la función para cerrar la suscripción.
 */
export function suscribirFallasCriticas(
  onEvento: (e: EventoFallaCritica) => void,
  crearFuente: (url: string) => FuenteEventos = (url) => abrirCanalConSesion(url),
  onApertura?: (e: EventoAperturaFalla) => void,
  onReconexion?: () => void,
  onSolucion?: (e: EventoSolucionFalla) => void,
): () => void {
  const fuente = crearFuente(URL_EVENTOS_FALLAS);
  if (onReconexion) fuente.addEventListener('reconexion', () => onReconexion());
  fuente.addEventListener('falla-critica', (msg) => {
    const evento = parsearEventoFalla(msg.data);
    if (evento) onEvento(evento);
  });
  if (onApertura) {
    fuente.addEventListener('falla-abierta', (msg) => {
      const apertura = parsearEventoApertura(msg.data);
      if (apertura) onApertura(apertura);
    });
  }
  if (onSolucion) {
    fuente.addEventListener('falla-solucionada', (msg) => {
      const solucion = parsearEventoSolucion(msg.data);
      if (solucion) onSolucion(solucion);
    });
  }
  return () => fuente.close();
}

/**
 * Aviso sonoro: tres pitidos de dos tonos generados con Web Audio (no hace falta ningún archivo
 * de audio). Devuelve false si el navegador no tiene Web Audio. Los navegadores sólo dejan sonar
 * audio en una página con la que el usuario ya interactuó; entrar a la pestaña Secretaría cuenta.
 */
export function reproducirAvisoSonoro(
  crearContexto: () => AudioContext | null = () =>
    typeof AudioContext === 'undefined' ? null : new AudioContext(),
): boolean {
  const ctx = crearContexto();
  if (!ctx) return false;
  void ctx.resume?.();
  const inicio = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    for (const [j, frecuencia] of [880, 660].entries()) {
      const t = inicio + i * 0.6 + j * 0.2;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = frecuencia;
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }
  setTimeout(() => void ctx.close?.(), 2500);
  return true;
}

const ZONA_Y_ORDEN = new Map(
  obtenerFallasCriticasDefinidas().map((f, orden) => [f.codigoFallaCritica, { zona: f.solapaNombre, orden }]),
);

/**
 * Agrupa las fallas críticas de un evento por zona de la máquina (Sala de Máquinas, Cabina, Accesos, Caja, Fosa), cada una con su
 * nombre legible. Las zonas y las fallas salen en el orden del checklist. Los códigos que no están en la lista del cliente (los dos
 * históricos siguen estándolo) se agrupan aparte, en "Otras", para no ocultar nada.
 */
export function agruparFallasPorZona(fallas: readonly string[]): GrupoFallasPorZona[] {
  const grupos = new Map<string, { codigo: string; nombre: string; orden: number }[]>();
  for (const codigo of new Set(fallas)) {
    const zona = ZONA_Y_ORDEN.get(codigo);
    const nombre = ETIQUETA_FALLA[codigo] ?? codigo;
    const clave = zona?.zona ?? 'Otras';
    grupos.set(clave, [...(grupos.get(clave) ?? []), { codigo, nombre, orden: zona?.orden ?? Number.MAX_SAFE_INTEGER }]);
  }
  return [...grupos.entries()]
    .map(([zona, lista]) => ({ zona, orden: Math.min(...lista.map((f) => f.orden)), fallas: lista.sort((a, b) => a.orden - b.orden) }))
    .sort((a, b) => a.orden - b.orden)
    .map(({ zona, fallas: lista }) => ({ zona, fallas: lista.map(({ codigo, nombre }) => ({ codigo, nombre })) }));
}

/** Interpreta el `data` de un aviso de apertura. Devuelve null si no está bien formado. */
export function parsearEventoApertura(raw: string): EventoAperturaFalla | null {
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    if (d.tipo !== 'falla-abierta') return null;
    if (typeof d.informeId !== 'string' || typeof d.abiertaPor !== 'string' || typeof d.abiertaEn !== 'string') return null;
    return d as unknown as EventoAperturaFalla;
  } catch {
    return null;
  }
}

/** Interpreta el `data` de un aviso de falla solucionada. Devuelve null si no está bien formado. */
export function parsearEventoSolucion(raw: string): EventoSolucionFalla | null {
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    if (d.tipo !== 'falla-solucionada' || typeof d.informeId !== 'string') return null;
    return d as unknown as EventoSolucionFalla;
  } catch {
    return null;
  }
}

/** Cada cuánto se repite la alarma mientras haya una alerta sin abrir (HU-06 RF-04). */
export const REPETICION_ALARMA_MS = 6000;

/**
 * La alarma de la Secretaría suena mientras haya una alerta que nadie abrió: ni en esta pantalla ni en otra (`abiertaPor` del servidor).
 * En cuanto un usuario la abre, deja de sonar.
 */
export function debeSonarAlarma(pendientes: readonly EventoFallaCritica[], abiertasAhora: ReadonlySet<string>): boolean {
  return pendientes.some((e) => !e.abiertaPor && !abiertasAhora.has(e.informeId));
}

/**
 * Junta la lista que devuelve la API con las alertas que el panel ya tiene: las que ya están se actualizan (si alguien la abrió mientras
 * el canal estaba cortado, la alarma tiene que dejar de sonar) y las que faltan se agregan, salvo las `descartadas` (las que ya se
 * solucionaron). Si no cambia nada devuelve la misma lista (para no volver a dibujar). `agregadas` cuenta las alertas nuevas.
 */
export function fusionarPendientes(
  actuales: readonly EventoFallaCritica[],
  recibidas: readonly EventoFallaCritica[],
  descartadas: ReadonlySet<string>,
): { pendientes: readonly EventoFallaCritica[]; agregadas: number } {
  const recibidaPor = new Map(recibidas.map((e) => [e.informeId, e]));
  const actualizadas = actuales.map((e) => {
    const nueva = recibidaPor.get(e.informeId);
    return nueva && nueva.abiertaPor !== e.abiertaPor ? { ...e, abiertaPor: nueva.abiertaPor, abiertaEn: nueva.abiertaEn } : e;
  });
  const ids = new Set(actuales.map((e) => e.informeId));
  const nuevas = recibidas.filter((e) => !descartadas.has(e.informeId) && !ids.has(e.informeId));
  const cambio = nuevas.length > 0 || actualizadas.some((e, i) => e !== actuales[i]);
  return { pendientes: cambio ? [...actualizadas, ...nuevas] : actuales, agregadas: nuevas.length };
}

/**
 * Al volver a pedir la lista, saca las alertas que ya no vienen (se solucionaron mientras el canal estaba cortado). Sólo entre las que
 * ya estaban cuando se hizo el pedido: una que haya llegado por el canal mientras tanto se conserva.
 */
export function quitarSolucionadas(
  actuales: readonly EventoFallaCritica[],
  estabanAlPedir: ReadonlySet<string>,
  recibidas: readonly EventoFallaCritica[],
): readonly EventoFallaCritica[] {
  const vigentes = new Set(recibidas.map((e) => e.informeId));
  const quedan = actuales.filter((e) => vigentes.has(e.informeId) || !estabanAlPedir.has(e.informeId));
  return quedan.length === actuales.length ? actuales : quedan;
}

/**
 * Las alertas que van en la tarjeta (HU-20 RF-07): las que este usuario todavía no dio por entendidas, más las que volvió a abrir tocando
 * el círculo. Si no queda ninguna pero sigue habiendo fallas sin solucionar, el aviso se muestra como círculo.
 */
export function tarjetasPorMostrar(
  pendientes: readonly EventoFallaCritica[],
  entendidas: ReadonlySet<string>,
  reabiertas: ReadonlySet<string>,
): EventoFallaCritica[] {
  return pendientes.filter((e) => reabiertas.has(e.informeId) || !(e.entendida || entendidas.has(e.informeId)));
}

/** Un Firmante ve sólo las alertas de los edificios que tiene asignados; sin dato de asignación no se muestra ninguna. */
export function alertasDelFirmante(eventos: readonly EventoFallaCritica[], usuario: string | undefined): EventoFallaCritica[] {
  if (!usuario) return [...eventos];
  return eventos.filter((e) => e.firmanteUsername?.toLowerCase() === usuario.toLowerCase());
}

type Enviar = (url: string, init: RequestInit) => Promise<Response>;

async function accionSobreAlerta(informeId: string, accion: 'abrir' | 'entendido' | 'solucionar', enviar: Enviar): Promise<boolean> {
  try {
    const res = await enviar(`/api/fallas-criticas/informes/${encodeURIComponent(informeId)}/${accion}`, { method: 'POST' });
    return res.ok;
  } catch {
    return false;
  }
}

/** Le avisa a la API que el usuario abrió la alerta. */
export const abrirAlerta = (informeId: string, enviar: Enviar): Promise<boolean> => accionSobreAlerta(informeId, 'abrir', enviar);

/** Le avisa a la API que el usuario apretó «Entendido», para que la próxima vez la vea minimizada (HU-20 RF-07). */
export const entenderAlerta = (informeId: string, enviar: Enviar): Promise<boolean> => accionSobreAlerta(informeId, 'entendido', enviar);

/** Marca la falla como solucionada (HU-20 RF-07). Sólo la Secretaría y el Administrador. */
export const solucionarAlerta = (informeId: string, enviar: Enviar): Promise<boolean> => accionSobreAlerta(informeId, 'solucionar', enviar);
