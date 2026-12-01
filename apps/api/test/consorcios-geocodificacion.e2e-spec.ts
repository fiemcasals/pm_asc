import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { GeocodificadorUsigService } from '../src/consorcios/geocodificador-usig.service';
import { createTestApp, fakeDatabase, InMemoryConsorciosRepository } from './create-test-app';
import { bearer, crearSesiones } from './sesiones-e2e';

async function crearExcelBuffer(
  filas: Array<{
    direccion: string;
    matricula: string;
    tipo: string;
    estado: string;
    nombre?: string;
    latitud?: string;
    longitud?: string;
  }>,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Padron');
  ws.columns = [
    { header: 'Dirección', key: 'direccion' },
    { header: 'Matrícula AGC', key: 'matricula' },
    { header: 'Tipo de equipo', key: 'tipo' },
    { header: 'Estado', key: 'estado' },
    { header: 'Nombre Edificio', key: 'nombre' },
    { header: 'Latitud', key: 'latitud' },
    { header: 'Longitud', key: 'longitud' },
  ];
  for (const f of filas) ws.addRow(f);
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

describe('Geocodificación automática con USIG — HU-01 RF-07', () => {
  let app: INestApplication;
  let repo: InMemoryConsorciosRepository;
  let geocodificador: GeocodificadorUsigService;

  beforeEach(async () => {
    repo = new InMemoryConsorciosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'development' }, fakeDatabase(), repo));
    geocodificador = app.get(GeocodificadorUsigService);
  });

  afterEach(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());

  describe('GET /api/consorcios/geocodificar', () => {
    it('rechaza con 400 cuando falta la dirección o tiene menos de 3 caracteres', async () => {
      const res = await http().get('/api/consorcios/geocodificar?direccion=ab');
      expect(res.status).toBe(400);
    });

    it('devuelve 200 con coordenadas exactas de CABA desde USIG', async () => {
      geocodificador.setFetch(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          direccionesNormalizadas: [
            {
              direccion: 'CORRIENTES AV. 1234, CABA',
              nombre_calle: 'CORRIENTES AV.',
              altura: 1234,
              cod_partido: 'caba',
              coordenadas: { x: '-58.384222', y: '-34.603939' },
            },
          ],
        }),
      }));

      const res = await http().get('/api/consorcios/geocodificar').query({ direccion: 'Av. Corrientes 1234' });
      expect(res.status).toBe(200);
      expect(res.body.estado).toBe('ok');
      expect(res.body.resultados).toHaveLength(1);
      expect(res.body.resultados[0]).toMatchObject({
        direccionNormalizada: 'CORRIENTES AV. 1234, CABA',
        ubicacion: { latitud: -34.603939, longitud: -58.384222 },
      });
    });

    it('devuelve varias sugerencias cuando hay ambigüedad', async () => {
      geocodificador.setFetch(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          direccionesNormalizadas: [
            {
              direccion: 'SAN MARTIN 500, CABA',
              nombre_calle: 'SAN MARTIN',
              altura: 500,
              cod_partido: 'caba',
              coordenadas: { x: '-58.374100', y: '-34.602200' },
            },
            {
              direccion: 'SAN MARTIN AV. 500, CABA',
              nombre_calle: 'SAN MARTIN AV.',
              altura: 500,
              cod_partido: 'caba',
              coordenadas: { x: '-58.459000', y: '-34.606100' },
            },
          ],
        }),
      }));

      const res = await http().get('/api/consorcios/geocodificar').query({ direccion: 'San Martin 500' });
      expect(res.status).toBe(200);
      expect(res.body.estado).toBe('ok');
      expect(res.body.resultados).toHaveLength(2);
    });

    it('responde 200 con no_disponible (nunca 500) cuando USIG falla', async () => {
      geocodificador.setFetch(async () => {
        throw new Error('ECONNREFUSED');
      });

      const res = await http().get('/api/consorcios/geocodificar').query({ direccion: 'Av. Callao 450' });
      expect(res.status).toBe(200);
      expect(res.body.estado).toBe('no_disponible');
      expect(res.body.resultados).toEqual([]);
    });

    it('exige rol Secretaría o Administrador cuando la autenticación está activa (401 sin sesión, 403 RT/ECA, 200 Secretaría/Admin)', async () => {
      await app.close();
      const usuarios = new InMemoryUsuariosRepository();
      ({ app } = await createTestApp({ NODE_ENV: 'test' }, undefined, repo, undefined, { usuarios }));
      const tokens = await crearSesiones(app, usuarios);

      const ruta = '/api/consorcios/geocodificar?direccion=Av.%20Corrientes%201234';
      expect((await request(app.getHttpServer()).get(ruta)).status).toBe(401);
      expect((await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.rt_calle))).status).toBe(403);
      expect((await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.ecaPortena))).status).toBe(403);
      expect((await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.secretaria))).status).toBe(200);
      expect((await request(app.getHttpServer()).get(ruta).set('Authorization', bearer(tokens.administrador))).status).toBe(200);
    });
  });

  describe('POST /api/consorcios/importar-agc — geocodificación automática', () => {
    it('geocodifica filas sin coordenadas con caché por dirección y conserva las que ya traen lat/lon', async () => {
      const llamadas: string[] = [];
      geocodificador.setFetch(async (url) => {
        llamadas.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            direccionesNormalizadas: [
              {
                direccion: 'CORRIENTES AV. 1234, CABA',
                nombre_calle: 'CORRIENTES AV.',
                altura: 1234,
                cod_partido: 'caba',
                coordenadas: { x: '-58.384222', y: '-34.603939' },
              },
            ],
          }),
        };
      });

      const buffer = await crearExcelBuffer([
        { direccion: 'Av. Corrientes 1234', matricula: 'AGC-G1', tipo: 'traccion', estado: 'APTO', nombre: 'Edificio Corrientes' },
        { direccion: 'Av. Corrientes 1234', matricula: 'AGC-G2', tipo: 'traccion', estado: 'APTO', nombre: 'Edificio Corrientes' },
        {
          direccion: 'Av. Cabildo 1540',
          matricula: 'AGC-G3',
          tipo: 'hidraulico',
          estado: 'APTO',
          nombre: 'Edificio Cabildo',
          latitud: '-34.560000',
          longitud: '-58.450000',
        },
      ]);

      const res = await http()
        .post('/api/consorcios/importar-agc')
        .attach('archivo', buffer, {
          filename: 'padron.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });

      expect(res.status).toBe(200);
      expect(res.body.creadas).toBe(3);
      expect(res.body.ubicacionesGeocodificadas).toBe(1);
      // 2 máquinas en Av. Corrientes 1234 consultan USIG una sola vez; Av. Cabildo 1540 ya traía lat/lon y no consulta USIG.
      expect(llamadas).toHaveLength(1);

      const mapa = await http().get('/api/consorcios/mapa');
      expect(mapa.status).toBe(200);
      expect(mapa.body).toHaveLength(2);
      const corr = mapa.body.find((c: { direccion: string }) => c.direccion.includes('Corrientes'));
      expect(corr.ubicacion).toEqual({ latitud: -34.603939, longitud: -58.384222 });
    });

    it('importa igual sin coordenadas si USIG no responde (no bloquea la carga del Excel)', async () => {
      geocodificador.setFetch(async () => {
        throw new Error('USIG offline');
      });

      const buffer = await crearExcelBuffer([
        { direccion: 'Av. Rivadavia 4500', matricula: 'AGC-F1', tipo: 'traccion', estado: 'APTO' },
      ]);

      const res = await http()
        .post('/api/consorcios/importar-agc')
        .attach('archivo', buffer, {
          filename: 'padron-sin-usig.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });

      expect(res.status).toBe(200);
      expect(res.body.creadas).toBe(1);
      expect(res.body.ubicacionesGeocodificadas).toBe(0);
      expect(res.body.rechazadas).toBe(0);
    });
  });
});
