import { INestApplication } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { Rol } from '../src/auth/auth.types';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { fechaHora } from '../src/fechas/formato';
import { createTestApp } from './create-test-app';
import { CanalAbierto, abrirCanal } from './sse-cliente';

// HU-20 RF-07 por HTTP, con roles reales: «Entendido» minimiza el aviso y «Marcar como solucionada» lo saca.
const PASSWORD = 'Clave-Segura-2026';
jest.setTimeout(30_000);

describe('Alertas de falla crítica: entendida y solucionada (HU-20 RF-07)', () => {
  let app: INestApplication;
  let port: number;
  const tokens: Record<string, string> = {};
  const canales: CanalAbierto[] = [];
  const CUENTAS: [string, Rol][] = [['secretaria', 'secretaria'], ['administrador', 'administrador'], ['gonza', 'firmante'], ['otro.firmante', 'firmante'], ['rt1', 'rt_calle'], ['eca1', 'eca']];

  const http = () => request(app.getHttpServer());
  const ingresar = async (usuario: string) => (await http().post('/api/auth/login').send({ usuario, password: PASSWORD })).body.accessToken as string;

  beforeAll(async () => {
    const usuarios = new InMemoryUsuariosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'development' }, undefined, undefined, undefined, { usuarios }));
    await app.listen(0);
    port = (app.getHttpServer().address() as { port: number }).port;
    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const [usuario, rol] of CUENTAS) {
      await usuarios.crear({ usuario, nombre: usuario, rol, passwordHash: hash, eca: rol === 'eca' ? 'ECA-E2E' : null });
      tokens[usuario] = await ingresar(usuario);
    }
  });
  afterAll(async () => {
    canales.forEach((c) => c.cerrar());
    await app?.close();
  });

  const con = (usuario: string) => {
    const post = (id: string, accion: string) => http().post(`/api/fallas-criticas/informes/${id}/${accion}`).set('Authorization', `Bearer ${tokens[usuario]}`);
    return {
      lista: () => http().get('/api/fallas-criticas/informes').set('Authorization', `Bearer ${tokens[usuario]}`),
      entender: (id: string) => post(id, 'entendido'),
      solucionar: (id: string) => post(id, 'solucionar'),
    };
  };
  const enLista = async (usuario: string, id: string) => ((await con(usuario).lista()).body as { informeId: string; entendida?: boolean }[]).find((e) => e.informeId === id);
  const informar = async () =>
    (await http().post('/api/fallas-criticas/informes').set('Authorization', `Bearer ${tokens.rt1}`).send({ maquinaId: 'MAQ-CORRIENTES-M1', inspector: 'rt1', fallasCriticas: ['BOTON_PARE_FALLA'] })).body.informe.id as string;

  it('«Entendido» queda anotado para quien lo apretó, también al volver a entrar, y la falla sigue en la lista de todos', async () => {
    const id = await informar();

    expect((await con('secretaria').entender(id)).body).toEqual({ entendida: true });
    await con('secretaria').entender(id).expect(200);
    tokens.secretaria = await ingresar('secretaria');

    expect(await enLista('secretaria', id)).toMatchObject({ entendida: true });
    for (const otro of ['administrador', 'gonza']) {
      const evento = await enLista(otro, id);
      expect(evento).toBeDefined();
      expect(evento).not.toHaveProperty('entendida');
    }
  });

  it.each(['secretaria', 'administrador'])('%s la marca como solucionada: queda quién y cuándo, sale de todas las listas y figura en el informe', async (quien) => {
    const id = await informar();

    const primera = await con(quien).solucionar(id);
    const segunda = await con('secretaria').solucionar(id);

    expect(primera.status).toBe(200);
    expect(primera.body).toMatchObject({ solucionadaPor: quien, primera: true });
    expect(Date.parse(primera.body.solucionadaEn)).not.toBeNaN();
    expect(segunda.body).toEqual({ solucionadaPor: quien, solucionadaEn: primera.body.solucionadaEn, primera: false });
    for (const usuario of ['secretaria', 'administrador', 'gonza']) expect(await enLista(usuario, id)).toBeUndefined();
    const informe = await http().get(`/api/fallas-criticas/informes/${id}`).expect(200);
    expect(informe.text).toContain(`<dt>Solucionada por</dt><dd>${quien}</dd>`);
    // HU-20 RF-09: la fecha del informe sale como día/mes/año hora:minutos de Buenos Aires, no como el ISO guardado.
    expect(informe.text).toContain(`<dt>Solucionada el</dt><dd>${fechaHora(primera.body.solucionadaEn)}</dd>`);
    expect(informe.text).not.toContain(primera.body.solucionadaEn);
  });

  it('ni el Firmante, ni el RT, ni la ECA la pueden marcar (403); sin sesión 401; la falla sigue sin solucionar', async () => {
    const id = await informar();

    for (const usuario of ['gonza', 'otro.firmante', 'rt1', 'eca1']) expect((await con(usuario).solucionar(id)).status).toBe(403);
    await http().post(`/api/fallas-criticas/informes/${id}/solucionar`).expect(401);

    expect(await enLista('secretaria', id)).toBeDefined();
    expect((await http().get(`/api/fallas-criticas/informes/${id}`)).text).not.toContain('Solucionada por');
  });

  it('«Entendido» de un Firmante de otro edificio, del RT o de la ECA: 403; sin sesión 401; una alerta que no existe: 404', async () => {
    const id = await informar();

    for (const usuario of ['otro.firmante', 'rt1', 'eca1']) expect((await con(usuario).entender(id)).status).toBe(403);
    await http().post(`/api/fallas-criticas/informes/${id}/entendido`).expect(401);
    expect((await con('secretaria').entender('INF-NO-EXISTE')).status).toBe(404);
    expect((await con('secretaria').solucionar('INF-NO-EXISTE')).status).toBe(404);
  });

  it('el canal en tiempo real avisa la solución a quienes ven esa alerta, y no a un Firmante de otro edificio', async () => {
    const id = await informar();
    const [secretaria, firmante, ajeno] = await Promise.all(['secretaria', 'gonza', 'otro.firmante'].map((u) => abrirCanal(port, tokens[u])));
    canales.push(secretaria, firmante, ajeno);
    await new Promise((r) => setTimeout(r, 100));

    await con('administrador').solucionar(id).expect(200);

    for (const canal of [secretaria, firmante]) {
      const [mensaje] = await canal.esperar('falla-solucionada');
      expect(mensaje.data).toMatchObject({ tipo: 'falla-solucionada', informeId: id, solucionadaPor: 'administrador' });
    }
    await new Promise((r) => setTimeout(r, 150));
    expect(ajeno.mensajes.filter((m) => m.event === 'falla-solucionada')).toEqual([]);
  });
});
