import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config';
import { loadEnvFileInto } from '../src/env-file';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-20 RF-03): el teléfono del alta queda en la columna usuarios.telefono y es el que devuelve el
// catálogo de la terna. Requiere la base levantada con `npm run db:up` y DATABASE_URL, DATABASE_APP_PASSWORD y
// AUTH_JWT_SECRET (en el .env de la raíz o en el entorno).
loadEnvFileInto(process.env);

const P = 'hu20rf03int';

describe('Teléfono en Usuarios y permisos con PostgreSQL (HU-20 RF-03)', () => {
  let app: INestApplication;
  let admin: Pool;
  let tokenAdmin = '';
  let tokenSecretaria = '';

  beforeAll(async () => {
    const config = loadConfig();
    admin = new Pool({ connectionString: config.databaseUrl });
    await admin.query('DELETE FROM usuarios WHERE usuario LIKE $1', [`${P}%`]);
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
    tokenAdmin = (await asegurarUsuarioPrueba(admin, config, { usuario: `${P}-admin`, rol: 'administrador' })).token;
    tokenSecretaria = (await asegurarUsuarioPrueba(admin, config, { usuario: `${P}-secretaria`, rol: 'secretaria' })).token;
  });

  afterAll(async () => {
    await admin.query('DELETE FROM usuarios WHERE usuario LIKE $1', [`${P}%`]);
    await app.close();
    await admin.end();
  });

  const http = () => request(app.getHttpServer());
  const enBase = async (usuario: string) =>
    (await admin.query('SELECT telefono, email FROM usuarios WHERE usuario = $1', [usuario])).rows[0];

  it('criterios 1 y 2: persiste el teléfono del alta, lo sirve a la terna y se puede editar sin tocar el email', async () => {
    const usuario = `${P}-firmante`;
    const alta = await http()
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ usuario, nombre: 'Firmante de Prueba', rol: 'firmante', password: 'Clave-Segura-2026', email: `${P}@terna.test`, telefono: '11 4000-0001' });

    expect(alta.status).toBe(201);
    expect(await enBase(usuario)).toEqual({ telefono: '11 4000-0001', email: `${P}@terna.test` });

    const catalogo = await http().get('/api/consorcios/responsables').set('Authorization', `Bearer ${tokenSecretaria}`);
    expect(catalogo.status).toBe(200);
    expect(catalogo.body.firmante.find((p: { usuario: string }) => p.usuario === usuario)).toMatchObject({
      telefono: '11 4000-0001',
      email: `${P}@terna.test`,
    });

    const edicion = await http()
      .put(`/api/usuarios/${alta.body.id}/telefono`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ telefono: '11 4000-0002' });
    expect(edicion.status).toBe(200);
    expect(await enBase(usuario)).toEqual({ telefono: '11 4000-0002', email: `${P}@terna.test` });
  });
});
