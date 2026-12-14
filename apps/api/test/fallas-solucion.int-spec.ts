import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AvisosService } from '../src/avisos/avisos.service';
import { loadConfig } from '../src/config';
import { loadEnvFileInto } from '../src/env-file';
import { fechaHora } from '../src/fechas/formato';
import { FallasCriticasService } from '../src/fallas-criticas/fallas-criticas.service';
import { ParadasService } from '../src/paradas/paradas.service';
import { borrarEdificioPrueba, crearEdificioPrueba, EdificioPrueba } from './edificio-prueba';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-20 RF-07): «Entendido» y «Marcar como solucionada» contra PostgreSQL de verdad, con reinicios de la API en el medio.
// Requiere la base levantada con `npm run db:up` y DATABASE_URL. Arma su propio edificio de prueba y lo borra al terminar.
loadEnvFileInto(process.env);

const PREFIJO = 'H20RF07-int';
const FIRMANTE = `${PREFIJO}-firmante`;

describe('Alertas entendidas y solucionadas contra PostgreSQL real (HU-20 RF-07)', () => {
  let app: INestApplication;
  let pool: Pool;
  let config: ReturnType<typeof loadConfig>;
  let tokens: { rt: string; secretaria: string; firmante: string };
  let silencio: jest.SpyInstance;
  let edificio: EdificioPrueba | undefined;
  const clientReportId = `${PREFIJO}-${Date.now()}`;
  const maquina = () => edificio!.maquinaId;

  const limpiar = async () => {
    if (!edificio) return;
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const ids = (await pool.query('SELECT id FROM informes_falla WHERE maquina_id = $1', [maquina()])).rows.map((r) => r.id);
    await pool.query('DELETE FROM avisos_falla WHERE alerta_id = ANY($1)', [ids]);
    await pool.query('DELETE FROM informes_falla WHERE maquina_id = $1', [maquina()]);
    await pool.query('DELETE FROM reportes_parada WHERE maquina_id = $1', [maquina()]);
  };
  async function arrancar() {
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
  }
  async function reiniciar() {
    await app.get(FallasCriticasService).esperarGuardados();
    await app.get(AvisosService).esperarGuardados();
    await app.get(ParadasService).esperarGuardados();
    await app.close();
    await arrancar();
  }

  beforeAll(async () => {
    config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
    const rt = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-rt`, rol: 'rt_calle' });
    const s = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-secretaria`, rol: 'secretaria' });
    const f = await asegurarUsuarioPrueba(pool, config, { usuario: FIRMANTE, rol: 'firmante' });
    const admin = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-admin`, rol: 'administrador' });
    tokens = { rt: rt.token, secretaria: s.token, firmante: f.token };
    await arrancar(); // aplica las migraciones
    edificio = await crearEdificioPrueba(app, admin.token, PREFIJO, { rt: rt.usuario, firmante: FIRMANTE, eca: `ECA ${PREFIJO}` });
    await limpiar();
    await reiniciar();
  });
  beforeEach(() => {
    silencio = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => silencio.mockRestore());
  afterAll(async () => {
    await limpiar();
    await borrarEdificioPrueba(pool, edificio);
    await pool.query('DELETE FROM usuarios WHERE usuario = ANY($1)', [[`${PREFIJO}-rt`, `${PREFIJO}-secretaria`, FIRMANTE, `${PREFIJO}-admin`]]);
    await app.close();
    await pool.end();
  });

  const http = () => request(app.getHttpServer());
  const informar = () =>
    http().post('/api/fallas-criticas/informes').set('Authorization', `Bearer ${tokens.rt}`).send({ maquinaId: maquina(), fallasCriticas: ['BOTON_PARE_FALLA'], clientReportId });
  const panel = async (token: string) => ((await http().get('/api/fallas-criticas/informes').set('Authorization', `Bearer ${token}`).expect(200)).body as any[]).map((e) => e.informeId);

  const lista = async (token: string) => (await http().get('/api/fallas-criticas/informes').set('Authorization', `Bearer ${token}`).expect(200)).body as any[];
  const post = (token: string, id: string, accion: string) => http().post(`/api/fallas-criticas/informes/${id}/${accion}`).set('Authorization', `Bearer ${token}`);

  it('criterios 4 y 6: la marca de «Entendido» y la solución (quién y cuándo) sobreviven a un reinicio', async () => {
    const id = (await informar().expect(201)).body.informe.id as string;
    await post(tokens.secretaria, id, 'entendido').expect(200);

    await reiniciar();

    expect((await lista(tokens.secretaria)).find((e) => e.informeId === id)).toMatchObject({ entendida: true });
    expect((await lista(tokens.firmante)).find((e) => e.informeId === id)).not.toHaveProperty('entendida');

    const solucion = (await post(tokens.secretaria, id, 'solucionar').expect(200)).body;
    await reiniciar();

    expect(await panel(tokens.secretaria)).not.toContain(id);
    expect(await panel(tokens.firmante)).not.toContain(id);
    const informe = await http().get(`/api/fallas-criticas/informes/${id}`).expect(200);
    // HU-20 RF-09: el informe lee la fecha guardada en PostgreSQL y la muestra como día/mes/año hora:minutos de Buenos Aires.
    expect(informe.text).toContain(`<dt>Solucionada el</dt><dd>${fechaHora(solucion.solucionadaEn)}</dd>`);
    expect(informe.text).not.toContain(solucion.solucionadaEn);
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const fila = (await pool.query('SELECT informe FROM informes_falla WHERE id = $1', [id])).rows[0].informe;
    expect(fila).toMatchObject({ solucionadaPor: `${PREFIJO}-secretaria`, solucionadaEn: solucion.solucionadaEn, entendidaPor: [`${PREFIJO}-secretaria`] });
  });
});
