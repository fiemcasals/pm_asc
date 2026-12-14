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
import { borrarEdificioPrueba, crearEdificioPrueba, EdificioPrueba } from './edificio-prueba';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real contra PostgreSQL (HU-10 RF-09). Arma su propio edificio (5 máquinas de la ECA de prueba) y borra al terminar todo lo
// que crea: no depende de que la base tenga datos y se puede correr dos veces seguidas.
// Criterio 1: con 5 alertas de 500 KB, /api/eca/alertas, /api/eca/maquinas y /api/firmante/maquinas pesan < 10 KB, con fotoRuta y sin base64,
// incluso tras reinicio
// Criterio 3: descarga de remito técnico (JSON y HTML) con la foto completa
// Criterio 4: aviso aprobado sirve la foto por /api/informe-aviso/:token/foto sin sesión, persistido en base

loadEnvFileInto(process.env);
jest.setTimeout(60_000);

const PREFIJO = 'H10RF09-int';
const BYTES_500K = Buffer.alloc(500 * 1024, 88);
const FOTO_500K = `data:image/jpeg;base64,${BYTES_500K.toString('base64')}`;
const ECA = 'Conservación Porteña S.R.L.';
const USUARIOS = ['rt', 'secretaria', 'eca', 'firmante', 'admin'].map((r) => `${PREFIJO}-${r}`);

describe('HU-10 RF-09 con PostgreSQL real: payload liviano y foto por ruta', () => {
  let app: INestApplication;
  let pool: Pool;
  let config: ReturnType<typeof loadConfig>;
  let tokens: { rt: string; secretaria: string; eca: string; firmante: string };
  let silencio: jest.SpyInstance;
  let edificio: EdificioPrueba | undefined;
  let maquina = '';

  /** Borra lo que crea la prueba: lo que cuelga de sus máquinas y de sus alertas, y los acuses que registra el remito a nombre de su ECA. */
  const limpiar = async () => {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const maquinas = edificio?.maquinaIds ?? [];
    await pool.query('DELETE FROM avisos_falla WHERE alerta_id LIKE $1', [`%${PREFIJO}%`]);
    await pool.query('DELETE FROM reportes_parada WHERE maquina_id = ANY($1)', [maquinas]);
    await pool.query('DELETE FROM acuses_recibo_legal WHERE alerta_id LIKE $1 OR maquina_id = ANY($2) OR usuario LIKE $3', [`%${PREFIJO}%`, maquinas, `${PREFIJO}%`]);
    await pool.query('DELETE FROM chat_mensajes WHERE emisor_id IN (SELECT id FROM usuarios WHERE usuario = ANY($1)) OR destinatario_id IN (SELECT id FROM usuarios WHERE usuario = ANY($1))', [USUARIOS]);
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
    const admin = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-admin`, rol: 'administrador' });
    tokens = { rt: rt.token, secretaria: s.token, eca: e.token, firmante: f.token };

    await arrancar();
    // Antes buscaba una máquina de la ECA en la base y, si no había, caía en una de ejemplo que ya no existe (HU-08 RF-06): 404.
    edificio = await crearEdificioPrueba(app, admin.token, PREFIJO, { rt: rt.usuario, firmante: f.usuario, eca: ECA }, ['M1', 'M2', 'M3', 'M4', 'M5']);
    maquina = edificio.maquinaId;
    await limpiar();
    await reiniciar();
  });

  beforeEach(() => {
    silencio = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => silencio.mockRestore());

  afterAll(async () => {
    await app?.get(ParadasService).esperarGuardados();
    await app?.get(AvisosService).esperarGuardados();
    await limpiar();
    await borrarEdificioPrueba(pool, edificio);
    await pool.query('DELETE FROM usuarios WHERE usuario = ANY($1)', [USUARIOS]);
    await app?.close();
    await pool.end();
  });

  const http = () => request(app.getHttpServer());
  const con = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('Criterio 1: con 5 alertas de 500 KB, las paradas persisten y las tres rutas devuelven fotoRuta sin base64 y pesan menos de 10 KB, incluso tras reinicio', async () => {
    // Una parada con una foto de 500 KB en cada una de las 5 máquinas del edificio: 5 alertas.
    for (const [n, maquinaId] of edificio!.maquinaIds.entries()) {
      const resReg = await http()
        .post('/api/paradas')
        .set(con(tokens.rt))
        .send({ maquinaId, alertaId: `ALT-${PREFIJO}-0${n + 1}`, causa: 'Freno electromagnético bloqueado', fotos: [FOTO_500K] })
        .expect(201);
      expect(resReg.body.fotoRuta).toMatch(/^\/api\/paradas\/PAR-[A-Za-z0-9_-]+\/foto$/);
      expect(JSON.stringify(resReg.body)).not.toContain('base64');
    }

    const rutas: [string, string][] = [
      ['/api/eca/alertas', tokens.eca],
      ['/api/eca/maquinas', tokens.eca],
      ['/api/firmante/maquinas', tokens.firmante],
    ];
    const medir = async () => {
      for (const [ruta, token] of rutas) {
        const res = await http().get(ruta).set(con(token)).expect(200);
        expect({ ruta, pesa: Buffer.byteLength(res.text, 'utf8') < 10 * 1024 }).toEqual({ ruta, pesa: true });
        expect({ ruta, base64: res.text.includes('base64') }).toEqual({ ruta, base64: false });
      }
      const alertas = (await http().get('/api/eca/alertas').set(con(tokens.eca)).expect(200)).body.alertas as { alerta: { id: string; fotoRuta?: string; fotografiaCabinaTrabada?: string | null } }[];
      const propias = alertas.filter((a) => a.alerta.id.startsWith(`ALT-${PREFIJO}-`));
      expect(propias).toHaveLength(5);
      for (const a of propias) {
        expect(a.alerta.fotografiaCabinaTrabada).toBeNull();
        expect(a.alerta.fotoRuta).toMatch(/^\/api\/paradas\/PAR-[A-Za-z0-9_-]+\/foto$/);
      }
    };

    await medir();
    await reiniciar(); // relee desde PostgreSQL real
    await medir();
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
