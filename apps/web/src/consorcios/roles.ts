import { fetchConSesion } from '../auth/sesion';
import type { FetchResult } from './consorcios';

export interface Responsable {
  nombre: string;
  telefono: string | null;
  email: string | null;
  porcentaje: number | null;
}

export interface RolesEdificio {
  consorcioId: string;
  rtCalle: Responsable | null;
  firmante: Responsable | null;
  eca: Responsable | null;
  actualizadoEn: string | null;
}

export type ClaveRol = 'rtCalle' | 'firmante' | 'eca';

/** Los textos de los selectores, en un solo lugar: los porcentajes son los que define la Tarea. */
export const ROLES_DE_TRABAJO: { clave: ClaveRol; etiqueta: string }[] = [
  { clave: 'rtCalle', etiqueta: 'RT Calle (60%)' },
  { clave: 'firmante', etiqueta: 'Firmante AGC (25%)' },
  { clave: 'eca', etiqueta: 'ECA Responsable' },
];

export interface DatosResponsable {
  nombre: string;
  telefono: string;
  email: string;
}

export interface ResponsableCatalogo {
  id: string;
  usuario: string;
  nombre: string;
  nombreMostrar: string;
  telefono: string | null;
  email: string | null;
}

export interface CatalogoResponsables {
  rtCalle: ResponsableCatalogo[];
  firmante: ResponsableCatalogo[];
  eca: ResponsableCatalogo[];
}

export interface OpcionResponsable extends DatosResponsable {
  /** Texto legible para mostrar en el desplegable (ej. "Roberto Pérez (rt.beto)"). */
  etiqueta: string;
  /** true cuando proviene de un usuario real activo en «Usuarios y permisos». */
  esUsuarioDelSistema: boolean;
}

export type FormularioRoles = Record<ClaveRol, DatosResponsable>;
export type DirectorioRoles = Record<ClaveRol, OpcionResponsable[]>;

export function formularioRolesVacio(): FormularioRoles {
  return {
    rtCalle: { nombre: '', telefono: '', email: '' },
    firmante: { nombre: '', telefono: '', email: '' },
    eca: { nombre: '', telefono: '', email: '' },
  };
}

function datosDe(responsable: Responsable | null): DatosResponsable {
  return {
    nombre: responsable?.nombre ?? '',
    telefono: responsable?.telefono ?? '',
    email: responsable?.email ?? '',
  };
}

export function formularioDesdeRoles(roles: RolesEdificio): FormularioRoles {
  return {
    rtCalle: datosDe(roles.rtCalle),
    firmante: datosDe(roles.firmante),
    eca: datosDe(roles.eca),
  };
}

export function ternaAsignada(roles: RolesEdificio | undefined): boolean {
  return Boolean(roles?.rtCalle && roles.firmante && roles.eca);
}

export function mismoNombre(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

// La navegación de Secretaría y la de App desmontan el formulario, así que comparten este aviso.
let hayCambiosSinGuardar = false;

export function marcarCambiosSinGuardar(valor: boolean): void {
  hayCambiosSinGuardar = valor;
}

/** Devuelve si se puede abandonar el formulario; si hay cambios, lo pregunta. */
export function puedeSalir(): boolean {
  if (!hayCambiosSinGuardar) return true;
  const confirmado = window.confirm('Hay cambios sin guardar. ¿Salir y descartarlos?');
  if (confirmado) hayCambiosSinGuardar = false;
  return confirmado;
}

/**
 * Las opciones de cada selector: quienes ya ocupan ese rol en algún edificio. Si un nombre se repite con contactos
 * distintos, gana la asignación más reciente.
 */
export function directorioPorRol(roles: RolesEdificio[]): Record<ClaveRol, DatosResponsable[]> {
  const recientes = [...roles].sort((a, b) =>
    (b.actualizadoEn ?? '').localeCompare(a.actualizadoEn ?? ''),
  );
  const opciones = (clave: ClaveRol): DatosResponsable[] => {
    const porNombre = new Map<string, DatosResponsable>();
    for (const edificio of recientes) {
      const responsable = edificio[clave];
      if (!responsable) continue;
      const id = responsable.nombre.trim().toLowerCase();
      if (!porNombre.has(id)) {
        porNombre.set(id, datosDe(responsable));
      }
    }
    return [...porNombre.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  };
  return { rtCalle: opciones('rtCalle'), firmante: opciones('firmante'), eca: opciones('eca') };
}

function etiquetaDeCatalogo(clave: ClaveRol, item: ResponsableCatalogo): string {
  if (clave === 'eca') return item.nombreMostrar;
  if (mismoNombre(item.nombreMostrar, item.nombre)) return item.nombre;
  return `${item.nombreMostrar} (${item.nombre})`;
}

/**
 * Combina el catálogo real de usuarios de «Usuarios y permisos» con nombres históricos ya guardados en ternas (HU-20 RF-02).
 * Prioriza los usuarios reales del sistema y, si les falta teléfono/email en su ficha de usuario, hereda el último contacto usado en ternas.
 */
export function combinarDirectorioConUsuarios(
  catalogo: CatalogoResponsables | null,
  rolesGuardados: RolesEdificio[],
): DirectorioRoles {
  const historico = directorioPorRol(rolesGuardados);
  const sinCatalogo = (clave: ClaveRol): OpcionResponsable[] =>
    historico[clave].map((h) => ({ ...h, etiqueta: h.nombre, esUsuarioDelSistema: false }));
  if (!catalogo) {
    return {
      rtCalle: sinCatalogo('rtCalle'),
      firmante: sinCatalogo('firmante'),
      eca: sinCatalogo('eca'),
    };
  }

  const combinarClave = (clave: ClaveRol): OpcionResponsable[] => {
    const histPorNombre = new Map<string, DatosResponsable>();
    for (const h of historico[clave]) {
      histPorNombre.set(h.nombre.trim().toLowerCase(), h);
    }

    const vistos = new Set<string>();
    const reales: OpcionResponsable[] = [];
    for (const u of catalogo[clave]) {
      const id = u.nombre.trim().toLowerCase();
      if (!id || vistos.has(id)) continue;
      vistos.add(id);
      const previo = histPorNombre.get(id);
      reales.push({
        nombre: u.nombre,
        telefono: u.telefono?.trim() || previo?.telefono || '',
        email: u.email?.trim() || previo?.email || '',
        etiqueta: etiquetaDeCatalogo(clave, u),
        esUsuarioDelSistema: true,
      });
    }

    const legacy: OpcionResponsable[] = [];
    for (const h of historico[clave]) {
      const id = h.nombre.trim().toLowerCase();
      if (!vistos.has(id)) {
        legacy.push({ ...h, etiqueta: `${h.nombre} (sin cuenta vinculada)`, esUsuarioDelSistema: false });
      }
    }

    return [...reales, ...legacy];
  };

  return {
    rtCalle: combinarClave('rtCalle'),
    firmante: combinarClave('firmante'),
    eca: combinarClave('eca'),
  };
}

/**
 * Valida la terna opcional del formulario de Alta de Consorcio (HU-20 RF-03):
 * - Si los 3 roles están vacíos -> `vacia` (el edificio se crea sin terna y se puede asignar después).
 * - Si se empezó a cargar alguno -> exige los 3 completos con al menos teléfono o email cada uno.
 */
export function validarTernaOpcional(formulario: FormularioRoles): {
  estado: 'vacia' | 'completa' | 'incompleta';
  errores: string[];
} {
  const tieneAlguno = ROLES_DE_TRABAJO.some(({ clave }) => {
    const d = formulario[clave];
    return Boolean(d.nombre.trim() || d.telefono.trim() || d.email.trim());
  });
  if (!tieneAlguno) return { estado: 'vacia', errores: [] };

  const errores: string[] = [];
  for (const { clave, etiqueta } of ROLES_DE_TRABAJO) {
    const d = formulario[clave];
    if (!d.nombre.trim()) {
      errores.push(`Falta elegir o indicar el responsable de ${etiqueta}.`);
    } else if (!d.telefono.trim() && !d.email.trim()) {
      errores.push(`${etiqueta} necesita al menos un teléfono o un email de contacto.`);
    }
  }
  return errores.length === 0 ? { estado: 'completa', errores: [] } : { estado: 'incompleta', errores };
}

/**
 * Aviso para el desplegable de un rol cuando no hay ningún usuario del sistema para elegir (HU-20):
 * sin esto el select queda con la sola opción de escribir a mano y nadie se entera de por qué, así que
 * el responsable termina sin vincular y no ve el edificio en su portal.
 */
export function avisoDirectorioVacio(
  etiqueta: string,
  hayUsuarios: boolean,
  errorCatalogo: string | null,
): string | null {
  if (hayUsuarios) return null;
  const consecuencia =
    'Si lo escribís a mano no se vincula a ninguna cuenta y no va a ver este edificio en su portal.';
  if (errorCatalogo) return `${errorCatalogo}. Reintentá antes de cargar la terna. ${consecuencia}`;
  return `No hay ninguna cuenta activa para ${etiqueta} en «Usuarios y permisos». ${consecuencia}`;
}

export async function fetchCatalogoResponsables(): Promise<FetchResult<CatalogoResponsables>> {
  try {
    const res = await fetchConSesion('/api/consorcios/responsables');
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudieron cargar los usuarios disponibles` };
    }
    return { ok: true, data: (await res.json()) as CatalogoResponsables };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

function cuerpoResponsable(datos: DatosResponsable) {
  return {
    nombre: datos.nombre.trim(),
    telefono: datos.telefono.trim() || null,
    email: datos.email.trim() || null,
  };
}

export async function fetchRoles(consorcioId: string): Promise<FetchResult<RolesEdificio>> {
  try {
    const res = await fetchConSesion(`/api/consorcios/${encodeURIComponent(consorcioId)}/roles`);
    if (!res.ok) {
      return { ok: false, error: `Error ${res.status}: no se pudieron obtener los roles` };
    }
    return { ok: true, data: (await res.json()) as RolesEdificio };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

/** Las ternas de TODOS los edificios en una sola llamada (HU-02 RNF-01): una lectura en vez de una por edificio. */
export async function fetchTodasLasTernas(): Promise<FetchResult<RolesEdificio[]>> {
  try {
    const res = await fetchConSesion('/api/consorcios/roles');
    if (!res.ok) return { ok: false, error: `Error ${res.status}: no se pudieron obtener los roles` };
    return { ok: true, data: (await res.json()) as RolesEdificio[] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}

/** El resultado de guardar: si la terna cambió desde que se leyó (409), trae la versión vigente (HU-02 RF-03). */
export type ResultadoGuardarRoles = FetchResult<RolesEdificio> & { vigente?: RolesEdificio };

/**
 * Guarda la terna. `actualizadoEn` es la versión que la pantalla leyó (`null` si no había terna): la API sólo guarda si
 * sigue siendo la vigente, y si no responde 409 con la que está guardada.
 */
export async function guardarRoles(
  consorcioId: string,
  formulario: FormularioRoles,
  actualizadoEn: string | null,
): Promise<ResultadoGuardarRoles> {
  try {
    const res = await fetchConSesion(`/api/consorcios/${encodeURIComponent(consorcioId)}/roles`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rtCalle: cuerpoResponsable(formulario.rtCalle),
        firmante: cuerpoResponsable(formulario.firmante),
        eca: cuerpoResponsable(formulario.eca),
        actualizadoEn,
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        error: json.message || 'Error al guardar los roles',
        errores: Array.isArray(json.errores) ? json.errores : undefined,
        vigente: res.status === 409 && json.vigente ? (json.vigente as RolesEdificio) : undefined,
      };
    }
    return { ok: true, data: json as RolesEdificio };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de conexión' };
  }
}
