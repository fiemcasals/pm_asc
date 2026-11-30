import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { ChatRepository, InMemoryChatRepository } from '../src/chat/chat.repository';
import { ContactoChat } from '../src/chat/chat.types';
import { createTestApp } from './create-test-app';
import { bearer, crearSesiones, ECA_MAICON, ECA_PORTENA, NombreSesion, PASSWORD_E2E, USUARIO_DE } from './sesiones-e2e';

// HU-19 RF-12 — por la API real (sesiones de verdad, sin atajos): la ECA entra al chat solo en privado. Dos ECA, un edificio de cada una:
//   edificio A (Conservación Porteña): Técnico «rt.e2e» y Firmante «gonza»;   edificio B (MAICON Mantenimiento): Técnico «rt.otro@e2e» y Firmante «otro.firmante@e2e».
const FOTO = 'data:image/png;base64,iVBORw0KGgo=';
const RT_B = 'rt.otro@e2e';
type Clave = NombreSesion | 'rtB';

describe('Chat: la ECA entra solo en privado, por la API con roles reales (HU-19 RF-12)', () => {
  let app: INestApplication;
  let tokens: Record<Clave, string>;
  const id = {} as Record<Clave, string>;

  const claves: { clave: Clave; usuario: string; rol: ContactoChat['rol']; eca?: string }[] = [
    { clave: 'secretaria', usuario: USUARIO_DE.secretaria, rol: 'secretaria' },
    { clave: 'administrador', usuario: USUARIO_DE.administrador, rol: 'administrador' },
    { clave: 'rt_calle', usuario: USUARIO_DE.rt_calle, rol: 'rt_calle' },
    { clave: 'firmante', usuario: USUARIO_DE.firmante, rol: 'firmante' },
    { clave: 'rtB', usuario: RT_B, rol: 'rt_calle' },
    { clave: 'firmanteOtro', usuario: USUARIO_DE.firmanteOtro, rol: 'firmante' },
    { clave: 'ecaPortena', usuario: USUARIO_DE.ecaPortena, rol: 'eca', eca: ECA_PORTENA },
    { clave: 'ecaMaicon', usuario: USUARIO_DE.ecaMaicon, rol: 'eca', eca: ECA_MAICON },
  ];

  beforeEach(async () => {
    const usuarios = new InMemoryUsuariosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'test' }, undefined, undefined, undefined, { usuarios }));
    tokens = (await crearSesiones(app, usuarios)) as Record<Clave, string>;
    // El Técnico del edificio B: un RT más, con su propia sesión
    await usuarios.crear({ usuario: RT_B, nombre: RT_B, rol: 'rt_calle', passwordHash: (await usuarios.buscarPorUsuario(USUARIO_DE.rt_calle))!.passwordHash, eca: null });
    const login = await request(app.getHttpServer()).post('/api/auth/login').send({ usuario: RT_B, password: PASSWORD_E2E }).expect(200);
    tokens.rtB = login.body.accessToken;
    for (const c of claves) {
      const res = await request(app.getHttpServer()).post('/api/auth/login').send({ usuario: c.usuario, password: PASSWORD_E2E });
      id[c.clave] = res.body.usuario.id;
    }
    const chat = app.get(ChatRepository) as InMemoryChatRepository;
    chat.setContactos(claves.map((c) => ({ id: id[c.clave], usuario: c.usuario, nombre: c.usuario, rol: c.rol, ...(c.eca ? { eca: c.eca } : {}) })));
    chat.setTernas([
      { rtUsuario: USUARIO_DE.rt_calle, firmanteUsuario: USUARIO_DE.firmante, eca: ECA_PORTENA },
      { rtUsuario: RT_B, firmanteUsuario: USUARIO_DE.firmanteOtro, eca: ECA_MAICON },
    ]);
  });

  afterEach(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const como = (clave: Clave) => ({ Authorization: bearer(tokens[clave]) });
  const canalesDe = async (clave: Clave): Promise<{ id: string; tipo: string; rol?: string; noLeidos?: number }[]> => (await http().get('/api/chat/canales').set(como(clave)).expect(200)).body;
  const idsDirectosDe = async (clave: Clave): Promise<string[]> => (await canalesDe(clave)).filter((c) => c.tipo === 'directo').map((c) => c.id).sort();
  const ids = (...claves: Clave[]): string[] => claves.map((c) => id[c]).sort();
  const escribir = (de: Clave, para: Clave, cuerpo: object = {}) => http().post('/api/chat/mensajes').set(como(de)).send({ tipoSala: 'directo', destinatarioId: id[para], ...cuerpo });
  const hilo = async (quien: Clave, con: Clave): Promise<{ contenido: string }[]> => (await http().get(`/api/chat/mensajes?sala=${id[con]}`).set(como(quien)).expect(200)).body;
  const pedirFoto = (ruta: string, quien?: Clave) => {
    const r = http().get(ruta).buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (c: Buffer) => partes.push(c));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    });
    return quien ? r.set(como(quien)) : r;
  };

  it('criterio 1: la ECA recibe a la Secretaría, al Administrador y al Técnico y al Firmante de los edificios de su empresa, y a nadie más', async () => {
    expect(await idsDirectosDe('ecaPortena')).toEqual(ids('secretaria', 'administrador', 'rt_calle', 'firmante'));
    expect(await idsDirectosDe('ecaMaicon')).toEqual(ids('secretaria', 'administrador', 'rtB', 'firmanteOtro'));
  });

  it('criterio 1: la lista de la ECA no trae el grupo general, ni a la otra ECA, ni a la gente de otro edificio', async () => {
    const canales = await canalesDe('ecaPortena');
    expect(canales.some((c) => c.id === 'global' || c.tipo === 'global')).toBe(false);
    for (const ajeno of ['ecaMaicon', 'rtB', 'firmanteOtro'] as const) expect(canales.some((c) => c.id === id[ajeno])).toBe(false);
  });

  describe('criterio 2: el grupo general responde 403', () => {
    it('leerlo, con o sin decir «global», y escribirle', async () => {
      await http().get('/api/chat/mensajes?sala=global').set(como('ecaPortena')).expect(403);
      await http().get('/api/chat/mensajes').set(como('ecaPortena')).expect(403);
      await http().post('/api/chat/mensajes').set(como('ecaPortena')).send({ tipoSala: 'global', contenido: 'a todos' }).expect(403);
      await http().post('/api/chat/lecturas').set(como('ecaPortena')).send({ sala: 'global', hasta: '00000000-0000-4000-8000-000000000000' }).expect(403);
    });

    it('no ve ni un mensaje del grupo, y lo que se escribe ahí no le cuenta como no leído', async () => {
      const enGrupo = await http().post('/api/chat/mensajes').set(como('rt_calle')).send({ tipoSala: 'global', contenido: 'solo para el equipo' }).expect(201);
      const cuerpo = JSON.stringify([(await http().get('/api/chat/canales').set(como('ecaPortena')).expect(200)).body, (await http().get('/api/chat/no-leidos').set(como('ecaPortena')).expect(200)).body]);
      expect(cuerpo).not.toContain('solo para el equipo');
      expect((await http().get('/api/chat/no-leidos').set(como('ecaPortena')).expect(200)).body).toEqual({ total: 0, conversaciones: [] });
      await http().get(`/api/chat/mensajes/${enGrupo.body.id}/foto`).set(como('ecaPortena')).expect(404);
    });
  });

  describe('criterio 3: la conversación privada', () => {
    it('anda en los dos sentidos, con texto, enlace y foto, y cuenta no leídos y avisos como los demás', async () => {
      const foto = await escribir('ecaPortena', 'firmante', { contenido: 'Ver https://ejemplo.test/informe/7', adjuntoUrl: FOTO }).expect(201);
      expect(foto.body).toMatchObject({ destinatarioId: id.firmante, emisorId: id.ecaPortena, adjuntoUrl: `/api/chat/mensajes/${foto.body.id}/foto` });

      // el Firmante lo ve como una conversación con la ECA, con un mensaje sin leer y con aviso
      expect((await canalesDe('firmante')).find((c) => c.id === id.ecaPortena)).toMatchObject({ rol: 'eca', noLeidos: 1 });
      const resumen = (await http().get('/api/chat/no-leidos').set(como('firmante')).expect(200)).body;
      expect(resumen.total).toBe(1);
      expect(resumen.conversaciones[0]).toMatchObject({ sala: id.ecaPortena, noLeidos: 1 });
      expect((await hilo('firmante', 'ecaPortena')).map((m) => m.contenido)).toEqual(['Ver https://ejemplo.test/informe/7']);

      // y le responde
      await escribir('firmante', 'ecaPortena', { contenido: 'Recibido, gracias' }).expect(201);
      expect((await hilo('ecaPortena', 'firmante')).map((m) => m.contenido)).toEqual(['Ver https://ejemplo.test/informe/7', 'Recibido, gracias']);
      const aviso = (await http().get('/api/chat/no-leidos').set(como('ecaPortena')).expect(200)).body;
      expect(aviso.total).toBe(1);
      const ultimo = ((await http().get(`/api/chat/mensajes?sala=${id.firmante}`).set(como('ecaPortena')).expect(200)).body as { id: string }[]).pop()!;
      const leida = await http().post('/api/chat/lecturas').set(como('ecaPortena')).send({ sala: id.firmante, hasta: ultimo.id }).expect(200);
      expect(leida.body).toEqual({ sala: id.firmante, noLeidos: 0, total: 0 });
    });

    it('escribirle a alguien que no es su contacto es 400 con el motivo y no se guarda nada', async () => {
      for (const ajeno of ['firmanteOtro', 'rtB', 'ecaMaicon'] as const) {
        const res = await escribir('ecaPortena', ajeno, { contenido: 'hola' }).expect(400);
        expect(res.body.message).toMatch(/no es un contacto del chat/);
        expect(await hilo('ecaPortena', ajeno)).toEqual([]);
        expect(await hilo(ajeno, 'ecaPortena')).toEqual([]);
      }
    });
  });

  describe('criterio 4: los demás ven a las ECA de sus edificios', () => {
    it('el Técnico y el Firmante del edificio A ven a la ECA del A y no a la del B (y al revés)', async () => {
      for (const quien of ['rt_calle', 'firmante'] as const) {
        const directos = await idsDirectosDe(quien);
        expect(directos).toContain(id.ecaPortena);
        expect(directos).not.toContain(id.ecaMaicon);
      }
      for (const quien of ['rtB', 'firmanteOtro'] as const) {
        const directos = await idsDirectosDe(quien);
        expect(directos).toContain(id.ecaMaicon);
        expect(directos).not.toContain(id.ecaPortena);
      }
    });

    it('el canal de cada ECA trae el nombre de su empresa, para que la pantalla la rotule «ECA · empresa» (HU-19 RF-13)', async () => {
      for (const quien of ['rt_calle', 'secretaria'] as const) {
        const canales = (await http().get('/api/chat/canales').set(como(quien)).expect(200)).body as { id: string; rol?: string; eca?: string }[];
        expect(canales.find((c) => c.id === id.ecaPortena)).toMatchObject({ rol: 'eca', eca: ECA_PORTENA });
        expect(canales.find((c) => c.id === id.firmante || c.id === id.administrador)).not.toHaveProperty('eca');
      }
      expect((await canalesDe('secretaria')).find((c) => c.id === id.ecaMaicon)).toMatchObject({ eca: ECA_MAICON });
    });

    it('la Secretaría y el Administrador ven a las dos', async () => {
      for (const quien of ['secretaria', 'administrador'] as const) {
        expect(await idsDirectosDe(quien)).toEqual(expect.arrayContaining(ids('ecaPortena', 'ecaMaicon')));
      }
    });

    it('le escriben en privado a la ECA de sus edificios (la Secretaría, a cualquiera) y a la de otro edificio, no', async () => {
      await escribir('rt_calle', 'ecaPortena', { contenido: 'ECA, ¿cuándo pasan?' }).expect(201);
      await escribir('secretaria', 'ecaMaicon', { contenido: 'ECA, un aviso' }).expect(201);
      await escribir('administrador', 'ecaPortena', { contenido: 'ECA, otro aviso' }).expect(201);
      await escribir('rt_calle', 'ecaMaicon', { contenido: 'no es mi ECA' }).expect(400);
      await escribir('firmanteOtro', 'ecaPortena', { contenido: 'tampoco' }).expect(400);
      expect((await hilo('ecaPortena', 'rt_calle')).map((m) => m.contenido)).toEqual(['ECA, ¿cuándo pasan?']);
      expect(await hilo('ecaMaicon', 'rt_calle')).toEqual([]);
    });
  });

  describe('criterio 5: la foto de un privado con una ECA', () => {
    it('la piden los dos participantes y reciben la imagen; un tercero recibe 404 y sin sesión 401', async () => {
      const m = (await escribir('ecaPortena', 'firmante', { contenido: '', adjuntoUrl: FOTO }).expect(201)).body as { adjuntoUrl: string };
      for (const participante of ['ecaPortena', 'firmante'] as const) {
        const res = await pedirFoto(m.adjuntoUrl, participante).expect(200);
        expect(res.headers['content-type']).toMatch(/image\/png/);
        expect(res.headers['cache-control']).toContain('private');
      }
      for (const tercero of ['ecaMaicon', 'firmanteOtro', 'rt_calle', 'secretaria'] as const) await pedirFoto(m.adjuntoUrl, tercero).expect(404);
      await pedirFoto(m.adjuntoUrl).expect(401);
    });
  });
});
