import { describe, expect, it, vi } from 'vitest';

// Las llamadas a la API llevan la sesión (fetchConSesion): acá delega en el fetch simulado de cada prueba.
vi.mock('../auth/sesion', () => ({
  fetchConSesion: (url: string, init?: RequestInit) =>
    init === undefined ? (globalThis.fetch as typeof fetch)(url) : (globalThis.fetch as typeof fetch)(url, init),
}));
import {
  CatalogoResponsables,
  FormularioRoles,
  ROLES_DE_TRABAJO,
  RolesEdificio,
  combinarDirectorioConUsuarios,
  directorioPorRol,
  avisoDirectorioVacio,
  fetchCatalogoResponsables,
  fetchRoles,
  fetchTodasLasTernas,
  formularioDesdeRoles,
  formularioRolesVacio,
  guardarRoles,
  marcarCambiosSinGuardar,
  mismoNombre,
  puedeSalir,
  ternaAsignada,
  validarTernaOpcional,
} from './roles';

const ID = '11111111-1111-1111-1111-111111111111';

const sinTerna: RolesEdificio = {
  consorcioId: ID,
  rtCalle: null,
  firmante: null,
  eca: null,
  actualizadoEn: null,
};

const conTerna: RolesEdificio = {
  consorcioId: ID,
  rtCalle: { nombre: 'Laura Gómez', telefono: '11 4000-1000', email: null, porcentaje: 60 },
  firmante: { nombre: 'Ing. Pablo Ruiz', telefono: null, email: 'pablo@maicon.test', porcentaje: 25 },
  eca: { nombre: 'Conservación Porteña', telefono: null, email: 'eca@maicon.test', porcentaje: null },
  actualizadoEn: '2026-11-06T10:00:00.000Z',
};

const formulario: FormularioRoles = {
  rtCalle: { nombre: '  Laura Gómez ', telefono: ' 11 4000-1000 ', email: '  ' },
  firmante: { nombre: 'Ing. Pablo Ruiz', telefono: '', email: 'pablo@maicon.test' },
  eca: { nombre: 'Conservación Porteña', telefono: '', email: 'eca@maicon.test' },
};

describe('roles de trabajo', () => {
  it('presenta los tres roles con los porcentajes definidos', () => {
    expect(ROLES_DE_TRABAJO.map((r) => r.etiqueta)).toEqual([
      'RT Calle (60%)',
      'Firmante AGC (25%)',
      'ECA Responsable',
    ]);
  });

  describe('formularioDesdeRoles', () => {
    it('deja los campos vacíos cuando no hay terna', () => {
      expect(formularioDesdeRoles(sinTerna).rtCalle).toEqual({ nombre: '', telefono: '', email: '' });
    });

    it('convierte los contactos ausentes en texto vacío', () => {
      expect(formularioDesdeRoles(conTerna).rtCalle).toEqual({
        nombre: 'Laura Gómez',
        telefono: '11 4000-1000',
        email: '',
      });
    });
  });

  describe('ternaAsignada', () => {
    it('distingue un edificio con terna de uno sin terna o sin datos', () => {
      expect(ternaAsignada(conTerna)).toBe(true);
      expect(ternaAsignada(sinTerna)).toBe(false);
      expect(ternaAsignada(undefined)).toBe(false);
    });
  });

  describe('mismoNombre', () => {
    it('ignora mayúsculas y espacios de los extremos', () => {
      expect(mismoNombre(' LAURA GÓMEZ ', 'Laura Gómez')).toBe(true);
      expect(mismoNombre('Laura Gómez', 'Laura Gomez')).toBe(false);
    });
  });

  describe('puedeSalir', () => {
    it('no pregunta si no hay cambios', () => {
      const confirm = vi.fn();
      vi.stubGlobal('window', { confirm });
      marcarCambiosSinGuardar(false);
      expect(puedeSalir()).toBe(true);
      expect(confirm).not.toHaveBeenCalled();
    });

    it('frena la salida si se rechaza y mantiene el aviso', () => {
      const confirm = vi.fn().mockReturnValue(false);
      vi.stubGlobal('window', { confirm });
      marcarCambiosSinGuardar(true);
      expect(puedeSalir()).toBe(false);
      expect(puedeSalir()).toBe(false);
      expect(confirm).toHaveBeenCalledTimes(2);
    });

    it('permite salir si se confirma y no vuelve a preguntar', () => {
      const confirm = vi.fn().mockReturnValue(true);
      vi.stubGlobal('window', { confirm });
      marcarCambiosSinGuardar(true);
      expect(puedeSalir()).toBe(true);
      expect(puedeSalir()).toBe(true);
      expect(confirm).toHaveBeenCalledTimes(1);
    });
  });

  describe('directorioPorRol', () => {
    it('ofrece en cada selector sólo a quienes ocupan ese rol', () => {
      const directorio = directorioPorRol([sinTerna, conTerna]);
      expect(directorio.rtCalle.map((p) => p.nombre)).toEqual(['Laura Gómez']);
      expect(directorio.eca.map((p) => p.nombre)).toEqual(['Conservación Porteña']);
    });

    it('no repite un nombre y conserva el contacto de la asignación más reciente', () => {
      const anterior: RolesEdificio = {
        ...conTerna,
        consorcioId: 'otro',
        rtCalle: { nombre: 'LAURA GÓMEZ', telefono: 'viejo', email: null, porcentaje: 60 },
        actualizadoEn: '2026-01-01T10:00:00.000Z',
      };
      const directorio = directorioPorRol([anterior, conTerna]);
      expect(directorio.rtCalle).toEqual([
        { nombre: 'Laura Gómez', telefono: '11 4000-1000', email: '' },
      ]);
    });
  });

  describe('fetchRoles', () => {
    it('devuelve la terna del edificio', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => conTerna } as Response);
      const res = await fetchRoles(ID);
      expect(res.data).toEqual(conTerna);
      expect(global.fetch).toHaveBeenCalledWith(`/api/consorcios/${ID}/roles`);
    });

    it('informa el error sin inventar una terna vacía', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 } as Response);
      const res = await fetchRoles(ID);
      expect(res.ok).toBe(false);
      expect(res.data).toBeUndefined();
    });
  });

  describe('fetchTodasLasTernas (HU-02 RNF-01)', () => {
    it('pide las ternas de todos los edificios con UNA sola llamada', async () => {
      const otra = { ...conTerna, consorcioId: 'otro' };
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [conTerna, otra] } as Response);

      const res = await fetchTodasLasTernas();

      expect(res.data).toEqual([conTerna, otra]);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(global.fetch).toHaveBeenCalledWith('/api/consorcios/roles');
    });

    it('si falla informa el error sin inventar ternas', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 } as Response);
      expect(await fetchTodasLasTernas()).toEqual({ ok: false, error: 'Error 500: no se pudieron obtener los roles' });

      global.fetch = vi.fn().mockRejectedValue(new Error('Sin red'));
      expect(await fetchTodasLasTernas()).toEqual({ ok: false, error: 'Sin red' });
    });
  });

  describe('guardarRoles', () => {
    it('manda la terna completa, recortada y con los contactos vacíos en null', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => conTerna } as Response);
      const res = await guardarRoles(ID, formulario, conTerna.actualizadoEn);
      expect(res.data).toEqual(conTerna);

      const [url, opciones] = vi.mocked(global.fetch).mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`/api/consorcios/${ID}/roles`);
      expect(opciones.method).toBe('PUT');
      expect(JSON.parse(opciones.body as string).rtCalle).toEqual({
        nombre: 'Laura Gómez',
        telefono: '11 4000-1000',
        email: null,
      });
    });

    it('manda la versión de la terna que leyó (actualizadoEn), o null si no había terna', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => conTerna } as Response);

      await guardarRoles(ID, formulario, '2026-11-10T12:00:00.000Z');
      await guardarRoles(ID, formulario, null);

      const cuerpos = vi.mocked(global.fetch).mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string));
      expect(cuerpos[0].actualizadoEn).toBe('2026-11-10T12:00:00.000Z');
      expect(cuerpos[1].actualizadoEn).toBeNull(); // null cuenta: "leí que no había terna"
    });

    it('un 409 (la terna cambió) devuelve el aviso y la versión vigente, sin pasar por errores de validación', async () => {
      const vigente = { ...conTerna, actualizadoEn: '2026-11-10T13:00:00.000Z' };
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ message: 'La terna de este edificio cambió desde que la abriste.', vigente }),
      } as Response);

      const res = await guardarRoles(ID, formulario, conTerna.actualizadoEn);

      expect(res.ok).toBe(false);
      expect(res.error).toBe('La terna de este edificio cambió desde que la abriste.');
      expect(res.vigente).toEqual(vigente);
    });

    it('un error que no es 409 no trae versión vigente aunque la respuesta tenga ese campo', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ message: 'Datos inválidos', vigente: conTerna }) } as Response);
      expect((await guardarRoles(ID, formulario, null)).vigente).toBeUndefined();
    });

    it('devuelve los errores de validación de la API', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Datos inválidos', errores: ['rtCalle.nombre es obligatorio'] }),
      } as Response);
      const res = await guardarRoles(ID, formulario, null);
      expect(res.ok).toBe(false);
      expect(res.errores).toEqual(['rtCalle.nombre es obligatorio']);
    });

    it('informa la falta de conexión', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('Sin red'));
      const res = await guardarRoles(ID, formulario, null);
      expect(res).toEqual({ ok: false, error: 'Sin red' });
    });
  });

  describe('combinarDirectorioConUsuarios (HU-20 RF-02)', () => {
    const catalogo: CatalogoResponsables = {
      rtCalle: [
        {
          id: 'u-1',
          usuario: 'rt.nuevo',
          nombre: 'rt.nuevo',
          nombreMostrar: 'Carlos Nuevo',
          telefono: '11 5555-9999',
          email: 'carlos@maicon.test',
        },
        {
          id: 'u-2',
          usuario: 'rt.beto',
          nombre: 'rt.beto',
          nombreMostrar: 'Roberto Pérez',
          telefono: null,
          email: null,
        },
      ],
      firmante: [
        {
          id: 'u-3',
          usuario: 'demo.firmante',
          nombre: 'demo.firmante',
          nombreMostrar: 'Ing. Demo Firmante',
          telefono: null,
          email: 'firmante@maicon.test',
        },
      ],
      eca: [
        {
          id: 'u-4',
          usuario: 'demo.eca',
          nombre: 'Conservación Porteña',
          nombreMostrar: 'Conservación Porteña',
          telefono: '11 4000-2222',
          email: null,
        },
      ],
    };

    it('prioriza usuarios reales, hereda contacto previo si les falta y conserva nombres históricos sin cuenta', () => {
      const historicoBeto: RolesEdificio = {
        ...conTerna,
        consorcioId: 'edif-beto',
        rtCalle: { nombre: 'rt.beto', telefono: '11 3333-4444', email: 'beto@maicon.test', porcentaje: 60 },
      };
      const combinado = combinarDirectorioConUsuarios(catalogo, [conTerna, historicoBeto]);

      expect(combinado.rtCalle).toEqual([
        {
          nombre: 'rt.nuevo',
          telefono: '11 5555-9999',
          email: 'carlos@maicon.test',
          etiqueta: 'Carlos Nuevo (rt.nuevo)',
          esUsuarioDelSistema: true,
        },
        {
          nombre: 'rt.beto',
          telefono: '11 3333-4444',
          email: 'beto@maicon.test',
          etiqueta: 'Roberto Pérez (rt.beto)',
          esUsuarioDelSistema: true,
        },
        {
          nombre: 'Laura Gómez',
          telefono: '11 4000-1000',
          email: '',
          etiqueta: 'Laura Gómez (sin cuenta vinculada)',
          esUsuarioDelSistema: false,
        },
      ]);

      expect(combinado.eca).toEqual([
        {
          nombre: 'Conservación Porteña',
          telefono: '11 4000-2222',
          email: 'eca@maicon.test',
          etiqueta: 'Conservación Porteña',
          esUsuarioDelSistema: true,
        },
      ]);
    });

    it('si el catálogo es null mantiene las opciones históricas sin romper', () => {
      const combinado = combinarDirectorioConUsuarios(null, [conTerna]);
      expect(combinado.rtCalle).toEqual([
        {
          nombre: 'Laura Gómez',
          telefono: '11 4000-1000',
          email: '',
          etiqueta: 'Laura Gómez',
          esUsuarioDelSistema: false,
        },
      ]);
    });
  });

  describe('validarTernaOpcional (HU-20 RF-03)', () => {
    it('permite dejar la terna completamente vacía', () => {
      expect(validarTernaOpcional(formularioRolesVacio())).toEqual({ estado: 'vacia', errores: [] });
    });

    it('valida como completa cuando los tres roles tienen nombre y contacto', () => {
      expect(validarTernaOpcional(formulario)).toEqual({ estado: 'completa', errores: [] });
    });

    it('bloquea con mensajes claros cuando se cargó parcialmente o falta contacto', () => {
      const parcial: FormularioRoles = {
        ...formularioRolesVacio(),
        rtCalle: { nombre: 'rt.beto', telefono: '', email: '' },
      };
      const res = validarTernaOpcional(parcial);
      expect(res.estado).toBe('incompleta');
      expect(res.errores).toEqual([
        'RT Calle (60%) necesita al menos un teléfono o un email de contacto.',
        'Falta elegir o indicar el responsable de Firmante AGC (25%).',
        'Falta elegir o indicar el responsable de ECA Responsable.',
      ]);
    });
  });

  describe('fetchCatalogoResponsables (HU-20 RF-02)', () => {
    it('consulta GET /api/consorcios/responsables', async () => {
      const data: CatalogoResponsables = { rtCalle: [], firmante: [], eca: [] };
      global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => data } as Response);
      const res = await fetchCatalogoResponsables();
      expect(res).toEqual({ ok: true, data });
      expect(global.fetch).toHaveBeenCalledWith('/api/consorcios/responsables');
    });

    it('informa error HTTP sin romper', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403 } as Response);
      const res = await fetchCatalogoResponsables();
      expect(res.ok).toBe(false);
    });
  });
  describe('avisoDirectorioVacio (HU-20: el desplegable vacío tiene que avisar)', () => {
    it('no avisa nada si hay usuarios para elegir', () => {
      expect(avisoDirectorioVacio('RT de Calle', true, null)).toBeNull();
      expect(avisoDirectorioVacio('RT de Calle', true, 'Error 401')).toBeNull();
    });

    it('con el catálogo caído avisa el error y la consecuencia', () => {
      const aviso = avisoDirectorioVacio('RT de Calle', false, 'Error 401: no se pudieron cargar los usuarios disponibles');
      expect(aviso).toContain('Error 401');
      expect(aviso).toContain('no va a ver este edificio en su portal');
    });

    it('sin cuentas de ese rol avisa dónde darlas de alta', () => {
      const aviso = avisoDirectorioVacio('Firmante AGC', false, null);
      expect(aviso).toContain('Firmante AGC');
      expect(aviso).toContain('Usuarios y permisos');
      expect(aviso).toContain('no va a ver este edificio en su portal');
    });
  });
});
