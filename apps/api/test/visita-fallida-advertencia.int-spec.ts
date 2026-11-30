import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config';
import { loadEnvFileInto } from '../src/env-file';
import { FirmanteService } from '../src/firmante/firmante.service';
import { borrarEdificioPrueba, crearEdificioPrueba, EdificioPrueba } from './edificio-prueba';
import { fotosObligatorias } from './fotos-obligatorias';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-07 RF-08): la visita fallida deja las máquinas en «Advertencia» contra PostgreSQL de verdad, con un reinicio de la
// API en el medio. Arma su propio edificio (2 máquinas) y borra todo lo que crea. Requiere `npm run db:up` y DATABASE_URL.
loadEnvFileInto(process.env);
jest.setTimeout(60_000);

const PREFIJO = 'H07RF08-int';
const CAUSA = 'Encargado o responsable ausente';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgGAWjgAIAAAUAAXlFbpoAAAAASUVORK5CYII=';
const TRAZO = Array.from({ length: 12 }, (_, i) => [10 + i * 5, 40 + (i % 3) * 8]);
const USUARIOS = ['rt', 'secretaria', 'firmante', 'admin'].map((r) => `${PREFIJO}-${r}`);

describe('Visita fallida → «Advertencia» contra PostgreSQL real (HU-07 RF-08)', () => {
  let app: INestApplication;
  let pool: Pool;
  let config: ReturnType<typeof loadConfig>;
  const t = {} as Record<'rt' | 'secretaria' | 'admin', string>;
  let edificio: EdificioPrueba | undefined;
  let silencio: jest.SpyInstance;
  const http = () => request(app.getHttpServer());
  const con = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function arrancar() {
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
  }
  async function reiniciar() {
    await app.get(FirmanteService).esperarGuardados();
    await app.close();
    await arrancar();
  }
  const filas = async () =>
    (await http().get(`/api/backoffice/monitoreo?direccion=${encodeURIComponent(PREFIJO)}`).set(con(t.secretaria)).expect(200)).body.items as {
      id: string; maquinaId: string; codigoAGC: string; estadoVisita: string; fecha: string | null; inspector: string;
    }[];

  async function limpiar() {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const maquinas = edificio?.maquinaIds ?? [];
    await pool.query('DELETE FROM reclamos_admin WHERE maquina_id = ANY($1)', [maquinas]);
    await pool.query('DELETE FROM firma_visitas WHERE maquina_id = ANY($1)', [maquinas]);
    await pool.query('DELETE FROM firma_avisos_plazo WHERE maquina_id = ANY($1)', [maquinas]);
    if (edificio) await pool.query('DELETE FROM visitas_fallidas WHERE consorcio_id = $1', [edificio.consorcioId]);
  }

  beforeAll(async () => {
    config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
    const rt = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-rt`, rol: 'rt_calle' });
    t.rt = rt.token;
    t.secretaria = (await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-secretaria`, rol: 'secretaria' })).token;
    const f = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-firmante`, rol: 'firmante' });
    t.admin = (await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-admin`, rol: 'administrador' })).token;
    await arrancar();
    edificio = await crearEdificioPrueba(app, t.admin, PREFIJO, { rt: rt.usuario, firmante: f.usuario, eca: `ECA ${PREFIJO}` }, ['M1', 'M2']);
  });

  beforeEach(() => {
    silencio = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => silencio.mockRestore());

  afterAll(async () => {
    await app?.get(FirmanteService).esperarGuardados();
    await limpiar();
    await borrarEdificioPrueba(pool, edificio);
    await pool.query('DELETE FROM usuarios WHERE usuario = ANY($1)', [USUARIOS]);
    await app?.close();
    await pool.end();
  });

  it('criterios 1 a 3: «Advertencia» con su visita, «Reclamar a Admin», sobrevive al reinicio y un informe la pasa a «Recorrida»', async () => {
    const hora = new Date().toISOString();
    await http()
      .post('/api/visitas-fallidas')
      .set(con(t.rt))
      .send({ consorcioId: edificio!.consorcioId, causa: CAUSA, horaDispositivo: hora, fotoFrenteUrl: 'https://f/frente.jpg', gps: { latitud: -34.6, longitud: -58.4 } })
      .expect(201);

    // 1. Las 2 máquinas en «Advertencia», con la fecha de la visita fallida, el RT como inspector y la causa como motivo.
    const antes = await filas();
    expect(antes).toHaveLength(2);
    for (const f of antes) expect(f).toMatchObject({ estadoVisita: 'Advertencia', fecha: hora, inspector: `${PREFIJO}-rt` });
    const detalle = (await http().get(`/api/backoffice/visitas/${antes[0].maquinaId}`).set(con(t.secretaria)).expect(200)).body;
    expect(detalle.motivoAdvertencia).toBe(CAUSA);
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    expect((await pool.query("SELECT count(*)::int AS n FROM firma_visitas WHERE maquina_id = ANY($1) AND estado = 'Advertencia'", [edificio!.maquinaIds])).rows[0].n).toBe(2);

    // 2. «Reclamar a Admin»: 201 con la administración del consorcio, y el segundo, 409.
    const reclamo = await http().post('/api/backoffice/reclamo-admin').set(con(t.secretaria)).send({ maquinaId: antes[0].maquinaId });
    expect(reclamo.status).toBe(201);
    expect(reclamo.body).toMatchObject({ administracion: 'Admin Int' });
    expect((await http().post('/api/backoffice/reclamo-admin').set(con(t.secretaria)).send({ maquinaId: antes[0].maquinaId })).status).toBe(409);

    // 3. Después de reiniciar sigue en «Advertencia» con la misma visita…
    await reiniciar();
    const despues = await filas();
    expect(despues.map((f) => [f.maquinaId, f.id, f.estadoVisita, f.fecha]).sort()).toEqual(antes.map((f) => [f.maquinaId, f.id, 'Advertencia', hora]).sort());

    // …y el informe de visita con la M1 en uso la pasa a «Recorrida».
    const m1 = despues.find((f) => f.codigoAGC === 'M1')!;
    await http()
      .post('/api/informes-visita')
      .set(con(t.rt))
      .send({
        consorcioId: edificio!.consorcioId,
        horaDispositivo: new Date().toISOString(),
        equipos: [{ maquinaId: m1.maquinaId.slice(-36), referenciaAgc: 'M1', tipo: 'traccion', estadoEquipo: 'en_uso', respuestas: { sala: { freno: 'ok' } }, observaciones: {}, fotos: fotosObligatorias('traccion') }],
        firma: { nombre: 'Carlos', apellido: 'Rodríguez', caracter: 'Encargado', dni: '20123456', imagen: PNG, trazos: [TRAZO] },
      })
      .expect(201);
    const final = await filas();
    expect(final.find((f) => f.codigoAGC === 'M1')!.estadoVisita).toBe('Recorrida');
    expect(final.find((f) => f.codigoAGC === 'M2')!.estadoVisita).toBe('Advertencia');
  });
});
