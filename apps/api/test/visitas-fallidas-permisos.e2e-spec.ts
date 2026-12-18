import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { InMemoryVisitasFallidasRepository } from '../src/visitas-fallidas/visitas-fallidas.repository';
import { createTestApp, fakeDatabase, InMemoryConsorciosRepository } from './create-test-app';
import { bearer, crearSesiones, NombreSesion } from './sesiones-e2e';

// La constancia de visita fallida suma una advertencia al edificio: sólo la registran el RT de Calle, la Secretaría y el Administrador.
const CAUSA = 'Encargado o responsable ausente';

describe('Quién registra una visita fallida (POST /api/visitas-fallidas)', () => {
  let app: INestApplication;
  let visitas: InMemoryVisitasFallidasRepository;
  let sesiones: Record<NombreSesion, string>;
  let consorcioId: string;

  beforeEach(async () => {
    const consorcios = new InMemoryConsorciosRepository();
    const usuarios = new InMemoryUsuariosRepository();
    visitas = new InMemoryVisitasFallidasRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'test' }, fakeDatabase(), consorcios, visitas, { usuarios }));
    sesiones = await crearSesiones(app, usuarios);
    ({ id: consorcioId } = await consorcios.crear({
      nombre: 'Consorcio Visitas',
      direccion: 'Av. Visitas 100, CABA',
      administracion: { nombre: 'Administración', telefono: '11 4444-5555', email: 'admin@visitas.test' },
      encargado: { nombre: null, telefono: null },
      pisos: [],
      ubicacion: null,
      maquinas: [{ referenciaAgc: 'M1', descripcion: 'Principal', tipo: 'traccion', salaCompartidaId: null }],
    }));
  });

  afterEach(async () => {
    await app?.close();
  });

  const registrar = (quien: NombreSesion, extra: object = {}) =>
    request(app.getHttpServer())
      .post('/api/visitas-fallidas')
      .set('Authorization', bearer(sesiones[quien]))
      .send({
        consorcioId,
        causa: CAUSA,
        horaDispositivo: new Date().toISOString(),
        fotoFrenteUrl: 'https://f/frente.jpg',
        gps: { latitud: -34.6, longitud: -58.4 },
        ...extra,
      });

  it.each<NombreSesion>(['firmante', 'ecaPortena', 'ecaMaicon', 'ecaSinAsignar'])('%s recibe 403 y no se suma ninguna advertencia', async (quien) => {
    const res = await registrar(quien, { inspector: 'Nombre Inventado' });
    expect(res.status).toBe(403);
    expect(visitas.registros).toHaveLength(0);
  });

  it.each<NombreSesion>(['rt_calle', 'secretaria', 'administrador'])('%s sigue pudiendo registrarla (201)', async (quien) => {
    const res = await registrar(quien);
    expect(res.status).toBe(201);
    expect(visitas.registros).toHaveLength(1);
  });

  it('sin sesión responde 401 y no se suma ninguna advertencia', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/visitas-fallidas')
      .send({ consorcioId, causa: CAUSA, horaDispositivo: new Date().toISOString(), fotoFrenteUrl: 'https://f/frente.jpg', gps: { latitud: -34.6, longitud: -58.4 } });
    expect(res.status).toBe(401);
    expect(visitas.registros).toHaveLength(0);
  });

  it('las causas configuradas las sigue pudiendo leer cualquier rol con sesión (es la lista de la pantalla del RT)', async () => {
    for (const quien of ['rt_calle', 'secretaria', 'firmante', 'ecaPortena'] as NombreSesion[]) {
      const res = await request(app.getHttpServer()).get('/api/visitas-fallidas/causas').set('Authorization', bearer(sesiones[quien]));
      expect(res.status).toBe(200);
    }
  });
});
