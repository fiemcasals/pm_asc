import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { createTestApp } from './create-test-app';
import { bearer, crearSesiones, NombreSesion } from './sesiones-e2e';

// bcrypt costo 12 es lento a propósito.
jest.setTimeout(60_000);

describe('Teléfono en Usuarios y permisos (HU-20 RF-03)', () => {
  let app: INestApplication;
  let usuarios: InMemoryUsuariosRepository;
  let tokens: Record<NombreSesion, string>;
  const http = () => request(app.getHttpServer());

  beforeEach(async () => {
    usuarios = new InMemoryUsuariosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'test' }, undefined, undefined, undefined, { usuarios }));
    tokens = await crearSesiones(app, usuarios);
  });

  afterEach(async () => {
    await app.close();
  });

  const comoAdmin = () => bearer(tokens.administrador);
  const alta = (cuerpo: Record<string, unknown>) =>
    http()
      .post('/api/usuarios')
      .set('Authorization', comoAdmin())
      .send({ nombre: 'Persona de Prueba', password: 'Clave-Segura-2026', ...cuerpo });
  const cambiar = (id: string, cuerpo: Record<string, unknown>, auth = comoAdmin()) =>
    http().put(`/api/usuarios/${id}/telefono`).set('Authorization', auth).send(cuerpo);
  const responsables = async () =>
    (await http().get('/api/consorcios/responsables').set('Authorization', bearer(tokens.secretaria)).expect(200)).body;

  it('criterio 1: el alta guarda el teléfono sin espacios sobrantes y lo devuelve en el alta y en el listado', async () => {
    const res = await alta({ usuario: 'rt.tel', rol: 'rt_calle', telefono: '  11 4444-1234  ' });

    expect(res.status).toBe(201);
    expect(res.body.telefono).toBe('11 4444-1234');
    expect((await usuarios.buscarPorId(res.body.id))?.telefono).toBe('11 4444-1234');
    const lista = await http().get('/api/usuarios').set('Authorization', comoAdmin()).expect(200);
    expect(lista.body.find((u: { usuario: string }) => u.usuario === 'rt.tel').telefono).toBe('11 4444-1234');
  });

  it('criterio 1: el teléfono es opcional (sin él, o vacío, queda null)', async () => {
    const sin = await alta({ usuario: 'sin.tel', rol: 'firmante' });
    const vacio = await alta({ usuario: 'tel.vacio', rol: 'firmante', telefono: '   ' });

    expect([sin.status, vacio.status]).toEqual([201, 201]);
    expect([sin.body.telefono, vacio.body.telefono]).toEqual([null, null]);
  });

  it('criterio 1: un teléfono de más de 50 caracteres o que no es texto da 400 y no crea la cuenta', async () => {
    const largo = await alta({ usuario: 'tel.largo', rol: 'rt_calle', telefono: '1'.repeat(51) });
    const numero = await alta({ usuario: 'tel.numero', rol: 'rt_calle', telefono: 1144441234 });

    expect([largo.status, numero.status]).toEqual([400, 400]);
    expect(JSON.stringify(largo.body)).toContain('telefono no puede superar los 50 caracteres');
    expect(JSON.stringify(numero.body)).toContain('telefono tiene que ser un texto');
    expect(await usuarios.buscarPorUsuario('tel.largo')).toBeNull();
    expect(await usuarios.buscarPorUsuario('tel.numero')).toBeNull();
  });

  it('criterio 2: el catálogo de la terna devuelve teléfono y email del RT, el Firmante y la ECA dados de alta', async () => {
    await alta({ usuario: 'rt.terna', rol: 'rt_calle', telefono: '11 1000-0001', email: 'rt@terna.test' }).expect(201);
    await alta({ usuario: 'firma.terna', rol: 'firmante', telefono: '11 1000-0002', email: 'firma@terna.test' }).expect(201);
    await alta({ usuario: 'eca.terna', rol: 'eca', eca: 'Ascensores Terna', telefono: '11 1000-0003', email: 'eca@terna.test' }).expect(201);

    const cat = await responsables();

    expect(cat.rtCalle.find((p: { usuario: string }) => p.usuario === 'rt.terna')).toMatchObject({ telefono: '11 1000-0001', email: 'rt@terna.test' });
    expect(cat.firmante.find((p: { usuario: string }) => p.usuario === 'firma.terna')).toMatchObject({ telefono: '11 1000-0002', email: 'firma@terna.test' });
    expect(cat.eca.find((p: { nombre: string }) => p.nombre === 'Ascensores Terna')).toMatchObject({ telefono: '11 1000-0003', email: 'eca@terna.test' });
  });

  it('editar: cambia y borra el teléfono de cualquier rol sin tocar el email', async () => {
    const { body } = await alta({ usuario: 'firma.edita', rol: 'firmante', email: 'edita@terna.test' }).expect(201);

    const editado = await cambiar(body.id, { telefono: ' 11 2000-0000 ' });
    expect(editado.status).toBe(200);
    expect(editado.body).toMatchObject({ telefono: '11 2000-0000', email: 'edita@terna.test' });
    expect((await responsables()).firmante.find((p: { usuario: string }) => p.usuario === 'firma.edita').telefono).toBe('11 2000-0000');

    const borrado = await cambiar(body.id, { telefono: null });
    expect(borrado.body).toMatchObject({ telefono: null, email: 'edita@terna.test' });
  });

  it('editar: un cuerpo sin teléfono da 400, un usuario inexistente 404 y no se cambia nada', async () => {
    const { body } = await alta({ usuario: 'rt.firme', rol: 'rt_calle', telefono: '11 3000-0000' }).expect(201);

    expect((await cambiar(body.id, {})).status).toBe(400);
    expect((await cambiar(body.id, { telefono: 'x'.repeat(51) })).status).toBe(400);
    expect((await cambiar(randomUUID(), { telefono: '1' })).status).toBe(404);
    expect((await usuarios.buscarPorId(body.id))?.telefono).toBe('11 3000-0000');
  });

  it('editar: sólo el Administrador (403 a la Secretaría, 401 sin sesión)', async () => {
    const { body } = await alta({ usuario: 'rt.ajeno', rol: 'rt_calle' }).expect(201);

    expect((await cambiar(body.id, { telefono: '1' }, bearer(tokens.secretaria))).status).toBe(403);
    expect((await http().put(`/api/usuarios/${body.id}/telefono`).send({ telefono: '1' })).status).toBe(401);
    expect((await usuarios.buscarPorId(body.id))?.telefono).toBeNull();
  });

  it('el teléfono no viaja en la sesión', async () => {
    const yo = await http().get('/api/auth/me').set('Authorization', comoAdmin()).expect(200);

    expect(Object.keys(yo.body)).not.toContain('telefono');
  });
});
