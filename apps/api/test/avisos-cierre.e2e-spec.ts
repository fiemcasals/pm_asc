import { INestApplication } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { Rol } from '../src/auth/auth.types';
import { Mailer } from '../src/auth/mailer';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { mensajesDelAvisoALaEca, mensajesDelAvisoAlFirmante, prepararChatDeAvisos } from './avisos-chat-e2e';
import { createTestApp, MailerDePrueba } from './create-test-app';

// HU-20 RF-10 por HTTP, con roles reales: el aviso de una falla solucionada se señala en «Avisos a la ECA» y se puede cerrar sin enviar.
const PASSWORD = 'Clave-Segura-2026';
jest.setTimeout(30_000);

describe('Avisos a la ECA: fallas solucionadas y «Cerrar sin enviar» (HU-20 RF-10)', () => {
  let app: INestApplication;
  let correo: MailerDePrueba;
  let whatsapp: WhatsAppConnectorService;
  let enviadosPorWhatsApp: unknown[];
  let firmanteId: string;
  let ecaId: string;
  let secretariaId: string;
  const usuarios = new InMemoryUsuariosRepository();
  const tokens: Record<string, string> = {};
  const CUENTAS: [string, Rol][] = [['secretaria', 'secretaria'], ['administrador', 'administrador'], ['gonza', 'firmante'], ['rt1', 'rt_calle'], ['eca1', 'eca']];

  beforeAll(async () => {
    ({ app } = await createTestApp({ NODE_ENV: 'development' }, undefined, undefined, undefined, { usuarios }));
    correo = app.get(Mailer) as unknown as MailerDePrueba;
    whatsapp = app.get(WhatsAppConnectorService);
    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const [usuario, rol] of CUENTAS) {
      await usuarios.crear({ usuario, nombre: usuario, rol, passwordHash: hash, eca: rol === 'eca' ? 'ECA-E2E' : null });
      tokens[usuario] = (await request(app.getHttpServer()).post('/api/auth/login').send({ usuario, password: PASSWORD })).body.accessToken;
    }
    const chat = await prepararChatDeAvisos(app);
    firmanteId = chat.id;
    ecaId = chat.eca!.id;
    secretariaId = (await usuarios.buscarPorUsuario('secretaria'))!.id;
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    enviadosPorWhatsApp = [];
    correo.errorAlEnviar = null;
    whatsapp.setTransport({
      postMessage: async (_url, payload) => {
        enviadosPorWhatsApp.push(payload);
        return { status: 200 };
      },
    });
  });

  const http = () => request(app.getHttpServer());
  const como = (usuario: string, r: request.Test) => r.set('Authorization', `Bearer ${tokens[usuario]}`);
  const informar = async () =>
    (await como('rt1', http().post('/api/fallas-criticas/informes')).send({ maquinaId: 'MAQ-CORRIENTES-M1', inspector: 'rt1', fallasCriticas: ['BOTON_PARE_FALLA'] })).body.informe.id as string;
  const solucionar = async (id: string, usuario = 'secretaria') => (await como(usuario, http().post(`/api/fallas-criticas/informes/${id}/solucionar`)).expect(200)).body as { solucionadaPor: string; solucionadaEn: string };
  const aviso = async (id: string) => ((await como('secretaria', http().get('/api/avisos')).expect(200)).body as any[]).find((a) => a.alertaId === id);
  const cerrar = (id: string, usuario = 'secretaria') => como(usuario, http().post(`/api/avisos/${id}/cerrar`));
  const aprobar = (id: string) => como('secretaria', http().post(`/api/avisos/${id}/aprobar`)).send({ emailEca: 'eca@test.com' });
  const mensajesPrivados = async () => ({
    firmante: (await mensajesDelAvisoAlFirmante(app, firmanteId, secretariaId)).length,
    eca: (await mensajesDelAvisoALaEca(app, ecaId, secretariaId)).length,
  });

  it('criterio 1: el aviso de una falla solucionada trae quién y cuándo la solucionó; el de una sin solucionar, nada', async () => {
    const sinSolucionar = await informar();
    const solucionada = await informar();
    const solucion = await solucionar(solucionada);

    expect(await aviso(sinSolucionar)).toMatchObject({ solucionadaPor: null, solucionadaEn: null });
    expect(await aviso(solucionada)).toMatchObject({ solucionadaPor: 'secretaria', solucionadaEn: solucion.solucionadaEn });
    const uno = (await como('secretaria', http().get(`/api/avisos/${solucionada}`)).expect(200)).body;
    expect(uno).toMatchObject({ solucionadaPor: 'secretaria', solucionadaEn: solucion.solucionadaEn });
  });

  it('criterio 1: la solución anotada por el Administrador también aparece en el aviso', async () => {
    const id = await informar();
    await solucionar(id, 'administrador');

    expect(await aviso(id)).toMatchObject({ solucionadaPor: 'administrador' });
  });

  it('criterio 2: marcar la falla como solucionada no envía ni cierra su aviso: sigue pendiente, sin envíos, y se puede aprobar', async () => {
    const id = await informar();
    const antes = await mensajesPrivados();
    const correosAntes = correo.enviados.length;

    await solucionar(id);

    expect(await aviso(id)).toMatchObject({ estado: 'Pendiente de revisión', aprobadoPor: null, envios: [], cerradoPor: null, cerradoEn: null });
    expect(correo.enviados).toHaveLength(correosAntes);
    expect(await mensajesPrivados()).toEqual(antes);

    const aprobado = await aprobar(id);
    expect(aprobado.status).toBe(201);
    expect(aprobado.body).toMatchObject({ estado: 'Enviado', aprobadoPor: 'secretaria', solucionadaPor: 'secretaria' });
  });

  it('criterio 2: un aviso que falló el envío de una falla solucionada conserva «Falló el envío» y se puede reintentar', async () => {
    const id = await informar();
    correo.errorAlEnviar = new Error('sin conexión con el correo');
    expect((await aprobar(id)).body).toMatchObject({ estado: 'Falló el envío' });

    await solucionar(id);
    expect(await aviso(id)).toMatchObject({ estado: 'Falló el envío', solucionadaPor: 'secretaria' });

    correo.errorAlEnviar = null;
    const reintento = await aprobar(id);
    expect(reintento.status).toBe(201);
    expect(reintento.body.estado).toBe('Enviado');
  });

  it('criterio 3: cerrar el aviso de una falla sin solucionar da 409 y no cambia nada', async () => {
    const id = await informar();

    const res = await cerrar(id);

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('todavía no está solucionada');
    expect(await aviso(id)).toMatchObject({ estado: 'Pendiente de revisión', cerradoPor: null, cerradoEn: null });
  });

  it('criterio 3: un aviso ya enviado no se puede cerrar sin enviar', async () => {
    const id = await informar();
    await solucionar(id);
    expect((await aprobar(id)).body.estado).toBe('Enviado');

    const res = await cerrar(id);

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('ya fue enviado');
    expect((await aviso(id)).estado).toBe('Enviado');
  });

  it('criterio 3: mientras el aviso se está enviando no se puede cerrar (409), y el envío termina normalmente', async () => {
    const id = await informar();
    await solucionar(id);
    let soltar!: () => void;
    const compuerta = new Promise<void>((r) => (soltar = r));
    let llego!: () => void;
    const enElCorreo = new Promise<void>((r) => (llego = r));
    const original = correo.enviar.bind(correo);
    correo.enviar = async (...args: Parameters<MailerDePrueba['enviar']>) => {
      llego();
      await compuerta;
      return original(...args);
    };
    try {
      const aprobacion = Promise.resolve(aprobar(id));
      await enElCorreo;

      const cierre = await cerrar(id);

      expect(cierre.status).toBe(409);
      expect(cierre.body.message).toContain('se está enviando');
      soltar();
      const res = await aprobacion;
      expect(res.body).toMatchObject({ estado: 'Enviado', cerradoPor: null });
    } finally {
      soltar();
      correo.enviar = original;
    }
  });

  it('criterio 3: un aviso inexistente da 404', async () => {
    expect((await cerrar('AV-no-existe')).status).toBe(404);
  });

  it('criterio 4: al cerrar queda «Cerrado sin enviar» con quién y cuándo, y la lista lo devuelve filtrado por ese estado', async () => {
    const id = await informar();
    await solucionar(id);

    const res = await cerrar(id, 'administrador');

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ estado: 'Cerrado sin enviar', cerradoPor: 'administrador', aprobadoPor: null, envios: [], solucionadaPor: 'secretaria' });
    expect(Number.isNaN(Date.parse(res.body.cerradoEn))).toBe(false);
    const cerrados = (await como('secretaria', http().get('/api/avisos')).query({ estado: 'Cerrado sin enviar' })).body as { alertaId: string }[];
    expect(cerrados.map((a) => a.alertaId)).toContain(id);
    expect(await aviso(id)).toMatchObject({ estado: 'Cerrado sin enviar', cerradoPor: 'administrador', cerradoEn: res.body.cerradoEn });
  });

  it('criterio 4: cerrar de nuevo devuelve el primer cierre sin cambiar quién ni cuándo', async () => {
    const id = await informar();
    await solucionar(id);
    const primero = (await cerrar(id, 'secretaria')).body;

    const segundo = await cerrar(id, 'administrador');

    expect(segundo.status).toBe(201);
    expect(segundo.body).toMatchObject({ estado: 'Cerrado sin enviar', cerradoPor: 'secretaria', cerradoEn: primero.cerradoEn });
  });

  it('criterio 4: un aviso que falló el envío también se puede cerrar sin enviar', async () => {
    const id = await informar();
    correo.errorAlEnviar = new Error('sin conexión con el correo');
    expect((await aprobar(id)).body.estado).toBe('Falló el envío');
    await solucionar(id);

    const res = await cerrar(id);

    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('Cerrado sin enviar');
  });

  it('criterio 5: un aviso cerrado no se puede aprobar ni reintentar, y no sale ningún mensaje, correo ni WhatsApp', async () => {
    const id = await informar();
    await solucionar(id);
    await cerrar(id);
    const antes = await mensajesPrivados();
    const correosAntes = correo.enviados.length;

    const aprobacion = await aprobar(id);
    const reintento = await como('secretaria', http().post(`/api/avisos/${id}/reintentar-email`)).send({ emailEca: 'eca@test.com' });
    const whatsappDisparado = await como('secretaria', http().post('/api/whatsapp/trigger-alerta-critica')).send({ alertaId: id });

    expect(aprobacion.status).toBe(409);
    expect(aprobacion.body.message).toContain('cerrado sin enviar');
    expect(reintento.status).toBe(409);
    expect(whatsappDisparado.status).toBe(409);
    expect(whatsappDisparado.body.message).toContain('cerrado sin enviar');
    expect(correo.enviados).toHaveLength(correosAntes);
    expect(await mensajesPrivados()).toEqual(antes);
    expect(enviadosPorWhatsApp).toEqual([]);
    expect(whatsapp.getHistorialEnvios(id)).toEqual([]);
    expect(await aviso(id)).toMatchObject({ estado: 'Cerrado sin enviar', aprobadoPor: null, envios: [], enlace: null });
  });

  it('criterio 5: «Descargar PDF Legal» sigue disponible en un aviso cerrado', async () => {
    const id = await informar();
    await solucionar(id);
    await cerrar(id);

    const res = await como('secretaria', http().get(`/api/avisos/${id}/pdf-legal`)).buffer(true).parse((r, cb) => {
      const partes: Buffer[] = [];
      r.on('data', (p: Buffer) => partes.push(p));
      r.on('end', () => cb(null, Buffer.concat(partes)));
    });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('criterio 6: sólo la Secretaría y el Administrador cierran un aviso; los demás roles reciben 403 y sin sesión 401', async () => {
    const id = await informar();
    await solucionar(id);

    for (const usuario of ['rt1', 'gonza', 'eca1']) expect((await cerrar(id, usuario)).status).toBe(403);
    expect((await http().post(`/api/avisos/${id}/cerrar`)).status).toBe(401);
    expect((await aviso(id)).estado).toBe('Pendiente de revisión');
    expect((await cerrar(id, 'secretaria')).status).toBe(201);
  });
});
