import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Mailer } from '../src/auth/mailer';
import { AvisosService } from '../src/avisos/avisos.service';
import { loadConfig } from '../src/config';
import { loadEnvFileInto } from '../src/env-file';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-11 RF-16): el aviso aprobado le llega al Firmante por un mensaje privado del chat, contra PostgreSQL de verdad (con la
// seguridad por filas puesta). Arma un edificio de prueba con su terna y lo borra al terminar. Requiere la base levantada con `npm run db:up` y DATABASE_URL.
loadEnvFileInto(process.env);

const PREFIJO = 'RF16-int';
/** El edificio de prueba: su dirección es la que lleva el aviso, así el mensaje sale con la etiqueta del edificio. */
const DIRECCION = 'Calle RF16 1234, CABA';
type Sesion = { token: string; usuario: string; id: string };

describe('Aviso de falla crítica por el chat contra PostgreSQL real (HU-11 RF-16)', () => {
  let app: INestApplication;
  let pool: Pool;
  let config: ReturnType<typeof loadConfig>;
  const s = {} as Record<'rt' | 'secretaria' | 'administrador' | 'firmante' | 'eca', Sesion>;
  let consorcioId = '';
  let maquinaId = '';
  let whatsappEnviados = 0;
  let silencio: jest.SpyInstance;
  const informes: string[] = [];

  const http = () => request(app.getHttpServer());
  const como = (u: Sesion) => (r: request.Test) => r.set('Authorization', `Bearer ${u.token}`);
  const informar = async () => {
    const id = (await como(s.rt)(http().post('/api/fallas-criticas/informes')).send({ maquinaId, fallasCriticas: ['BOTON_PARE_FALLA'], observaciones: 'Pulsador trabado' }).expect(201)).body.informe.id as string;
    informes.push(id);
    return id;
  };
  const aprobar = (id: string, quien: Sesion = s.secretaria, cuerpo: object = {}) => como(quien)(http().post(`/api/avisos/${id}/aprobar`)).send(cuerpo);
  /** Los mensajes que hay en la base entre quien aprobó y el Firmante (como administrador de la sesión de la base, sin la seguridad por filas). */
  const filasDelChat = async (de: Sesion) => {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    return (await pool.query<{ id: string; contenido: string; edificio_nombre: string | null; maquina_ref: string | null; consorcio_id: string | null; destinatario_id: string; emisor_id: string }>(
      'SELECT id, contenido, edificio_nombre, maquina_ref, consorcio_id, destinatario_id, emisor_id FROM chat_mensajes WHERE emisor_id = $1 AND destinatario_id = $2 ORDER BY creado_en',
      [de.id, s.firmante.id],
    )).rows;
  };

  async function limpiar() {
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const ids = Object.values(s).map((x) => x.id);
    await pool.query('DELETE FROM chat_mensajes WHERE emisor_id = ANY($1) OR destinatario_id = ANY($1)', [ids]);
    if (informes.length) {
      await pool.query('DELETE FROM avisos_falla WHERE alerta_id = ANY($1)', [informes]);
      await pool.query('DELETE FROM whatsapp_envios WHERE alerta_id = ANY($1)', [informes]);
      await pool.query('DELETE FROM informes_falla WHERE id = ANY($1)', [informes]);
      informes.length = 0;
    }
  }

  beforeAll(async () => {
    config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
    s.rt = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-rt`, rol: 'rt_calle' });
    s.secretaria = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-secretaria`, rol: 'secretaria' });
    s.administrador = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-admin`, rol: 'administrador' });
    s.firmante = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-firmante`, rol: 'firmante' });
    // HU-11 RF-20: la ECA del edificio («ECA Int», la de su terna) también recibe el aviso por el chat: tiene que tener usuario
    s.eca = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-eca`, rol: 'eca', eca: 'ECA Int' });
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
    app.get(WhatsAppConnectorService).setTransport({ proveedor: 'meta', postMessage: async () => { whatsappEnviados += 1; return { status: 200 }; } } as never);
    // Un edificio de prueba con su terna (el Firmante es el usuario temporal), como lo arma el recorrido de HU-05: el equipo y su Firmante salen de ahí
    const c = await como(s.administrador)(http().post('/api/consorcios')).send({
      nombre: `Int-test ${PREFIJO} Corrientes 1234`,
      direccion: DIRECCION,
      administracion: { nombre: 'Admin Int', telefono: '11 0000-0000', email: 'int@test.com' },
      maquinas: [{ referenciaAgc: 'M1', descripcion: 'Derecha' }],
    });
    expect(c.status).toBe(201);
    consorcioId = c.body.id;
    const roles = await como(s.administrador)(http().put(`/api/consorcios/${consorcioId}/roles`)).send({
      rtCalle: { nombre: s.rt.usuario, telefono: '11 0000-0000', email: 'rt@int.test' },
      firmante: { nombre: s.firmante.usuario, telefono: '11 0000-0001', email: 'f@int.test' },
      eca: { nombre: 'ECA Int', telefono: '11 0000-0002', email: 'e@int.test' },
    });
    expect(roles.status).toBe(200);
    const ficha = (await como(s.administrador)(http().get(`/api/consorcios/${consorcioId}`)).expect(200)).body as { maquinas: { id: string }[] };
    maquinaId = `MAQ-${consorcioId}-${ficha.maquinas[0].id}`;
  });

  beforeEach(() => {
    silencio = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    whatsappEnviados = 0;
  });
  afterEach(async () => {
    silencio.mockRestore();
    await app.get(AvisosService).esperarGuardados();
    await limpiar();
    await pool.query('UPDATE usuarios SET activo = true WHERE id = $1', [s.firmante.id]);
  });

  afterAll(async () => {
    await limpiar();
    if (consorcioId) await pool.query('DELETE FROM consorcios WHERE id = $1', [consorcioId]);
    await pool.query('DELETE FROM usuarios WHERE usuario = ANY($1)', [[`${PREFIJO}-rt`, `${PREFIJO}-secretaria`, `${PREFIJO}-admin`, `${PREFIJO}-firmante`, `${PREFIJO}-eca`]]);
    await app.close();
    await pool.end();
  });

  it('criterio 1: al aprobar, el mensaje queda en chat_mensajes, privado de quien aprobó al Firmante, con la etiqueta del edificio y del equipo, y el Firmante lo lee con su sesión', async () => {
    const id = await informar();

    const res = await aprobar(id).expect(201);

    expect(res.body).toMatchObject({ estado: 'Enviado', aprobadoPor: `${PREFIJO}-secretaria` });
    const filas = await filasDelChat(s.secretaria);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ id: res.body.envios[0].mensajeChatId, consorcio_id: consorcioId, edificio_nombre: `Int-test ${PREFIJO} Corrientes 1234`, emisor_id: s.secretaria.id, destinatario_id: s.firmante.id });
    expect(filas[0].maquina_ref).toContain('M1');
    expect(filas[0].contenido).toContain('Calle RF16 1234');
    expect(filas[0].contenido).toMatch(/\/api\/informe-aviso\/[A-Za-z0-9_-]{43}/);
    // El Firmante lo lee por la API del chat, con su sesión y la seguridad por filas
    const hilo = (await como(s.firmante)(http().get(`/api/chat/mensajes?sala=${s.secretaria.id}`)).expect(200)).body as { id: string; edificioNombre: string | null }[];
    expect(hilo.find((m) => m.id === filas[0].id)?.edificioNombre).toBe(`Int-test ${PREFIJO} Corrientes 1234`);
    expect(whatsappEnviados).toBe(0);
  });

  it('un tercero (otro Técnico) no ve el mensaje del aviso: es privado entre quien aprobó y el Firmante', async () => {
    await aprobar(await informar()).expect(201);

    const delTecnico = (await como(s.rt)(http().get(`/api/chat/mensajes?sala=${s.secretaria.id}`)).expect(200)).body as unknown[];
    expect(delTecnico).toEqual([]);
  });

  it('criterio 2: si el usuario del Firmante está dado de baja, el aviso queda «Falló el envío» con el motivo, no se pierde, y al darlo de alta se reintenta sin duplicar', async () => {
    const id = await informar();
    await pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [s.firmante.id]);

    const falla = await aprobar(id).expect(201);

    expect(falla.body.estado).toBe('Falló el envío');
    expect(falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_firmante')).toMatchObject({ ok: false, motivo: 'El Firmante no tiene usuario en el chat.' });
    expect(await filasDelChat(s.secretaria)).toHaveLength(0);
    await app.get(AvisosService).esperarGuardados();
    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    expect((await pool.query('SELECT estado FROM avisos_falla WHERE alerta_id = $1', [id])).rows).toEqual([{ estado: 'Falló el envío' }]); // sigue en la base

    await pool.query('UPDATE usuarios SET activo = true WHERE id = $1', [s.firmante.id]);
    const ok = await aprobar(id, s.administrador).expect(201);

    expect(ok.body.estado).toBe('Enviado');
    expect(ok.body.aprobadoPor).toBe(`${PREFIJO}-secretaria`);
    expect(await filasDelChat(s.secretaria)).toHaveLength(0);
    expect(await filasDelChat(s.administrador)).toHaveLength(1); // salió una sola vez, a nombre de quien reintentó
  });

  it('criterio 4: si el correo falló pero el mensaje del chat ya salió, reintentar el correo no repite el mensaje', async () => {
    const id = await informar();
    const mailer = app.get(Mailer);
    jest.spyOn(mailer, 'habilitado', 'get').mockReturnValue(true);
    const enviar = jest.spyOn(mailer, 'enviar').mockRejectedValue(new Error('SMTP 550 Mailbox unavailable'));
    try {
      const falla = await aprobar(id, s.secretaria, { emailEca: 'rebotado@eca.com.ar' }).expect(201);
      expect(falla.body.estado).toBe('Falló el envío');
      expect(await filasDelChat(s.secretaria)).toHaveLength(1);

      enviar.mockResolvedValue(undefined);
      const reintento = await como(s.secretaria)(http().post(`/api/avisos/${id}/reintentar-email`)).send({ emailEca: 'rebotado@eca.com.ar' }).expect(201);

      expect(reintento.body.estado).toBe('Enviado');
      expect(await filasDelChat(s.secretaria)).toHaveLength(1); // el mensaje del chat NO se reenvió
      expect(reintento.body.envios.filter((e: { canal: string }) => e.canal === 'chat_firmante')).toHaveLength(1);
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('los envíos del aviso se guardan en avisos_falla con el canal del chat y sobreviven a leerlos de nuevo', async () => {
    const id = await informar();
    const aprobado = (await aprobar(id).expect(201)).body;
    await app.get(AvisosService).esperarGuardados();

    await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
    const fila = (await pool.query<{ estado: string; aviso: { envios: { canal: string; mensajeChatId?: string }[] } }>('SELECT estado, aviso FROM avisos_falla WHERE alerta_id = $1', [id])).rows[0];
    expect(fila.estado).toBe('Enviado');
    expect(fila.aviso.envios.find((e) => e.canal === 'chat_firmante')?.mensajeChatId).toBe(aprobado.envios[0].mensajeChatId);
  });
});
