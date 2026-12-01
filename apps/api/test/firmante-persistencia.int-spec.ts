import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config';
import { loadEnvFileInto } from '../src/env-file';
import { DatabaseService } from '../src/database/database.service';
import { RolRls, runWithRlsContext } from '../src/database/rls-context';
import { FirmanteService } from '../src/firmante/firmante.service';
import { borrarEdificioPrueba, crearEdificioPrueba, EdificioPrueba, informeVisitaPrueba, limpiarVisitasPrueba } from './edificio-prueba';
import { fijarReloj } from './reloj';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-08 RF-05): las firmas, los rechazos y los avisos del Portal Firmante contra PostgreSQL de verdad,
// con un reinicio de la API en el medio. Requiere la base levantada con `npm run db:up` y DATABASE_URL.
loadEnvFileInto(process.env);

const PREFIJO = 'RF05-int';
// HU-08 RF-11: las máquinas de ejemplo (de «gonza») no existen con base. La prueba arma las mismas cinco en edificios propios con un
// Firmante temporal (ya no «gonza», que podía ser una cuenta real y se borraba), el RT carga las visitas del 4 y 5/11 como las de ejemplo,
// y el reloj de la prueba se fija en el 25/11 para que esas visitas tengan el plazo vencido sin depender del día en que se corre.
const FIRMANTE = `${PREFIJO}-firmante`;
let MAQUINAS: string[] = [];
const ids = { corrM1: '', corrM2: '', santaFeM1: '' };

describe('Visitas, firmas y avisos del Portal Firmante contra PostgreSQL real (HU-08 RF-05)', () => {
  let app: INestApplication;
  let pool: Pool;
  let config: ReturnType<typeof loadConfig>;
  let warn: jest.SpyInstance;
  let tokens: { firmante: string; secretaria: string };
  const edificios: EdificioPrueba[] = [];

  const limpiar = async () => {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    await pool.query('DELETE FROM firma_visitas WHERE maquina_id = ANY($1)', [MAQUINAS]);
    await pool.query('DELETE FROM firma_avisos_plazo WHERE maquina_id = ANY($1)', [MAQUINAS]);
  };

  async function arrancar() {
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
  }

  /** Reinicio: se espera lo que estaba por guardarse, se apaga la API y se arranca otra, sin nada en memoria. */
  async function reiniciar() {
    await app.get(FirmanteService).esperarGuardados();
    await app.close();
    await arrancar();
  }

  beforeAll(async () => {
    config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
    const f = await asegurarUsuarioPrueba(pool, config, { usuario: FIRMANTE, rol: 'firmante' });
    const s = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-secretaria`, rol: 'secretaria' });
    tokens = { firmante: f.token, secretaria: s.token };
    fijarReloj('2026-11-25T15:00:00Z');
    const adm = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-admin`, rol: 'administrador' });
    const rt = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-rt`, rol: 'rt_calle' });
    await arrancar(); // aplica las migraciones
    const terna = { rt: rt.usuario, firmante: FIRMANTE };
    const corr = await crearEdificioPrueba(app, adm.token, `${PREFIJO}-Corrientes`, { ...terna, eca: 'Conservación Porteña S.R.L.' }, ['M1', 'M2:hidraulico']);
    const santaFe = await crearEdificioPrueba(app, adm.token, `${PREFIJO}-SantaFe`, { ...terna, eca: 'MAICON Mantenimiento' }, ['M1', 'M2']);
    const callao = await crearEdificioPrueba(app, adm.token, `${PREFIJO}-Callao`, { ...terna, eca: 'Elevadores San Martín' }, ['M1']);
    edificios.push(corr, santaFe, callao);
    MAQUINAS = edificios.flatMap((e) => e.maquinaIds);
    ids.corrM1 = corr.maquinaIds[0]; ids.corrM2 = corr.maquinaIds[1]; ids.santaFeM1 = santaFe.maquinaIds[0];
    await informeVisitaPrueba(app, rt.token, corr, ['M1'], '2026-11-04T10:30:00.000Z');
    await informeVisitaPrueba(app, rt.token, santaFe, ['M1'], '2026-11-05T09:00:00.000Z');
    await informeVisitaPrueba(app, rt.token, santaFe, ['M2'], '2026-11-05T09:45:00.000Z');
    await reiniciar(); // la API relee de la base las visitas recién guardadas
  });

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => warn.mockRestore());

  afterAll(async () => {
    await limpiar();
    for (const e of edificios) await limpiarVisitasPrueba(pool, e);
    for (const e of edificios) await borrarEdificioPrueba(pool, e);
    await pool.query('DELETE FROM usuarios WHERE usuario = ANY($1)', [[FIRMANTE, `${PREFIJO}-secretaria`, `${PREFIJO}-admin`, `${PREFIJO}-rt`]]);
    await app.close();
    await pool.end();
  });

  const http = () => request(app.getHttpServer());
  const comoFirmante = (r: request.Test) => r.set('Authorization', `Bearer ${tokens.firmante}`);
  const comoSecretaria = (r: request.Test) => r.set('Authorization', `Bearer ${tokens.secretaria}`);
  const visitaDe = async (id: string) => {
    const res = await comoFirmante(http().get('/api/firmante/maquinas')).expect(200);
    return (res.body as { id: string; visita: Record<string, unknown> }[]).find((m) => m.id === id)!.visita;
  };

  it('criterios 1 a 3: la firma, el rechazo y el aviso de plazo siguen iguales después de reiniciar la API', async () => {
    const firmada = await comoFirmante(http().post('/api/firmante/autorizar')).send({ maquinaId: ids.corrM1 }).expect(200);
    await comoFirmante(http().post('/api/firmante/rechazar')).send({ maquinaId: ids.santaFeM1, motivo: 'Faltan fotos del foso' }).expect(200);
    const bandejaAntes = (await comoSecretaria(http().get('/api/firmante/bandeja-secretaria')).expect(200)).body;
    expect(bandejaAntes.avisosPlazo.length).toBeGreaterThan(0);

    await reiniciar();

    expect(await visitaDe(ids.corrM1)).toMatchObject({
      autorizada: true,
      autorizadoPor: FIRMANTE,
      fechaAutorizacion: firmada.body.autorizacion.fechaAutorizacion,
      protocoloAGC: firmada.body.autorizacion.protocoloAGC,
    });
    const bandejaDespues = (await comoSecretaria(http().get('/api/firmante/bandeja-secretaria')).expect(200)).body;
    expect(bandejaDespues.rechazados).toEqual(bandejaAntes.rechazados);
    expect(bandejaDespues.rechazados[0]).toMatchObject({ maquinaId: ids.santaFeM1, motivo: 'Faltan fotos del foso', rechazadoPor: FIRMANTE });
    // Los avisos de antes siguen, con la misma fecha, y no se generó ninguno repetido.
    const claves = (b: { avisosPlazo: { visitaId: string; fecha: string }[] }) => b.avisosPlazo.map((a) => `${a.visitaId}@${a.fecha}`).sort();
    expect(claves(bandejaDespues)).toEqual(claves(bandejaAntes));
    await app.get(FirmanteService).esperarGuardados();
    const filas = await pool.query('SELECT visita_id FROM firma_avisos_plazo WHERE maquina_id = ANY($1)', [MAQUINAS]);
    expect(filas.rowCount).toBe(bandejaAntes.avisosPlazo.length);
  });

  it('la firma y el rechazo quedaron guardados en las tablas, y solo la Secretaría y el Administrador las leen o escriben (RLS, con el rol de la aplicación)', async () => {
    const db = app.get(DatabaseService);
    const como = <T>(rol: RolRls | null, trabajo: () => Promise<T>) =>
      runWithRlsContext({ eca: rol === 'eca' ? 'ECA Test' : null, rol, usuario: rol ? 'prueba' : null, esExplicito: true }, trabajo);
    const filas = () => db.query<{ maquina_id: string; estado: string; autorizada: string }>(
      "SELECT maquina_id, estado, visita ->> 'autorizada' AS autorizada FROM firma_visitas WHERE maquina_id = ANY($1) ORDER BY maquina_id",
      [MAQUINAS],
    );

    for (const rol of ['administrador', 'secretaria'] as RolRls[]) {
      const leidas = await como(rol, filas);
      expect(leidas.map((r) => r.maquina_id)).toEqual(expect.arrayContaining([ids.corrM1, ids.santaFeM1]));
      expect(leidas.find((r) => r.maquina_id === ids.corrM1)?.autorizada).toBe('true');
    }
    for (const rol of ['firmante', 'rt_calle', 'eca', null] as (RolRls | null)[]) {
      expect({ rol, leidas: (await como(rol, filas)).length }).toEqual({ rol, leidas: 0 });
      await expect(
        como(rol, () => db.query("INSERT INTO firma_visitas (maquina_id, mes, estado, visita) VALUES ('RLS-INT', '2026-11', 'Recorrida', '{}'::jsonb)")),
      ).rejects.toThrow(/row-level security/);
    }
  });

  it('una firma ya guardada no se puede firmar de nuevo después de reiniciar (409 en el rechazo)', async () => {
    const res = await comoFirmante(http().post('/api/firmante/rechazar')).send({ maquinaId: ids.corrM1, motivo: 'tarde' });
    expect(res.status).toBe(409);
  });

  // HU-08 RF-08: un equipo hidráulico no lleva foto de cables; con la del frente y la firma del encargado se autoriza, también después de reiniciar.
  it('un hidráulico con la foto del frente y sin la de cables se guarda, se autoriza y sigue autorizado después de reiniciar (HU-08 RF-08)', async () => {
    await app.get(FirmanteService).registrarVisita(ids.corrM2, {
      id: 'VIS-RF08-INT', fecha: '2026-11-20T10:00:00.000Z', inspector: 'rt', estado: 'Recorrida', fotosObligatorias: { frente: 'https://fotos.test/frente.jpg' },
      firmaEncargado: 'data:image/svg+xml;base64,PHN2Zy8+', nombreEncargado: 'Carlos Rodríguez (Encargado)', autorizada: false,
    });
    await reiniciar();
    expect(await visitaDe(ids.corrM2)).toMatchObject({ id: 'VIS-RF08-INT', autorizada: false, fotosObligatorias: { frente: 'https://fotos.test/frente.jpg' } });

    const firmada = await comoFirmante(http().post('/api/firmante/autorizar')).send({ maquinaId: ids.corrM2 }).expect(200);
    await reiniciar();

    expect(await visitaDe(ids.corrM2)).toMatchObject({ autorizada: true, autorizadoPor: FIRMANTE, protocoloAGC: firmada.body.autorizacion.protocoloAGC });
  });
});
