import { INestApplication } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { construirCatalogoResponsables } from '../src/consorcios/consorcios.controller';
import { createTestApp, InMemoryConsorciosRepository } from './create-test-app';
import { bearer, crearSesiones } from './sesiones-e2e';

describe('Catálogo de responsables reales para la terna — HU-20', () => {
  describe('construirCatalogoResponsables (unitaria)', () => {
    it('separa activos por rol, excluye inactivos y unifica ECAs repetidas heredando contacto', () => {
      const cat = construirCatalogoResponsables([
        {
          id: '1',
          usuario: 'rt.nuevo',
          nombre: 'Juan Nuevo',
          rol: 'rt_calle',
          passwordHash: 'x',
          activo: true,
          sesionesRevocadasEn: null,
          eca: null,
          telefono: '11 5555-1111',
          email: 'juan@rt.test',
          zona: null,
        },
        {
          id: '2',
          usuario: 'rt.inactivo',
          nombre: 'RT Baja',
          rol: 'rt_calle',
          passwordHash: 'x',
          activo: false,
          sesionesRevocadasEn: null,
          eca: null,
          telefono: '11 0000-0000',
          email: null,
          zona: null,
        },
        {
          id: '3',
          usuario: 'ing.lopez',
          nombre: 'Ing. Ana López',
          rol: 'firmante',
          passwordHash: 'x',
          activo: true,
          sesionesRevocadasEn: null,
          eca: null,
          telefono: null,
          email: 'lopez@firmante.test',
          zona: null,
        },
        {
          id: '4',
          usuario: 'eca.uno',
          nombre: 'Operador 1',
          rol: 'eca',
          passwordHash: 'x',
          activo: true,
          sesionesRevocadasEn: null,
          eca: 'Elevadores Norte',
          telefono: null,
          email: 'norte@eca.test',
          zona: null,
        },
        {
          id: '5',
          usuario: 'eca.dos',
          nombre: 'Operador 2',
          rol: 'eca',
          passwordHash: 'x',
          activo: true,
          sesionesRevocadasEn: null,
          eca: 'elevadores norte',
          telefono: '11 4444-9999',
          email: null,
          zona: null,
        },
      ]);

      expect(cat.rtCalle).toEqual([
        {
          id: '1',
          usuario: 'rt.nuevo',
          nombre: 'rt.nuevo',
          nombreMostrar: 'Juan Nuevo',
          telefono: '11 5555-1111',
          email: 'juan@rt.test',
        },
      ]);
      expect(cat.firmante).toEqual([
        {
          id: '3',
          usuario: 'ing.lopez',
          nombre: 'ing.lopez',
          nombreMostrar: 'Ing. Ana López',
          telefono: null,
          email: 'lopez@firmante.test',
        },
      ]);
      expect(cat.eca).toHaveLength(1);
      expect(cat.eca[0]).toMatchObject({
        nombre: 'Elevadores Norte',
        nombreMostrar: 'Elevadores Norte',
        email: 'norte@eca.test',
        telefono: '11 4444-9999',
      });
    });
  });

  describe('GET /api/consorcios/responsables (e2e con roles)', () => {
    let app: INestApplication;
    let usuarios: InMemoryUsuariosRepository;

    beforeEach(async () => {
      usuarios = new InMemoryUsuariosRepository();
      const repo = new InMemoryConsorciosRepository();
      ({ app } = await createTestApp({ NODE_ENV: 'test' }, undefined, repo, undefined, { usuarios }));
    });

    afterEach(async () => {
      await app?.close();
    });

    it('exige Secretaría o Administrador (401 sin sesión, 403 RT/Firmante/ECA, 200 Secretaría/Admin) e incluye usuarios recién creados', async () => {
      const tokens = await crearSesiones(app, usuarios);
      const hash = await bcrypt.hash('Clave-Prueba-2026', 4);
      const nuevoRt = await usuarios.crear({
        usuario: 'rt.recien.creado',
        nombre: 'Pedro Recién Creado',
        rol: 'rt_calle',
        passwordHash: hash,
        email: 'pedro@demo.test',
      });
      if (nuevoRt) await usuarios.guardarContacto(nuevoRt.id, '11 6789-0000', 'pedro@demo.test');

      const ruta = '/api/consorcios/responsables';
      expect((await request(app.getHttpServer()).get(ruta)).status).toBe(401);
      expect((await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.rt_calle))).status).toBe(403);
      expect((await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.firmante))).status).toBe(403);
      expect((await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.ecaPortena))).status).toBe(403);

      const resSec = await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.secretaria));
      expect(resSec.status).toBe(200);
      expect(resSec.body.rtCalle.some((r: { nombre: string; nombreMostrar: string }) => r.nombre === 'rt.recien.creado' && r.nombreMostrar === 'Pedro Recién Creado')).toBe(true);
      expect(resSec.body.firmante.some((f: { nombre: string }) => f.nombre === 'gonza')).toBe(true);
      expect(resSec.body.eca.length).toBeGreaterThanOrEqual(1);

      const resAdmin = await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.administrador));
      expect(resAdmin.status).toBe(200);
    });
  });
});
