import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config';
import { loadEnvFileInto } from '../src/env-file';
import { FirmanteService } from '../src/firmante/firmante.service';
import { ParadasService } from '../src/paradas/paradas.service';
import { AvisosService } from '../src/avisos/avisos.service';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real contra PostgreSQL (HU-10 RF-09):
// Criterio 1: payload de alertas y máquinas liviano (< 10 KB) con fotoRuta y sin base64, incluso tras reinicio
// Criterio 3: descarga de remito técnico (JSON y HTML) con la foto completa
// Criterio 4: aviso aprobado sirve la foto por /api/informe-aviso/:token/foto sin sesión, persistido en base

loadEnvFileInto(process.env);
jest.setTimeout(60_000);

const PREFIJO = 'H10RF09-int';
const BYTES_500K = Buffer.alloc(500 * 1024, 88);
const FOTO_500K = `data:image/jpeg;base64,${BYTES_500K.toString('base64')}`;

describe('HU-10 RF-09 con PostgreSQL real: payload liviano y foto por ruta', () => {
  let app: INestApplication;
  let pool: Pool;
  let config: ReturnType<typeof loadConfig>;
  let tokens: { rt: string; secretaria: string; eca: string; firmante: string };
  let silencio: jest.SpyInstance;
  let maquina = 'MAQ-CORRIENTES-M1';

  const limpiar = async () => {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    await pool.query('DELETE FROM reportes_parada WHERE maquina_id LIKE $1', [`%${PREFIJO}%`]);
    await pool.query('DELETE FROM avisos_falla WHERE alerta_id LIKE $1', [`%${PREFIJO}%`]);
  };

  async function arrancar() {
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
  }

  async function reiniciar() {
    await app.get(ParadasService).esperarGuardados();
    await app.get(AvisosService).esperarGuardados();
    await app.close();
    await arrancar();
  }

  beforeAll(async () => {
    config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });

    const rt = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-rt`, rol: 'rt_calle' });
    const s = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-secretaria`, rol: 'secretaria' });
    const e = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-eca`, rol: 'eca', eca: 'Conservación Porteña S.R.L.' });
    const f = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-firmante`, rol: 'firmante' });
    tokens = { rt: rt.token, secretaria: s.token, eca: e.token, firmante: f.token };

    await arrancar();
    const maq = app.get(FirmanteService).getMaquinas().find((m) => m.eca === 'Conservación Porteña S.R.L.');
    if (maq) maquina = maq.id;
    await limpiar();
    await reiniciar();
  });

  beforeEach(() => {
    silencio = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => silencio.mockRestore());

  afterAll(async () => {
    await limpiar();
    await pool.query('DELETE FROM usuarios WHERE usuario = ANY($1)', [
      [`${PREFIJO}-rt`, `${PREFIJO}-secretaria`, `${PREFIJO}-eca`, `${PREFIJO}-firmante`],
    ]);
    await app?.close();
    await pool.end();
  });

  const http = () => request(app.getHttpServer());
  const con = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('Criterio 1: La parada persiste en PostgreSQL, la alerta devuelta no lleva base64 y el payload es liviano (< 10 KB), incluso tras reinicio', async () => {
    const alertaId = `ALT-${PREFIJO}-01`;
    const resReg = await http()
      .post('/api/paradas')
      .set(con(tokens.rt))
      .send({
        maquinaId: maquina,
        alertaId,
        causa: 'Freno electromagnético bloqueado',
        fotos: [FOTO_500K],
      })
      .expect(201);

    expect(resReg.body.fotoRuta).toMatch(/^\/api\/paradas\/PAR-[A-Za-z0-9_-]+\/foto$/);
    expect(JSON.stringify(resReg.body)).not.toContain('base64');

    // Consultar alertas antes del reinicio
    const resAlertas1 = await http().get('/api/eca/alertas').set(con(tokens.eca)).expect(200);
    const size1 = Buffer.byteLength(resAlertas1.text, 'utf8');
    expect(size1).toBeLessThan(10 * 1024);
    expect(resAlertas1.text).not.toContain('base64');

    // Reiniciar la API (relee desde PostgreSQL real)
    await reiniciar();

    // Consultar alertas después del reinicio
    const resAlertas2 = await http().get('/api/eca/alertas').set(con(tokens.eca)).expect(200);
    const size2 = Buffer.byteLength(resAlertas2.text, 'utf8');
    expect(size2).toBeLessThan(10 * 1024);
    expect(resAlertas2.text).not.toContain('base64');

    const alertaRecargada = resAlertas2.body.alertas.find((a: { alerta: { id: string } }) => a.alerta.id === alertaId);
    expect(alertaRecargada).toBeDefined();
    expect(alertaRecargada.alerta.fotografiaCabinaTrabada).toBeNull();
    expect(alertaRecargada.alerta.fotoRuta).toMatch(/^\/api\/paradas\/PAR-[A-Za-z0-9_-]+\/foto$/);
  });

  it('Criterio 3: El remito técnico (JSON y HTML) recupera la foto desde PostgreSQL a través de ParadasService', async () => {
    const alertaId = `ALT-${PREFIJO}-01`;

    // Remito JSON
    const resRemito = await http()
      .get(`/api/eca/remito/${alertaId}`)
      .set(con(tokens.eca))
      .expect(200);

    expect(resRemito.body.alertaId).toBe(alertaId);
    expect(resRemito.body.fotografiaCabinaTrabada).toBe(FOTO_500K);

    // Remito HTML
    const resHtml = await http()
      .get(`/api/eca/remito/${alertaId}/informe`)
      .expect(200);

    expect(resHtml.text).toContain('<img src="data:image/jpeg;base64,');
  });

  it('Criterio 4: Aviso aprobado por Secretaría sirve la foto por /api/informe-aviso/:token/foto sin sesión contra PostgreSQL real y sobrevive a un reinicio', async () => {
    const maqObj = app.get(FirmanteService).getMaquinas().find((m) => m.id === maquina)!;
    expect(maqObj).toBeDefined();

    const aviso = app.get(AvisosService).paraAlertaDeMaquina(maqObj);

    const resAprobar = await http()
      .post(`/api/avisos/${aviso.id}/aprobar`)
      .set(con(tokens.secretaria))
      .send({ emailEca: 'contacto@portena.com.ar' })
      .expect(201);

    const enlace = resAprobar.body.enlace as string;
    const token = enlace.split('/').pop()!;

    // 1. Antes de reiniciar
    const resInforme = await http().get(`/api/informe-aviso/${token}`).expect(200);
    expect(resInforme.text).toContain(`<img src="/api/informe-aviso/${token}/foto" alt="Foto de la falla" />`);

    const resFoto = await http().get(`/api/informe-aviso/${token}/foto`).expect(200);
    expect(resFoto.headers['content-type']).toBe('image/jpeg');
    expect(Buffer.compare(resFoto.body as Buffer, BYTES_500K)).toBe(0);

    // 2. Reiniciar API (carga aviso y reporte desde PostgreSQL real)
    await reiniciar();

    const resInformePost = await http().get(`/api/informe-aviso/${token}`).expect(200);
    expect(resInformePost.text).toContain(`<img src="/api/informe-aviso/${token}/foto" alt="Foto de la falla" />`);

    const resFotoPost = await http().get(`/api/informe-aviso/${token}/foto`).expect(200);
    expect(resFotoPost.headers['content-type']).toBe('image/jpeg');
    expect(Buffer.compare(resFotoPost.body as Buffer, BYTES_500K)).toBe(0);
  });
});
