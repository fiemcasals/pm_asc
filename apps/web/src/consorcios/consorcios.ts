import { fetchConSesion } from '../auth/sesion';
export const TIPOS_MAQUINA = ['traccion', 'hidraulico', 'montavehiculos'] as const;

export type TipoMaquina = (typeof TIPOS_MAQUINA)[number];

export const ETIQUETAS_TIPO_MAQUINA: Record<TipoMaquina, string> = {
  traccion: 'Tracción',
  hidraulico: 'Hidráulico',
  montavehiculos: 'Montavehículos',
};

export interface PuntoGeografico {
  latitud: number;
  longitud: number;
}

export interface Encargado {
  nombre: string | null;
  telefono: string | null;
}

export interface Administracion {
  nombre: string | null;
  telefono: string | null;
  email: string | null;
}

export interface MaquinaInput {
  referenciaAgc: string;
  descripcion: string | null;
  tipo?: TipoMaquina;
  salaCompartidaId?: string | null;
}

export interface ConsorcioInput {
  nombre: string;
  direccion: string;
  administracion: Administracion;
  encargado?: Encargado;
  pisos?: string[];
  ubicacion?: PuntoGeografico | null;
  maquinas: MaquinaInput[];
}

export interface Maquina extends MaquinaInput {
  id: string;
  tipo?: TipoMaquina;
  salaCompartidaId?: string | null;
  estadoAgc?: string | null;
}

export const MAX_BYTES_EXCEL_AGC = 5 * 1024 * 1024;

export interface ErrorFilaAgc {
  fila: number;
  matriculaAgc: string | null;
  motivo: string;
}

export interface DetalleImportacionAgc {
  fila: number;
  accion: 'creada' | 'actualizada';
  matriculaAgc: string;
  consorcioId: string;
  direccion: string;
  tipo: TipoMaquina;
  estadoAgc: string;
}

export interface ResultadoImportacionAgc {
  resumen: {
    totalFilas: number;
    creadas: number;
    actualizadas: number;
    rechazadas: number;
    consorciosCreados: number;
    ubicacionesGeocodificadas?: number;
  };
  creadas: number;
  actualizadas: number;
  rechazadas: number;
  consorciosCreados: number;
  ubicacionesGeocodificadas?: number;
  errores: ErrorFilaAgc[];
  detalle: DetalleImportacionAgc[];
}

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

/** Devuelve true cuando el texto parece tener calle y altura suficiente para consultar USIG sin disparar pedidos inútiles. */
export function esDireccionGeocodificable(direccion: string): boolean {
  const limpia = direccion.trim();
  return limpia.length >= 5 && /[a-záéíóúñ]/i.test(limpia) && /\d/.test(limpia);
}

export function validarArchivoExcelAgc(archivo: { name: string; size: number } | null): string | null {
  if (!archivo) return 'Seleccioná un archivo .xlsx para importar.';
  if (!archivo.name.toLowerCase().endsWith('.xlsx')) {
    return 'Formato de archivo inválido: solo se admiten archivos .xlsx.';
  }
  if (archivo.size === 0) {
    return 'El archivo .xlsx está vacío.';
  }
  if (archivo.size > MAX_BYTES_EXCEL_AGC) {
    return 'El archivo supera el tamaño máximo permitido de 5 MB.';
  }
  return null;
}

export interface Consorcio {
  id: string;
  nombre: string;
  direccion: string;
  administracion: Administracion;
  encargado?: Encargado;
  pisos?: string[];
  ubicacion?: PuntoGeografico | null;
  maquinas: Maquina[];
  createdAt: string;
  updatedAt: string;
}

export interface ConsorcioResumen {
  id: string;
  nombre: string;
  direccion: string;
  cantidadMaquinas: number;
}

export interface ConsorcioMapaItem extends ConsorcioResumen {
  ubicacion: PuntoGeografico;
}

export interface SalaCompartidaGrupo {
  salaId: string;
  maquinas: Maquina[];
}

/** Agrupa las máquinas que comparten sala dentro del mismo edificio (2 o más equipos). */
export function agruparSalasCompartidas(maquinas: Maquina[]): SalaCompartidaGrupo[] {
  const porSala = new Map<string, Maquina[]>();
  for (const m of maquinas) {
    const sala = m.salaCompartidaId?.trim();
    if (!sala) continue;
    const lista = porSala.get(sala) ?? [];
    lista.push(m);
    porSala.set(sala, lista);
  }
  return [...porSala.entries()]
    .filter(([, grupo]) => grupo.length >= 2)
    .map(([salaId, grupo]) => ({ salaId, maquinas: grupo }));
}

/** Convierte texto separado por comas (ej. "SS, PB, 1, 2") en lista única preservando orden. */
export function parsearListaPisos(texto: string): string[] {
  const resultado: string[] = [];
  const vistos = new Set<string>();
  for (const parte of texto.split(',')) {
    const limpio = parte.trim();
    if (!limpio) continue;
    const clave = limpio.toUpperCase();
    if (!vistos.has(clave)) {
      vistos.add(clave);
      resultado.push(limpio);
    }
  }
  return resultado;
}

export interface FetchResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  errores?: string[];
}

export async function fetchConsorcios(): Promise<FetchResult<ConsorcioResumen[]>> {
  try {
    const res = await fetchConSesion('/api/consorcios');
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudo listar consorcios` };
    }
    const data = (await res.json()) as ConsorcioResumen[];
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function fetchConsorcioById(id: string): Promise<FetchResult<Consorcio>> {
  try {
    const res = await fetchConSesion(`/api/consorcios/${id}`);
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: consorcio no encontrado` };
    }
    const data = (await res.json()) as Consorcio;
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function crearConsorcio(input: ConsorcioInput): Promise<FetchResult<Consorcio>> {
  try {
    const res = await fetchConSesion('/api/consorcios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        error: json.message || 'Error al registrar consorcio',
        errores: Array.isArray(json.errores) ? json.errores : undefined,
      };
    }

    return { ok: true, data: json as Consorcio };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function actualizarConsorcio(id: string, input: ConsorcioInput): Promise<FetchResult<Consorcio>> {
  try {
    const res = await fetchConSesion(`/api/consorcios/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        error: json.message || 'Error al actualizar consorcio',
        errores: Array.isArray(json.errores) ? json.errores : undefined,
      };
    }

    return { ok: true, data: json as Consorcio };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function fetchConsorciosMapa(): Promise<FetchResult<ConsorcioMapaItem[]>> {
  try {
    const res = await fetchConSesion('/api/consorcios/mapa');
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudo cargar el mapa de consorcios` };
    }
    const data = (await res.json()) as ConsorcioMapaItem[];
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function importarExcelAgc(archivo: File): Promise<FetchResult<ResultadoImportacionAgc>> {
  try {
    const formData = new FormData();
    formData.append('archivo', archivo);
    const res = await fetchConSesion('/api/consorcios/importar-agc', {
      method: 'POST',
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        error: json.message || `Error ${res.status}: no se pudo importar el archivo`,
      };
    }
    return { ok: true, data: json as ResultadoImportacionAgc };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function descargarPlantillaExcelAgc(): Promise<FetchResult<Blob>> {
  try {
    const res = await fetchConSesion('/api/consorcios/importar-agc/plantilla');
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudo descargar la plantilla` };
    }
    const blob = await res.blob();
    return { ok: true, data: blob };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export interface CoordenadasGPS {
  latitud: number;
  longitud: number;
  precision?: number;
  timestamp?: string;
}

export interface ReporteVisitaFallidaInput {
  consorcioId: string;
  motivo?: string;
  fotoFrenteUrl: string;
  gps: CoordenadasGPS;
  inspector?: string;
  emailAdministracion?: string;
}

export interface EmailNotificacionConsorcio {
  id: string;
  destinatario: string;
  remitente: string;
  asunto: string;
  cuerpo: string;
  fechaEnvio: string;
  estado: 'enviado';
}

export interface VisitaFallidaRegistro {
  id: string;
  consorcioId: string;
  consorcioNombre: string;
  direccion: string;
  numeroAdvertencia: 1 | 2 | 3;
  motivo: string;
  fotoFrenteUrl: string;
  gps: CoordenadasGPS;
  inspector: string;
  fechaHora: string;
  emailNotificacion?: EmailNotificacionConsorcio | null;
}

export interface ResumenAdvertenciasConsorcio {
  consorcioId: string;
  consorcioNombre?: string;
  totalAdvertencias: number;
  ultimaAdvertencia: 1 | 2 | 3 | null;
  bloqueadoPorTerceraVisita: boolean;
  recargoAplicable: boolean;
  avisoCobro?: string | null;
  historial: VisitaFallidaRegistro[];
}

export interface BloqueoConsorcioInfo {
  consorcioId: string;
  consorcioNombre: string;
  bloqueado: boolean;
  avisoCobro: string | null;
  totalAdvertencias: number;
  recargoAplicable: boolean;
  porcentajeRecargo: number;
  motivoBloqueo: string | null;
}

export interface LiquidacionMaquinaInput {
  consorcioId: string;
  maquinaId?: string;
  referenciaAgc?: string;
  periodo?: string;
  montoBase?: number;
}

export interface DetalleConceptoLiquidacion {
  concepto: string;
  monto: number;
}

export interface LiquidacionMaquinaResultado {
  id: string;
  consorcioId: string;
  consorcioNombre: string;
  maquinaId: string;
  referenciaAgc: string;
  periodo: string;
  montoBase: number;
  totalAdvertencias: number;
  bloqueadoPorTerceraVisita: boolean;
  recargoAplicado: boolean;
  porcentajeRecargo: number;
  montoRecargo: number;
  montoTotal: number;
  avisoCobro: string | null;
  detalleConceptos: DetalleConceptoLiquidacion[];
  fechaLiquidacion: string;
}

export interface LiquidacionConsorcioResultado {
  consorcioId: string;
  consorcioNombre: string;
  periodo: string;
  totalMaquinas: number;
  totalAdvertencias: number;
  bloqueadoPorTerceraVisita: boolean;
  avisoCobro: string | null;
  subtotalBase: number;
  totalRecargos: number;
  totalGeneral: number;
  liquidacionesMaquinas: LiquidacionMaquinaResultado[];
  fechaLiquidacion: string;
}

export async function registrarVisitaFallida(
  input: ReporteVisitaFallidaInput,
): Promise<FetchResult<VisitaFallidaRegistro>> {
  try {
    const res = await fetchConSesion('/api/visitas-fallidas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        error: json.message || 'Error al registrar visita fallida',
      };
    }

    return { ok: true, data: json as VisitaFallidaRegistro };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function fetchAdvertenciasConsorcio(
  consorcioId: string,
): Promise<FetchResult<ResumenAdvertenciasConsorcio>> {
  try {
    const res = await fetchConSesion(`/api/visitas-fallidas/consorcio/${encodeURIComponent(consorcioId)}`);
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudo obtener advertencias` };
    }
    const data = (await res.json()) as ResumenAdvertenciasConsorcio;
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function fetchBloqueoConsorcio(
  consorcioId: string,
): Promise<FetchResult<BloqueoConsorcioInfo>> {
  try {
    const res = await fetchConSesion(`/api/visitas-fallidas/consorcio/${encodeURIComponent(consorcioId)}/bloqueo`);
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudo consultar bloqueo` };
    }
    const data = (await res.json()) as BloqueoConsorcioInfo;
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function liquidarMaquina(
  input: LiquidacionMaquinaInput,
): Promise<FetchResult<LiquidacionMaquinaResultado>> {
  try {
    const res = await fetchConSesion('/api/visitas-fallidas/liquidar-maquina', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok) {
      return { ok: false, error: json.message || 'Error al liquidar máquina' };
    }
    return { ok: true, data: json as LiquidacionMaquinaResultado };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

export async function fetchLiquidacionConsorcio(
  consorcioId: string,
  periodo?: string,
  montoBase?: number,
): Promise<FetchResult<LiquidacionConsorcioResultado>> {
  try {
    const params = new URLSearchParams();
    if (periodo) params.set('periodo', periodo);
    if (montoBase) params.set('montoBase', montoBase.toString());
    const qs = params.toString() ? `?${params.toString()}` : '';

    const res = await fetchConSesion(`/api/visitas-fallidas/consorcio/${encodeURIComponent(consorcioId)}/liquidacion${qs}`);
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudo obtener liquidación` };
    }
    const data = (await res.json()) as LiquidacionConsorcioResultado;
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

/** Consulta la API para ubicar una dirección de CABA vía USIG (HU-01 RF-07). Nunca lanza excepciones. */
export async function geocodificarDireccion(direccion: string): Promise<ResultadoGeocodificacion> {
  try {
    const qs = new URLSearchParams({ direccion: direccion.trim() }).toString();
    const res = await fetchConSesion(`/api/consorcios/geocodificar?${qs}`);
    if (!res.ok) {
      return {
        estado: 'no_disponible',
        resultados: [],
        mensaje: 'No se pudo consultar la ubicación automática. Podés marcar el pin manualmente en el mapa.',
      };
    }
    return (await res.json()) as ResultadoGeocodificacion;
  } catch {
    return {
      estado: 'no_disponible',
      resultados: [],
      mensaje: 'Sin conexión para ubicar la dirección automáticamente. Podés marcar el pin manualmente en el mapa.',
    };
  }
}

