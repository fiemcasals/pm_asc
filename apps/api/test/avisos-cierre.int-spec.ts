import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AvisosService } from '../src/avisos/avisos.service';
import { loadConfig } from '../src/config';
import { loadEnvFileInto } from '../src/env-file';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { borrarEdificioPrueba, crearEdificioPrueba, EdificioPrueba } from './edificio-prueba';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-20 RF-10): «Cerrar sin enviar» contra PostgreSQL de verdad, con un reinicio de la API en el medio. Requiere la base levantada con `npm run db:up` y DATABASE_URL. Arma su propio edificio de prueba y lo borra al terminar
// (HU-08 RF-10: la máquina de ejemplo MAQ-CORRIENTES-M1 no existe con base).
loadEnvFileInto(process.env);

const PREFIJO = 'H20RF10-int';
const ECA = `ECA ${PREFIJO}`;

describe('Avisos cerrados sin enviar contra PostgreSQL real (HU-20 RF-10)', () => {
  let app: INestApplication;
  let pool: Pool;
  let config: ReturnType<typeof loadConfig>;
  let tokens: { rt: string; secretaria: string };
  let edificio: EdificioPrueba | undefined;
  let usuariosDelChat: string[] = [];
  let enviados = 0;
  const creados: string[] = [];
  let silencio: jest.SpyInstance;

  const limpiar = async () => {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    if (creados.length) {
      await pool.query('DELETE FROM avisos_falla WHERE alerta_id = ANY($1)', [creados]);
      await pool.query("DELETE FROM whatsapp_envios WHERE alerta_id = ANY($1)", [creados]);
      // Desde HU-06 RF-08 los informes de falla también se guardan.
      await pool.query("DELETE FROM informes_falla WHERE id = ANY($1)", [creados]);
    }
    // Los mensajes del chat que dejaron los avisos aprobados (al Firmante y a la ECA del edificio de prueba).
    if (usuariosDelChat.length) {
      await pool.query('DELETE FROM chat_mensajes WHERE emisor_id = ANY($1) OR destinatario_id = ANY($1)', [usuariosDelChat]);
    }
  };

  async function arrancar() {
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
    app.get(WhatsAppConnectorService).setTransport({ proveedor: 'meta', postMessage: async () => ({ status: 200, providerMessageId: `wamid.${PREFIJO}.${Date.now()}.${++enviados}` }) } as never);
  }

  async function reiniciar() {
    await app.get(AvisosService).esperarGuardados();
    await app.get(WhatsAppConnectorService).esperarGuardados();
    await app.close();
    await arrancar();
  }

  beforeAll(async () => {
    config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
    const rt = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-rt`, rol: 'rt_calle' });
    const s = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-secretaria`, rol: 'secretaria' });
    const admin = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-admin`, rol: 'administrador' });
    const f = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-firmante`, rol: 'firmante' });
    // La ECA del edificio tiene que tener usuario: el aviso aprobado le llega por el chat (HU-11 RF-20) y, si no sale, queda «Falló el envío».
    const e = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-eca`, rol: 'eca', eca: ECA });
    usuariosDelChat = [s.id, f.id, e.id];
    tokens = { rt: rt.token, secretaria: s.token };
    await arrancar(); // aplica las migraciones
    edificio = await crearEdificioPrueba(app, admin.token, PREFIJO, { rt: rt.usuario, firmante: f.usuario, eca: ECA });
  });

  beforeEach(() => {
    silencio = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => silencio.mockRestore());

  afterAll(async () => {
    await limpiar();
    await borrarEdificioPrueba(pool, edificio);
    await pool.query('DELETE FROM usuarios WHERE usuario = ANY($1)', [[`${PREFIJO}-rt`, `${PREFIJO}-secretaria`, `${PREFIJO}-admin`, `${PREFIJO}-firmante`, `${PREFIJO}-eca`]]);
    await app.close();
    await pool.end();
  });

  const http = () => request(app.getHttpServer());
  const comoSecretaria = (r: request.Test) => r.set('Authorization', `Bearer ${tokens.secretaria}`);
  const informar = async () => {
    const id = (await http().post('/api/fallas-criticas/informes').set('Authorization', `Bearer ${tokens.rt}`).send({ maquinaId: edificio!.maquinaId, fallasCriticas: ['BOTON_PARE_FALLA'] }).expect(201)).body.informe.id as string;
    creados.push(id);
    return id;
  };
  const aviso = async (id: string) => ((await comoSecretaria(http().get('/api/avisos')).expect(200)).body as any[]).find((a) => a.alertaId === id);

  const solucionar = async (id: string) => (await comoSecretaria(http().post(`/api/fallas-criticas/informes/${id}/solucionar`)).expect(200)).body as { solucionadaPor: string; solucionadaEn: string };

  it('criterio 4: el cierre (estado, quién y cuándo) y la solución de la falla siguen igual después de reiniciar la API, y el aviso no se puede aprobar', async () => {
    const id = await informar();
    const solucion = await solucionar(id);
    const cerrado = (await comoSecretaria(http().post(`/api/avisos/${id}/cerrar`)).expect(201)).body;
    const mandadosAntes = enviados;

    await reiniciar();

    expect(await aviso(id)).toMatchObject({
      estado: 'Cerrado sin enviar',
      cerradoPor: `${PREFIJO}-secretaria`,
      cerradoEn: cerrado.cerradoEn,
      solucionadaPor: `${PREFIJO}-secretaria`,
      solucionadaEn: solucion.solucionadaEn,
      aprobadoPor: null,
      envios: [],
    });
    await comoSecretaria(http().post(`/api/avisos/${id}/aprobar`)).send({}).expect(409);
    await comoSecretaria(http().post(`/api/avisos/${id}/reintentar-email`)).send({}).expect(409);
    expect(enviados).toBe(mandadosAntes);
    // La base lo admite: la fila quedó con el estado nuevo (una restricción vieja habría rechazado el guardado).
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const fila = await pool.query('SELECT estado, aviso FROM avisos_falla WHERE alerta_id = $1', [id]);
    expect(fila.rows).toHaveLength(1);
    expect(fila.rows[0].estado).toBe('Cerrado sin enviar');
    expect(fila.rows[0].aviso.cerradoPor).toBe(`${PREFIJO}-secretaria`);
  });

  it('criterio 3: un aviso que no se cerró sigue abierto después de reiniciar; y sin falla solucionada no se puede cerrar', async () => {
    const id = await informar();
    await comoSecretaria(http().post(`/api/avisos/${id}/cerrar`)).expect(409);

    await reiniciar();

    expect(await aviso(id)).toMatchObject({ estado: 'Pendiente de revisión', cerradoPor: null, cerradoEn: null, solucionadaPor: null, solucionadaEn: null });
    await comoSecretaria(http().post(`/api/avisos/${id}/cerrar`)).expect(409);
  });

  it('los avisos guardados antes de esta tarea (sin cerradoPor ni cerradoEn) se cargan como no cerrados y se pueden cerrar', async () => {
    const id = await informar();
    await solucionar(id);
    await app.get(AvisosService).esperarGuardados();
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    await pool.query("UPDATE avisos_falla SET aviso = (aviso - 'cerradoPor') - 'cerradoEn' WHERE alerta_id = $1", [id]);

    await reiniciar();

    expect(await aviso(id)).toMatchObject({ estado: 'Pendiente de revisión', cerradoPor: null, cerradoEn: null });
    const cerrado = (await comoSecretaria(http().post(`/api/avisos/${id}/cerrar`)).expect(201)).body;
    expect(cerrado.estado).toBe('Cerrado sin enviar');
  });

  it('la migración deja que avisos_falla acepte «Cerrado sin enviar» además de los tres estados de antes', async () => {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const def = (await pool.query("SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'avisos_falla'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%estado%'")).rows;
    expect(def).toHaveLength(1);
    for (const estado of ['Pendiente de revisión', 'Enviado', 'Falló el envío', 'Cerrado sin enviar']) expect(def[0].def).toContain(estado);
  });
});
