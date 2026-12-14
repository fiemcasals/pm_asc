import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool, QueryResultRow } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config';
import { DatabaseService } from '../src/database/database.service';
import { runWithRlsContext } from '../src/database/rls-context';
import { ChatRepository } from '../src/chat/chat.repository';
import { loadEnvFileInto } from '../src/env-file';
import { asegurarUsuarioPrueba } from './test-auth-helper';

// Integración real (HU-19 RF-12): la ECA entra al chat solo en privado, contra PostgreSQL de verdad y con la seguridad por filas puesta. Dos ECA, un edificio
// de cada una con su terna. Requiere la base levantada con `npm run db:up` y DATABASE_URL (en el .env de la raíz o en el entorno).
loadEnvFileInto(process.env);

const PREFIJO = 'RF12-eca';
const ECA_A = 'RF12 ECA A';
const ECA_B = 'RF12 ECA B';
const FOTO = 'data:image/png;base64,iVBORw0KGgo=';
const NO_EXISTE = '00000000-0000-4000-8000-000000000000';

type Sesion = { token: string; usuario: string; id: string };
type Clave = 'secretaria' | 'administrador' | 'rtA' | 'firmanteA' | 'rtB' | 'firmanteB' | 'ecaA' | 'ecaB' | 'ecaSinEmpresa';
type Canal = { id: string; tipo: string; rol?: string; noLeidos?: number };

describe('Chat: la ECA entra solo en privado, contra PostgreSQL real (HU-19 RF-12)', () => {
  let app: INestApplication;
  let pool: Pool;
  let warn: jest.SpyInstance;
  const s = {} as Record<Clave, Sesion>;
  const consorcios: string[] = [];

  const http = () => request(app.getHttpServer());
  const como = (u: Sesion) => (r: request.Test) => r.set('Authorization', `Bearer ${u.token}`);
  const canalesDe = async (u: Sesion): Promise<Canal[]> => (await como(u)(http().get('/api/chat/canales')).expect(200)).body;
  const hilo = async (u: Sesion, con: Sesion): Promise<{ contenido: string }[]> => (await como(u)(http().get(`/api/chat/mensajes?sala=${con.id}`)).expect(200)).body;
  const escribir = (de: Sesion, para: Sesion, cuerpo: object = { contenido: 'hola' }) => como(de)(http().post('/api/chat/mensajes').send({ tipoSala: 'directo', destinatarioId: para.id, ...cuerpo }));
  const alGrupo = (de: Sesion, contenido: string) => como(de)(http().post('/api/chat/mensajes').send({ tipoSala: 'global', contenido }));
  const comoAdministrador = () => pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
  /** Lo que ve la ECA con la conexión de la aplicación (la seguridad por filas de la base, sin pasar por la API). */
  const comoEca = <T>(u: Sesion, eca: string | null, trabajo: () => Promise<T>) => runWithRlsContext({ eca, rol: 'eca', usuario: u.usuario, esExplicito: true }, trabajo);
  const consulta = <T extends QueryResultRow = QueryResultRow>(texto: string, params: unknown[] = []) => app.get(DatabaseService).query<T>(texto, params);

  const crearEdificio = async (etiqueta: 'A' | 'B', rt: Sesion, firmante: Sesion, eca: string) => {
    const c = await como(s.administrador)(http().post('/api/consorcios')).send({
      nombre: `Int-test ${PREFIJO} ${etiqueta}`,
      direccion: `Calle RF12 ${etiqueta} 1234, CABA`,
      administracion: { nombre: 'Admin Int', telefono: '11 0000-0000', email: 'int@test.com' },
      maquinas: [{ referenciaAgc: 'M1', descripcion: 'Derecha' }],
    });
    expect(c.status).toBe(201);
    consorcios.push(c.body.id);
    const roles = await como(s.administrador)(http().put(`/api/consorcios/${c.body.id}/roles`)).send({
      rtCalle: { nombre: rt.usuario, telefono: '11 0000-0000', email: `rt.${etiqueta}@int.test` },
      firmante: { nombre: firmante.usuario, telefono: '11 0000-0001', email: `f.${etiqueta}@int.test` },
      eca: { nombre: eca, telefono: '11 0000-0002', email: `e.${etiqueta}@int.test` },
    });
    expect(roles.status).toBe(200);
  };

  async function limpiar() {
    await comoAdministrador();
    const ids = Object.values(s).map((x) => x.id);
    await pool.query('DELETE FROM chat_lecturas WHERE usuario_id = ANY($1)', [ids]);
    await pool.query('DELETE FROM chat_mensajes WHERE emisor_id = ANY($1) OR destinatario_id = ANY($1)', [ids]);
  }

  beforeAll(async () => {
    const config = loadConfig();
    pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
    await comoAdministrador();
    await pool.query("DELETE FROM consorcios WHERE nombre LIKE $1", [`Int-test ${PREFIJO}%`]);
    const crear = async (clave: Clave, rol: 'secretaria' | 'administrador' | 'eca' | 'rt_calle' | 'firmante', eca: string | null = null) => {
      s[clave] = await asegurarUsuarioPrueba(pool, config, { usuario: `${PREFIJO}-${clave}`, rol, eca });
    };
    await crear('secretaria', 'secretaria');
    await crear('administrador', 'administrador');
    await crear('rtA', 'rt_calle');
    await crear('firmanteA', 'firmante');
    await crear('rtB', 'rt_calle');
    await crear('firmanteB', 'firmante');
    await crear('ecaA', 'eca', ECA_A);
    await crear('ecaB', 'eca', ECA_B);
    await crear('ecaSinEmpresa', 'eca');
    app = await NestFactory.create(AppModule.register(config), { logger: false });
    configureApp(app, config);
    await app.init();
    await crearEdificio('A', s.rtA, s.firmanteA, ECA_A);
    await crearEdificio('B', s.rtB, s.firmanteB, ECA_B);
  });

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    warn.mockRestore();
    await limpiar();
  });

  afterAll(async () => {
    await limpiar();
    if (consorcios.length) await pool.query('DELETE FROM consorcios WHERE id = ANY($1)', [consorcios]);
    await pool.query('DELETE FROM usuarios WHERE usuario LIKE $1', [`${PREFIJO}%`]);
    await app.close();
    await pool.end();
  });

  describe('criterio 1: los contactos de la ECA salen de la terna de sus edificios', () => {
    it('la ECA A tiene a la Secretaría, al Administrador y al Técnico y al Firmante de su edificio, y a ninguna persona de la ECA B', async () => {
      const canales = await canalesDe(s.ecaA);
      const ids = canales.map((c) => c.id);
      expect(ids).toEqual(expect.arrayContaining([s.secretaria.id, s.administrador.id, s.rtA.id, s.firmanteA.id]));
      for (const ajeno of ['ecaB', 'rtB', 'firmanteB', 'ecaA'] as const) expect(ids).not.toContain(s[ajeno].id);
      // y nada más que eso: fuera de la Secretaría y el Administrador, solo la gente de su edificio
      expect(canales.filter((c) => c.rol && !['secretaria', 'administrador'].includes(c.rol)).map((c) => c.id).sort()).toEqual([s.rtA.id, s.firmanteA.id].sort());
      expect(canales.some((c) => c.tipo === 'global' || c.id === 'global')).toBe(false);
    });

    it('la ECA B, lo mismo con su edificio', async () => {
      const ids = (await canalesDe(s.ecaB)).filter((c) => c.rol && !['secretaria', 'administrador'].includes(c.rol)).map((c) => c.id).sort();
      expect(ids).toEqual([s.rtB.id, s.firmanteB.id].sort());
    });

    it('la regla de los contactos es de la consulta y no solo de la seguridad por filas: aun viendo todos los edificios, la ECA A tiene solo a los de su terna', async () => {
      const comoAdmin = <T>(trabajo: () => Promise<T>) => runWithRlsContext({ eca: null, rol: 'administrador', usuario: s.administrador.usuario, esExplicito: true }, trabajo);
      const repo = app.get(ChatRepository);
      const deA = await comoAdmin(() => repo.listarContactos({ id: s.ecaA.id, usuario: s.ecaA.usuario, rol: 'eca', eca: ECA_A }));
      expect(deA.filter((c) => c.rol !== 'secretaria' && c.rol !== 'administrador').map((c) => c.id).sort()).toEqual([s.rtA.id, s.firmanteA.id].sort());
      expect(await comoAdmin(() => repo.esContacto({ id: s.ecaA.id, usuario: s.ecaA.usuario, rol: 'eca', eca: ECA_A }, s.rtB.id))).toBe(false);
      expect(await comoAdmin(() => repo.esContacto({ id: s.ecaA.id, usuario: s.ecaA.usuario, rol: 'eca', eca: ECA_A }, s.firmanteB.id))).toBe(false);
      expect(await comoAdmin(() => repo.esContacto({ id: s.ecaA.id, usuario: s.ecaA.usuario, rol: 'eca', eca: ECA_A }, s.rtA.id))).toBe(true);
    });

    it('un usuario ECA sin empresa no tiene con quién hablar: su lista viene vacía y no puede escribirle ni a la Secretaría', async () => {
      expect(await canalesDe(s.ecaSinEmpresa)).toEqual([]);
      await escribir(s.ecaSinEmpresa, s.secretaria).expect(400);
    });

    it('un Técnico o un Firmante de la terna que se da de baja deja de ser contacto', async () => {
      await comoAdministrador();
      await pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [s.rtA.id]);
      try {
        expect((await canalesDe(s.ecaA)).some((c) => c.id === s.rtA.id)).toBe(false);
      } finally {
        await pool.query('UPDATE usuarios SET activo = true WHERE id = $1', [s.rtA.id]);
      }
    });
  });

  describe('criterio 2: el grupo general', () => {
    it('la ECA recibe 403 al leerlo o escribirle, y no ve ni un mensaje del grupo', async () => {
      await alGrupo(s.rtA, 'mensaje solo del equipo interno').expect(201);
      await como(s.ecaA)(http().get('/api/chat/mensajes?sala=global')).expect(403);
      await como(s.ecaA)(http().get('/api/chat/mensajes')).expect(403);
      await como(s.ecaA)(http().post('/api/chat/mensajes').send({ tipoSala: 'global', contenido: 'no entra' })).expect(403);
      expect((await como(s.ecaA)(http().get('/api/chat/no-leidos')).expect(200)).body).toEqual({ total: 0, conversaciones: [] });
      // el equipo interno sí lo ve (la base de pruebas puede traer otros mensajes del grupo: se miran los propios)
      const delGrupo = (await como(s.firmanteA)(http().get('/api/chat/mensajes?sala=global')).expect(200)).body as { contenido: string }[];
      expect(delGrupo.map((m) => m.contenido)).toContain('mensaje solo del equipo interno');
    });
  });

  describe('criterio 3: la conversación privada anda en los dos sentidos', () => {
    it('la ECA le escribe a su Firmante, él le responde, cada uno lo lee con su sesión y quedan los no leídos', async () => {
      await escribir(s.ecaA, s.firmanteA, { contenido: 'Hay un ascensor parado: https://ejemplo.test/informe/9', adjuntoUrl: FOTO }).expect(201);
      expect((await canalesDe(s.firmanteA)).find((c) => c.id === s.ecaA.id)).toMatchObject({ rol: 'eca', noLeidos: 1 });
      expect((await hilo(s.firmanteA, s.ecaA)).map((m) => m.contenido)).toEqual(['Hay un ascensor parado: https://ejemplo.test/informe/9']);

      await escribir(s.firmanteA, s.ecaA, { contenido: 'Gracias, voy para allá' }).expect(201);
      expect((await hilo(s.ecaA, s.firmanteA)).map((m) => m.contenido)).toEqual(['Hay un ascensor parado: https://ejemplo.test/informe/9', 'Gracias, voy para allá']);
      const resumen = (await como(s.ecaA)(http().get('/api/chat/no-leidos')).expect(200)).body;
      expect(resumen.total).toBe(1);
      expect(resumen.conversaciones[0]).toMatchObject({ sala: s.firmanteA.id, noLeidos: 1 });
    });

    it('marcar leída una conversación privada anda para la ECA (su lectura queda en la base)', async () => {
      const m = (await escribir(s.rtA, s.ecaA, { contenido: 'Pasamos mañana' }).expect(201)).body as { id: string };
      expect((await como(s.ecaA)(http().get('/api/chat/no-leidos')).expect(200)).body.total).toBe(1);
      const leida = await como(s.ecaA)(http().post('/api/chat/lecturas').send({ sala: s.rtA.id, hasta: m.id })).expect(200);
      expect(leida.body).toEqual({ sala: s.rtA.id, noLeidos: 0, total: 0 });
      await comoAdministrador();
      expect((await pool.query('SELECT leido_id FROM chat_lecturas WHERE usuario_id = $1 AND sala = $2', [s.ecaA.id, s.rtA.id])).rows).toEqual([{ leido_id: m.id }]);
    });

    it('escribirle a alguien que no es su contacto es 400 con el motivo y no queda nada guardado', async () => {
      for (const ajeno of ['firmanteB', 'rtB', 'ecaB'] as const) {
        const res = await escribir(s.ecaA, s[ajeno]).expect(400);
        expect(res.body.message).toMatch(/no es un contacto del chat/);
      }
      await escribir(s.ecaA, { ...s.firmanteA, id: NO_EXISTE }).expect(400);
      await comoAdministrador();
      expect((await pool.query('SELECT count(*)::int AS n FROM chat_mensajes WHERE emisor_id = $1', [s.ecaA.id])).rows[0].n).toBe(0);
    });
  });

  describe('criterio 4: los demás ven a la ECA de sus edificios', () => {
    it('cada Técnico y Firmante ve a la ECA de su terna y no a la otra; la Secretaría y el Administrador, a las dos', async () => {
      for (const [quien, suya, ajena] of [[s.rtA, s.ecaA, s.ecaB], [s.firmanteA, s.ecaA, s.ecaB], [s.rtB, s.ecaB, s.ecaA], [s.firmanteB, s.ecaB, s.ecaA]] as const) {
        const ids = (await canalesDe(quien)).map((c) => c.id);
        expect(ids).toContain(suya.id);
        expect(ids).not.toContain(ajena.id);
      }
      for (const quien of [s.secretaria, s.administrador]) {
        expect((await canalesDe(quien)).map((c) => c.id)).toEqual(expect.arrayContaining([s.ecaA.id, s.ecaB.id]));
      }
    });

    it('le escriben en privado a la ECA de sus edificios y a la de otro edificio, no', async () => {
      await escribir(s.rtA, s.ecaA, { contenido: 'ECA, ¿cuándo pasan?' }).expect(201);
      await escribir(s.secretaria, s.ecaB, { contenido: 'ECA, un aviso' }).expect(201);
      await escribir(s.rtA, s.ecaB, { contenido: 'no es mi ECA' }).expect(400);
      await escribir(s.firmanteB, s.ecaA, { contenido: 'tampoco' }).expect(400);
    });
  });

  describe('criterio 5: la foto de un privado con una ECA', () => {
    it('solo los dos participantes la ven; otra ECA o un Firmante ajeno reciben 404 y sin sesión 401', async () => {
      const m = (await escribir(s.ecaA, s.firmanteA, { contenido: '', adjuntoUrl: FOTO }).expect(201)).body as { adjuntoUrl: string };
      const pedir = (u?: Sesion) => {
        const r = http().get(m.adjuntoUrl);
        return u ? como(u)(r) : r;
      };
      await pedir(s.ecaA).expect(200).expect('Content-Type', /image\/png/);
      await pedir(s.firmanteA).expect(200);
      for (const tercero of [s.ecaB, s.firmanteB, s.rtA, s.secretaria]) await pedir(tercero).expect(404);
      await pedir().expect(401);
    });

    it('la foto del grupo tampoco es de la ECA (404)', async () => {
      const m = (await como(s.rtA)(http().post('/api/chat/mensajes').send({ tipoSala: 'global', contenido: '', adjuntoUrl: FOTO })).expect(201)).body as { adjuntoUrl: string };
      await como(s.ecaA)(http().get(m.adjuntoUrl)).expect(404);
      await como(s.firmanteB)(http().get(m.adjuntoUrl)).expect(200);
    });
  });

  describe('criterio 6: la seguridad por filas de la base, con la conexión de la aplicación', () => {
    const sembrar = async () => {
      await alGrupo(s.rtA, 'grupo').expect(201);
      await escribir(s.ecaA, s.firmanteA, { contenido: 'A → su Firmante' }).expect(201);
      await escribir(s.firmanteA, s.ecaA, { contenido: 'su Firmante → A' }).expect(201);
      await escribir(s.ecaB, s.firmanteB, { contenido: 'B → su Firmante' }).expect(201);
      await escribir(s.rtA, s.secretaria, { contenido: 'RT → Secretaría' }).expect(201);
    };

    it('una ECA ve solo los mensajes donde es emisora o destinataria y ninguno del grupo general; dos ECA no se ven entre sí', async () => {
      await sembrar();
      const verComo = (u: Sesion, eca: string) => comoEca(u, eca, () => consulta<{ contenido: string; tipo_sala: string }>('SELECT contenido, tipo_sala FROM chat_mensajes ORDER BY creado_en'));
      const deA = await verComo(s.ecaA, ECA_A);
      expect(deA.map((m) => m.contenido)).toEqual(['A → su Firmante', 'su Firmante → A']);
      expect(deA.every((m) => m.tipo_sala === 'directo')).toBe(true);
      expect((await verComo(s.ecaB, ECA_B)).map((m) => m.contenido)).toEqual(['B → su Firmante']);
    });

    it('una ECA sin usuario en la sesión no ve nada, y un mensaje «del grupo» que la nombra como destinataria tampoco se le muestra', async () => {
      await sembrar();
      expect(await comoEca(s.ecaA, ECA_A, () => consulta('SELECT 1 FROM chat_mensajes WHERE tipo_sala = $1', ['global']))).toEqual([]);
      const sinUsuario = await runWithRlsContext({ eca: ECA_A, rol: 'eca', usuario: null, esExplicito: true }, () => consulta('SELECT 1 FROM chat_mensajes'));
      expect(sinUsuario).toEqual([]);
      // un mensaje de tipo «global» que por error o por mano ajena nombra a la ECA como destinataria: sigue siendo del grupo, no se le muestra
      await comoAdministrador();
      await pool.query("INSERT INTO chat_mensajes (emisor_id, destinatario_id, tipo_sala, contenido) VALUES ($1, $2, 'global', 'grupo con destinatario')", [s.rtA.id, s.ecaA.id]);
      expect(await comoEca(s.ecaA, ECA_A, () => consulta('SELECT 1 FROM chat_mensajes WHERE contenido = $1', ['grupo con destinatario']))).toEqual([]);
    });

    it('una ECA solo escribe como ella misma, en un privado y a un contacto suyo; lo demás lo rechaza la base', async () => {
      const insertar = (emisor: Sesion, destinatario: Sesion | null, sala: string) =>
        consulta('INSERT INTO chat_mensajes (emisor_id, destinatario_id, tipo_sala, contenido) VALUES ($1, $2, $3, $4)', [emisor.id, destinatario?.id ?? null, sala, 'x']);
      await expect(comoEca(s.ecaA, ECA_A, () => insertar(s.ecaA, s.firmanteB, 'directo'))).rejects.toThrow(/row-level security/);
      await expect(comoEca(s.ecaA, ECA_A, () => insertar(s.ecaA, s.ecaB, 'directo'))).rejects.toThrow(/row-level security/);
      await expect(comoEca(s.ecaA, ECA_A, () => insertar(s.rtA, s.firmanteA, 'directo'))).rejects.toThrow(/row-level security/); // a nombre de otro
      await expect(comoEca(s.ecaA, ECA_A, () => insertar(s.ecaA, null, 'global'))).rejects.toThrow(/row-level security/); // en el grupo
      await expect(comoEca(s.ecaA, ECA_A, () => insertar(s.ecaA, s.firmanteA, 'global'))).rejects.toThrow(/row-level security/); // en el grupo, aunque nombre a un contacto suyo
      await comoEca(s.ecaA, ECA_A, () => insertar(s.ecaA, s.firmanteA, 'directo')); // a su Firmante: sí
      await comoEca(s.ecaA, ECA_A, () => insertar(s.ecaA, s.secretaria, 'directo')); // a la Secretaría: sí
      await comoAdministrador();
      expect((await pool.query('SELECT count(*)::int AS n FROM chat_mensajes WHERE emisor_id = $1', [s.ecaA.id])).rows[0].n).toBe(2);
    });

    it('una ECA solo lleva su propia lectura y solo de privados', async () => {
      const m = (await escribir(s.rtA, s.ecaA, { contenido: 'hola' }).expect(201)).body as { id: string };
      const leer = (quien: Sesion, sala: string, eca = ECA_A) =>
        comoEca(s.ecaA, eca, () => consulta('INSERT INTO chat_lecturas (usuario_id, sala, leido_en, leido_id) VALUES ($1, $2, now(), $3)', [quien.id, sala, m.id]));
      await expect(leer(s.ecaB, s.rtA.id)).rejects.toThrow(/row-level security/); // la lectura de otra persona
      await expect(leer(s.ecaA, 'global')).rejects.toThrow(/row-level security/); // el grupo no es suyo
      await leer(s.ecaA, s.rtA.id); // la suya, de un privado
    });
  });
});
