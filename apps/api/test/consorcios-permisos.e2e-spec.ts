import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { createTestApp, InMemoryConsorciosRepository } from './create-test-app';
import { bearer, crearSesiones, NombreSesion } from './sesiones-e2e';

// Sólo la Secretaría y el Administrador escriben edificios (alta, edición, baja y terna de responsables); los demás roles los leen.
const TERNA = {
  rtCalle: { nombre: 'Laura Gómez', telefono: '11 4000-1000', email: 'laura@maicon.test' },
  firmante: { nombre: 'Ing. Pablo Ruiz', telefono: '11 4000-2000' },
  eca: { nombre: 'Conservación Porteña S.R.L.', email: 'contacto@portena.test' },
};

const edificio = (nombre: string) => ({
  nombre,
  direccion: 'Calle 1, CABA',
  administracion: { nombre: null, telefono: null, email: null },
  encargado: { nombre: null, telefono: null },
  pisos: ['PB'],
  ubicacion: null,
  maquinas: [{ referenciaAgc: 'M1', descripcion: 'Principal', tipo: 'traccion' as const, salaCompartidaId: null }],
});

const SIN_PERMISO: NombreSesion[] = ['rt_calle', 'firmante', 'ecaPortena', 'ecaMaicon', 'ecaSinAsignar'];
const CON_PERMISO: NombreSesion[] = ['secretaria', 'administrador'];

describe('Quién escribe edificios (/api/consorcios)', () => {
  let app: INestApplication;
  let repo: InMemoryConsorciosRepository;
  let sesiones: Record<NombreSesion, string>;
  let id: string;

  beforeEach(async () => {
    repo = new InMemoryConsorciosRepository();
    const usuarios = new InMemoryUsuariosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'development' }, undefined, repo, undefined, { usuarios }));
    sesiones = await crearSesiones(app, usuarios);
    ({ id } = await repo.crear(edificio('Consorcio existente')));
    await repo.asignarRoles(id, TERNA as never, undefined);
  });

  afterEach(async () => {
    await app?.close();
  });

  const como = (quien: NombreSesion) => ({
    crear: () => request(app.getHttpServer()).post('/api/consorcios').set('Authorization', bearer(sesiones[quien])).send(edificio(`Nuevo de ${quien}`)),
    editar: () => request(app.getHttpServer()).put(`/api/consorcios/${id}`).set('Authorization', bearer(sesiones[quien])).send(edificio('Nombre cambiado')),
    asignar: () =>
      request(app.getHttpServer())
        .put(`/api/consorcios/${id}/roles`)
        .set('Authorization', bearer(sesiones[quien]))
        .send({ ...TERNA, rtCalle: { nombre: 'Otro RT', telefono: '11 4000-3000' } }),
    quitarRoles: () => request(app.getHttpServer()).delete(`/api/consorcios/${id}/roles`).set('Authorization', bearer(sesiones[quien])),
    borrar: () => request(app.getHttpServer()).delete(`/api/consorcios/${id}`).set('Authorization', bearer(sesiones[quien])),
    leer: () => request(app.getHttpServer()).get(`/api/consorcios/${id}`).set('Authorization', bearer(sesiones[quien])),
    listar: () => request(app.getHttpServer()).get('/api/consorcios').set('Authorization', bearer(sesiones[quien])),
  });

  describe.each(SIN_PERMISO)('%s', (quien) => {
    it('recibe 403 en las cinco escrituras y no cambia nada', async () => {
      const antes = repo.roles.size;
      const c = como(quien);
      expect((await c.crear()).status).toBe(403);
      expect((await c.editar()).status).toBe(403);
      expect((await c.asignar()).status).toBe(403);
      expect((await c.quitarRoles()).status).toBe(403);
      expect((await c.borrar()).status).toBe(403);

      const ficha = await repo.obtener(id);
      expect(ficha?.nombre).toBe('Consorcio existente');
      expect(repo.roles.size).toBe(antes);
      expect((await repo.obtenerRoles(id))?.rtCalle?.nombre).toBe('Laura Gómez');
      expect((await repo.listar()).map((e) => e.nombre)).toEqual(['Consorcio existente']);
    });
  });

  describe.each(CON_PERMISO)('%s', (quien) => {
    it('crea, edita, reasigna, quita los responsables y borra', async () => {
      const c = como(quien);
      expect((await c.crear()).status).toBe(201);
      const edicion = await c.editar();
      expect(edicion.status).toBe(200);
      expect(edicion.body.nombre).toBe('Nombre cambiado');
      expect((await c.asignar()).status).toBe(200);
      expect((await c.quitarRoles()).status).toBe(204);
      expect((await c.borrar()).status).toBe(204);
      expect((await c.leer()).status).toBe(404);
    });
  });

  it('sin sesión ninguna de las cinco escrituras pasa (401)', async () => {
    const http = () => request(app.getHttpServer());
    expect((await http().post('/api/consorcios').send(edificio('x'))).status).toBe(401);
    expect((await http().put(`/api/consorcios/${id}`).send(edificio('x'))).status).toBe(401);
    expect((await http().put(`/api/consorcios/${id}/roles`).send(TERNA)).status).toBe(401);
    expect((await http().delete(`/api/consorcios/${id}/roles`)).status).toBe(401);
    expect((await http().delete(`/api/consorcios/${id}`)).status).toBe(401);
  });

  it('todos los roles siguen pudiendo leer el edificio y la lista', async () => {
    for (const quien of [...SIN_PERMISO, ...CON_PERMISO]) {
      expect((await como(quien).leer()).status).toBe(200);
      expect((await como(quien).listar()).status).toBe(200);
    }
  });
});
