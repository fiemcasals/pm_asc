import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Mailer } from '../src/auth/mailer';
import { AvisosService } from '../src/avisos/avisos.service';
import { loadConfig } from '../src/config';
import { DatabaseService } from '../src/database/database.service';
import { runWithRlsContext } from '../src/database/rls-context';
import { loadEnvFileInto } from '../src/env-file';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-11 RF-20): el aviso aprobado le llega a la ECA del edificio por un mensaje privado del chat (a cada usuario suyo), contra
// PostgreSQL de verdad y con la seguridad por filas puesta. Arma un edificio de prueba con su terna y lo borra al terminar.
// Requiere la base levantada con `npm run db:up` y DATABASE_URL (en el .env de la raíz o en el entorno).
loadEnvFileInto(process.env);

const PREFIJO = 'RF20-int';
const DIRECCION = 'Calle RF20 1234, CABA';
const ECA = 'ECA RF20';
type Sesion = { token: string; usuario: string; id: string };
type Clave = 'rt' | 'secretaria' | 'administrador' | 'firmante' | 'eca1' | 'eca2' | 'otraEca';

describe('Aviso de falla crítica por el chat a la ECA contra PostgreSQL real (HU-11 RF-20)', () => {
  let app: INestApplication;
  let pool: Pool;
  const s = {} as Record<Clave, Sesion>;
  let consorcioId = '';
  let maquinaId = '';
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
  const comoAdministrador = () => pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
  /** Los mensajes que hay en la base de quien aprobó a ese destinatario (como administrador de la sesión de la base, sin la seguridad por filas). */
  const filas = async (de: Sesion, a: Sesion) => {
    await comoAdministrador();
    return (await pool.query<{ id: string; contenido: string; edificio_nombre: string | null; maquina_ref: string | null; consorcio_id: string | null }>(
      'SELECT id, contenido, edificio_nombre, maquina_ref, consorcio_id FROM chat_mensajes WHERE emisor_id = $1 AND destinatario_id = $2 ORDER BY creado_en',
      [de.id, a.id],
    )).rows;
  };
  const hiloDe = async (u: Sesion, con: Sesion) => (await como(u)(http().get(`/api/chat/mensajes?sala=${con.id}`)).expect(200)).body as { id: string; contenido: string; edificioNombre: string | null }[];
  const activar = async (activo: boolean, ...usuarios: Sesion[]) => pool.query('UPDATE usuarios SET activo = $1 WHERE id = ANY($2)', [activo, usuarios.map((u) => u.id)]);

  async function limpiar() {
    await comoAdministrador();
    const ids = Object.values(s).map((x) => x.id);
    await pool.query('DELETE FROM chat_lecturas WHERE usuario_id = ANY($1)', [ids]);
    await pool.query('DELETE FROM chat_mensajes WHERE emisor_id = ANY($1) OR destinatario_id = ANY($1)', [ids]);
    if (informes.length) {
      await pool.query('DELETE FROM avisos_falla WHERE alerta_id = ANY($1)', [informes]);
      await pool.query('DELETE FROM whatsapp_envios WHERE alerta_id = ANY($1)', [informes]);
      await pool.query('DELETE FROM informes_falla WHERE id = ANY($1)', [informes]);
      informes.length = 0;
    }
  }

  beforeAll(async () => {
    const config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
    await comoAdministrador();
    await pool.query('DELETE FROM consorcios WHERE nombre LIKE $1', [`Int-test ${PREFIJO}%`]);
    const crear = async (clave: Clave, rol: 'secretaria' | 'administrador' | 'eca' | 'rt_calle' | 'firmante', eca: string | null = null) => {
      s[clave] = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-${clave}`, rol, eca });
    };
    await crear('rt', 'rt_calle');
    await crear('secretaria', 'secretaria');
    await crear('administrador', 'administrador');
    await crear('firmante', 'firmante');
    await crear('eca1', 'eca', ECA);
    await crear('eca2', 'eca', ECA); // dos usuarios en la misma ECA
    await crear('otraEca', 'eca', 'Otra ECA RF20');
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
    app.get(WhatsAppConnectorService).setTransport({ proveedor: 'meta', postMessage: async () => ({ status: 200 }) } as never);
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
      eca: { nombre: ECA, telefono: '11 0000-0002', email: 'e@int.test' },
    });
    expect(roles.status).toBe(200);
    const ficha = (await como(s.administrador)(http().get(`/api/consorcios/${consorcioId}`)).expect(200)).body as { maquinas: { id: string }[] };
    maquinaId = `MAQ-${consorcioId}-${ficha.maquinas[0].id}`;
  });

  beforeEach(() => {
    silencio = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    silencio.mockRestore();
    await app.get(AvisosService).esperarGuardados();
    await limpiar();
    await activar(true, s.firmante, s.eca1, s.eca2);
  });

  afterAll(async () => {
    await limpiar();
    if (consorcioId) await pool.query('DELETE FROM consorcios WHERE id = $1', [consorcioId]);
    await pool.query('DELETE FROM usuarios WHERE usuario LIKE $1', [`${PREFIJO}%`]);
    await app.close();
    await pool.end();
  });

  it('criterio 1: al aprobar, cada usuario de la ECA recibe un mensaje en chat_mensajes, privado de quien aprobó, con la etiqueta del edificio y del equipo, y lo lee con su sesión', async () => {
    const id = await informar();

    const res = await aprobar(id).expect(201);

    expect(res.body).toMatchObject({ estado: 'Enviado', aprobadoPor: `${PREFIJO}-secretaria` });
    expect(res.body.envios.map((e: { canal: string }) => e.canal)).toEqual(['chat_firmante', 'chat_eca', 'chat_eca', 'email_eca']);
    for (const eca of [s.eca1, s.eca2]) {
      const delaBase = await filas(s.secretaria, eca);
      expect(delaBase).toHaveLength(1);
      expect(delaBase[0]).toMatchObject({ consorcio_id: consorcioId, edificio_nombre: `Int-test ${PREFIJO} Corrientes 1234` });
      expect(delaBase[0].maquina_ref).toContain('M1');
      expect(delaBase[0].contenido).toContain('Calle RF20 1234');
      expect(delaBase[0].contenido).toMatch(/\/api\/informe-aviso\/[A-Za-z0-9_-]{43}/);
      // la ECA lo lee por la API del chat, con su sesión y la seguridad por filas de la base
      const hilo = await hiloDe(eca, s.secretaria);
      expect(hilo.find((m) => m.id === delaBase[0].id)?.edificioNombre).toBe(`Int-test ${PREFIJO} Corrientes 1234`);
      expect((await como(eca)(http().get('/api/chat/no-leidos')).expect(200)).body.total).toBe(1);
    }
    expect(await filas(s.secretaria, s.firmante)).toHaveLength(1); // y el Firmante el suyo
  });

  it('el mensaje de un usuario de la ECA no lo ve su compañero de empresa, ni otra ECA, ni un Técnico: es privado entre quien aprobó y ese usuario', async () => {
    await aprobar(await informar()).expect(201);
    const delaEca1 = (await filas(s.secretaria, s.eca1))[0];

    // otra ECA (de otra empresa): no ve nada, ni por la API ni con la conexión de la aplicación
    expect(await hiloDe(s.otraEca, s.secretaria)).toEqual([]);
    expect((await como(s.otraEca)(http().get('/api/chat/no-leidos')).expect(200)).body).toEqual({ total: 0, conversaciones: [] });
    const verComo = (u: Sesion, eca: string) => runWithRlsContext({ eca, rol: 'eca', usuario: u.usuario, esExplicito: true }, () => app.get(DatabaseService).query<{ id: string }>('SELECT id FROM chat_mensajes'));
    expect((await verComo(s.otraEca, 'Otra ECA RF20')).map((m) => m.id)).not.toContain(delaEca1.id);
    // el compañero de la misma ECA ve solo su propio mensaje, no el del otro
    const deEca2 = (await verComo(s.eca2, ECA)).map((m) => m.id);
    expect(deEca2).toContain((await filas(s.secretaria, s.eca2))[0].id);
    expect(deEca2).not.toContain(delaEca1.id);
    // un Técnico tampoco
    expect(await hiloDe(s.rt, s.secretaria)).toEqual([]);
  });

  it('criterio 4: la ECA abre el enlace del mensaje sin contraseña y ve el informe', async () => {
    await aprobar(await informar()).expect(201);
    const enlace = /https?:\/\/\S+\/api\/informe-aviso\/[A-Za-z0-9_-]{43}/.exec((await filas(s.secretaria, s.eca1))[0].contenido)![0];

    const abierto = await http().get(new URL(enlace).pathname).expect(200); // sin Authorization

    expect(abierto.text).toContain('Falla crítica reportada');
    expect(abierto.text).toContain('Pulsador trabado');
  });

  it('criterio 2: si la ECA no tiene usuarios activos, el envío a la ECA queda «Falló el envío» con el motivo, no se pierde, y al darlos de alta se reintenta sin duplicar', async () => {
    const id = await informar();
    await activar(false, s.eca1, s.eca2);

    const falla = await aprobar(id).expect(201);

    expect(falla.body.estado).toBe('Falló el envío');
    expect(falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca')).toMatchObject({ ok: false, motivo: 'La ECA no tiene usuario en el chat.' });
    expect(falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_firmante')).toMatchObject({ ok: true }); // el Firmante lo recibió
    expect(await filas(s.secretaria, s.eca1)).toHaveLength(0);
    expect(await filas(s.secretaria, s.eca2)).toHaveLength(0);
    await app.get(AvisosService).esperarGuardados();
    await comoAdministrador();
    expect((await pool.query('SELECT estado FROM avisos_falla WHERE alerta_id = $1', [id])).rows).toEqual([{ estado: 'Falló el envío' }]); // sigue en la base

    await activar(true, s.eca1, s.eca2);
    const ok = await aprobar(id, s.administrador).expect(201);

    expect(ok.body.estado).toBe('Enviado');
    expect(ok.body.aprobadoPor).toBe(`${PREFIJO}-secretaria`);
    expect(await filas(s.secretaria, s.eca1)).toHaveLength(0);
    expect(await filas(s.administrador, s.eca1)).toHaveLength(1); // salió una sola vez a cada uno, a nombre de quien reintentó
    expect(await filas(s.administrador, s.eca2)).toHaveLength(1);
    expect(await filas(s.secretaria, s.firmante)).toHaveLength(1); // el del Firmante no se repitió
    expect(await filas(s.administrador, s.firmante)).toHaveLength(0);
  });

  it('criterio 3: si el correo falló pero los mensajes del chat ya salieron, reintentar el correo no repite ni el de la ECA ni el del Firmante', async () => {
    const id = await informar();
    const mailer = app.get(Mailer);
    jest.spyOn(mailer, 'habilitado', 'get').mockReturnValue(true);
    const enviar = jest.spyOn(mailer, 'enviar').mockRejectedValue(new Error('SMTP 550 Mailbox unavailable'));
    try {
      const falla = await aprobar(id, s.secretaria, { emailEca: 'rebotado@eca.com.ar' }).expect(201);
      expect(falla.body.estado).toBe('Falló el envío');
      expect(await filas(s.secretaria, s.eca1)).toHaveLength(1);
      expect(await filas(s.secretaria, s.eca2)).toHaveLength(1);

      enviar.mockResolvedValue(undefined);
      const reintento = await como(s.secretaria)(http().post(`/api/avisos/${id}/reintentar-email`)).send({ emailEca: 'rebotado@eca.com.ar' }).expect(201);

      expect(reintento.body.estado).toBe('Enviado');
      expect(await filas(s.secretaria, s.eca1)).toHaveLength(1); // los mensajes del chat NO se reenviaron
      expect(await filas(s.secretaria, s.eca2)).toHaveLength(1);
      expect(await filas(s.secretaria, s.firmante)).toHaveLength(1);
      expect(reintento.body.envios.filter((e: { canal: string }) => e.canal === 'chat_eca')).toHaveLength(2);
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('volver a aprobar un aviso con el correo caído no repite los mensajes del chat', async () => {
    const id = await informar();
    const mailer = app.get(Mailer);
    jest.spyOn(mailer, 'habilitado', 'get').mockReturnValue(true);
    const enviar = jest.spyOn(mailer, 'enviar').mockRejectedValue(new Error('SMTP caído'));
    try {
      await aprobar(id, s.secretaria, { emailEca: 'rebotado@eca.com.ar' }).expect(201);
      enviar.mockResolvedValue(undefined);

      const ok = await aprobar(id, s.administrador, { emailEca: 'rebotado@eca.com.ar' }).expect(201);

      expect(ok.body.estado).toBe('Enviado');
      expect(await filas(s.secretaria, s.eca1)).toHaveLength(1);
      expect(await filas(s.administrador, s.eca1)).toHaveLength(0); // no salió otro, a nombre del que reintentó
      expect(await filas(s.administrador, s.firmante)).toHaveLength(0);
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('los envíos del aviso a la ECA se guardan en avisos_falla con el canal chat_eca y el id de cada mensaje', async () => {
    const id = await informar();
    const aprobado = (await aprobar(id).expect(201)).body;
    await app.get(AvisosService).esperarGuardados();

    await comoAdministrador();
    const fila = (await pool.query<{ estado: string; aviso: { envios: { canal: string; ok: boolean; mensajeChatId?: string }[] } }>('SELECT estado, aviso FROM avisos_falla WHERE alerta_id = $1', [id])).rows[0];
    expect(fila.estado).toBe('Enviado');
    const guardados = fila.aviso.envios.filter((e) => e.canal === 'chat_eca');
    expect(guardados.map((e) => e.mensajeChatId).sort()).toEqual(aprobado.envios.filter((e: { canal: string }) => e.canal === 'chat_eca').map((e: { mensajeChatId: string }) => e.mensajeChatId).sort());
    expect(guardados.every((e) => e.ok)).toBe(true);
  });
});
