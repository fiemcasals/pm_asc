import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Mailer } from '../src/auth/mailer';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { ChatRepository, InMemoryChatRepository } from '../src/chat/chat.repository';
import { MensajeChat } from '../src/chat/chat.types';
import { VENCIMIENTO_ENLACE_MS } from '../src/avisos/avisos.types';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { enlaceDelAviso, prepararChatDeAvisos } from './avisos-chat-e2e';
import { createTestApp, InMemoryConsorciosRepository, MailerDePrueba } from './create-test-app';
import { bearer, crearSesiones, NombreSesion, USUARIO_DE } from './sesiones-e2e';

// HU-11 RF-16 por HTTP, con roles reales: la Secretaría aprueba el aviso y el Firmante lo lee en su chat, con su propia sesión.
const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('Aviso de falla crítica por el chat al Firmante, por HTTP (HU-11 RF-16)', () => {
  let app: INestApplication;
  let sesiones: Record<NombreSesion, string>;
  let correo: MailerDePrueba;
  let consorcios: InMemoryConsorciosRepository;
  let usuarios: InMemoryUsuariosRepository;
  let firmanteId: string;
  let secretariaId: string;
  let edificio: { id: string; nombre: string };
  let whatsappEnviados: number;

  beforeAll(async () => {
    consorcios = new InMemoryConsorciosRepository();
    usuarios = new InMemoryUsuariosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'development' }, undefined, consorcios, undefined, { usuarios }));
    correo = app.get(Mailer) as unknown as MailerDePrueba;
    sesiones = await crearSesiones(app, usuarios);
    firmanteId = (await prepararChatDeAvisos(app)).id; // «gonza» es el Firmante de MAQ-CORRIENTES-M1
    secretariaId = (await usuarios.buscarPorUsuario(USUARIO_DE.secretaria))!.id;
    // El edificio del equipo, con la dirección que lleva el aviso, para que el mensaje salga con su etiqueta
    const c = await consorcios.crear({
      nombre: 'Consorcio Corrientes 1234',
      direccion: 'Av. Corrientes 1234, CABA',
      administracion: { nombre: null, telefono: null, email: null },
      encargado: { nombre: null, telefono: null },
      pisos: ['PB', '1'],
      ubicacion: null,
      maquinas: [{ referenciaAgc: 'M1', descripcion: 'Principal', tipo: 'traccion', salaCompartidaId: null }],
    });
    edificio = { id: c.id, nombre: c.nombre };
    (app.get(ChatRepository) as InMemoryChatRepository).setConsorcios({ [c.id]: c.nombre });
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  beforeEach(() => {
    correo.enviados.length = 0;
    correo.errorAlEnviar = null;
    correo.habilitado = true;
    whatsappEnviados = 0;
    app.get(WhatsAppConnectorService).setTransport({ postMessage: async () => { whatsappEnviados += 1; return { status: 200 }; } });
  });

  const http = () => request(app.getHttpServer());
  const informar = async () =>
    (await http().post('/api/fallas-criticas/informes').set('Authorization', bearer(sesiones.rt_calle)).send({ maquinaId: 'MAQ-CORRIENTES-M1', inspector: 'rt.e2e', fallasCriticas: ['BOTON_PARE_FALLA'], observaciones: 'Pulsador trabado', fotografias: [PNG_1X1] }).expect(201)).body.informe.id as string;
  const aprobar = (id: string, quien: NombreSesion = 'secretaria', cuerpo: object = {}) => http().post(`/api/avisos/${id}/aprobar`).set('Authorization', bearer(sesiones[quien])).send(cuerpo);
  /** Lo que el Firmante ve en su conversación privada con quien aprobó, leído por la API con su propia sesión. */
  const delFirmante = async (conQuien = secretariaId): Promise<MensajeChat[]> => (await http().get(`/api/chat/mensajes?sala=${conQuien}`).set('Authorization', bearer(sesiones.firmante)).expect(200)).body;
  const deEsteAviso = (mensajes: MensajeChat[], enlace: string) => mensajes.filter((m) => m.contenido.includes(enlace));

  it('criterio 1: la Secretaría aprueba y el Firmante recibe en su chat un mensaje privado de ella, con la etiqueta del edificio y del equipo, la falla y el enlace', async () => {
    const id = await informar();

    const res = await aprobar(id).expect(201);

    expect(res.body).toMatchObject({ estado: 'Enviado', aprobadoPor: USUARIO_DE.secretaria });
    expect(res.body.envios.map((e: { canal: string }) => e.canal)).toEqual(['chat_firmante', 'chat_eca', 'email_eca']); // HU-11 RF-20: la ECA también lo recibe por el chat (ver avisos-chat-eca.e2e-spec.ts)
    const mensajes = await delFirmante();
    const m = mensajes.find((x) => x.id === res.body.envios[0].mensajeChatId)!;
    expect(m).toBeDefined();
    expect(m).toMatchObject({ emisorId: secretariaId, destinatarioId: firmanteId, tipoSala: 'directo', consorcioId: edificio.id, edificioNombre: edificio.nombre });
    expect(m.maquinaRef).toContain('M1'); // la etiqueta del equipo
    expect(m.contenido).toContain('Av. Corrientes 1234');
    expect(m.contenido).toMatch(/PARE/);
    expect(enlaceDelAviso(m.contenido)).toBeTruthy();
    expect(whatsappEnviados).toBe(0); // ningún WhatsApp
  });

  it('el mensaje le aparece al Firmante como una conversación con quien aprobó y suma un mensaje sin leer', async () => {
    const antes = (await http().get('/api/chat/no-leidos').set('Authorization', bearer(sesiones.firmante)).expect(200)).body.total as number;

    await aprobar(await informar()).expect(201);

    const despues = (await http().get('/api/chat/no-leidos').set('Authorization', bearer(sesiones.firmante)).expect(200)).body.total as number;
    expect(despues).toBe(antes + 1);
    const canales = (await http().get('/api/chat/canales').set('Authorization', bearer(sesiones.firmante)).expect(200)).body as { id: string; ultimoMensaje: string | null }[];
    expect(canales.find((c) => c.id === secretariaId)?.ultimoMensaje).toContain('Falla crítica');
  });

  it('criterio 5: el Firmante abre el enlace del mensaje sin contraseña y ve el informe con la foto; a los 7 días vence', async () => {
    const id = await informar();
    const res = await aprobar(id).expect(201);
    const enlace = enlaceDelAviso((await delFirmante()).find((m) => m.id === res.body.envios[0].mensajeChatId)!.contenido)!;
    const ruta = new URL(enlace).pathname;

    const abierto = await http().get(ruta).expect(200); // sin Authorization
    expect(abierto.text).toContain('Falla crítica reportada');
    expect(abierto.text).toContain('Pulsador trabado');
    expect(abierto.text).toContain('<img');

    const vence = Date.parse(res.body.enlaceVenceEn);
    expect(vence - Date.parse(res.body.aprobadoEn)).toBeLessThanOrEqual(VENCIMIENTO_ENLACE_MS + 5_000);
    const ahora = jest.spyOn(Date, 'now');
    ahora.mockReturnValue(vence - 60_000);
    await http().get(ruta).expect(200);
    ahora.mockReturnValue(vence + 60_000);
    expect((await http().get(ruta)).status).toBe(410);
    ahora.mockRestore();
  });

  it('criterio 2: si el Firmante no es un contacto del chat el aviso queda «Falló el envío» con el motivo, se ve en la bandeja y al corregirlo se reintenta sin repetir el correo', async () => {
    const id = await informar();
    const chat = app.get(ChatRepository) as InMemoryChatRepository;
    chat.setContactos((await chat.listarContactos({ id: 'nadie', usuario: 'nadie', rol: 'administrador', eca: null })).filter((c) => c.id !== firmanteId));

    const falla = await aprobar(id, 'secretaria', { emailEca: 'eca@test.com' }).expect(201);

    expect(falla.body).toMatchObject({ estado: 'Falló el envío', aprobadoPor: USUARIO_DE.secretaria });
    expect(falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_firmante')).toMatchObject({ ok: false, motivo: expect.stringContaining('contacto del chat') });
    const enBandeja = (await http().get('/api/avisos').set('Authorization', bearer(sesiones.secretaria)).expect(200)).body.find((a: { alertaId: string }) => a.alertaId === id);
    expect(enBandeja.estado).toBe('Falló el envío'); // el aviso no se perdió: la Secretaría lo ve y puede reintentar
    expect(correo.enviados).toHaveLength(1);

    await prepararChatDeAvisos(app); // se corrige
    const ok = await aprobar(id, 'administrador', { emailEca: 'eca@test.com' }).expect(201);

    expect(ok.body.estado).toBe('Enviado');
    expect(ok.body.aprobadoPor).toBe(USUARIO_DE.secretaria); // la primera aprobación se conserva
    expect(correo.enviados).toHaveLength(1); // el correo que ya había salido no se repite
    const adminId = (await usuarios.buscarPorUsuario(USUARIO_DE.administrador))!.id;
    const enviado = ok.body.envios.find((e: { canal: string; ok: boolean }) => e.canal === 'chat_firmante' && e.ok);
    expect((await delFirmante(adminId)).filter((m) => m.id === enviado.mensajeChatId)).toHaveLength(1); // a nombre de quien reintentó, una sola vez
  });

  it('criterio 4: si el correo falló pero el mensaje del chat ya salió, reintentar el correo no repite el mensaje y el aviso pasa a «Enviado»', async () => {
    const id = await informar();
    correo.errorAlEnviar = new Error('SMTP 550 Mailbox unavailable');

    const falla = await aprobar(id, 'secretaria', { emailEca: 'rebotado@eca.com.ar' }).expect(201);

    expect(falla.body.estado).toBe('Falló el envío');
    const chatOk = falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_firmante');
    expect(chatOk).toMatchObject({ ok: true });
    const enlace = enlaceDelAviso((await delFirmante()).find((m) => m.id === chatOk.mensajeChatId)!.contenido)!;
    expect(deEsteAviso(await delFirmante(), enlace)).toHaveLength(1);

    correo.errorAlEnviar = null;
    const reintento = await http().post(`/api/avisos/${id}/reintentar-email`).set('Authorization', bearer(sesiones.secretaria)).send({ emailEca: 'rebotado@eca.com.ar' }).expect(201);

    expect(reintento.body.estado).toBe('Enviado');
    expect(deEsteAviso(await delFirmante(), enlace)).toHaveLength(1); // el mensaje del chat NO se reenvió
    expect(reintento.body.envios.filter((e: { canal: string }) => e.canal === 'chat_firmante')).toHaveLength(1);
    expect(whatsappEnviados).toBe(0);
  });

  // Desde HU-11 RF-20 la ECA recibe el aviso por su chat privado (lo prueba avisos-chat-eca.e2e-spec.ts); el grupo general sigue sin ser suyo (HU-19 RF-12).
  it('la ECA recibe el aviso solo en su conversación privada: no ve el grupo, y el correo sale igual', async () => {
    const sinLeer = async () => (await http().get('/api/chat/no-leidos').set('Authorization', bearer(sesiones.ecaPortena)).expect(200)).body as { total: number; conversaciones: { sala: string }[] };
    const antes = (await sinLeer()).total; // el servidor se comparte entre las pruebas de este archivo
    const id = await informar();
    await aprobar(id, 'secretaria', { emailEca: 'eca@test.com' }).expect(201);

    const resumen = await sinLeer();
    expect(resumen.total).toBe(antes + 1);
    expect(resumen.conversaciones.map((c) => c.sala)).toEqual([secretariaId]); // en su privado con quien aprobó
    expect((await http().get('/api/chat/mensajes?sala=global').set('Authorization', bearer(sesiones.ecaPortena))).status).toBe(403);
    expect(correo.enviados.at(-1)).toMatchObject({ a: 'eca@test.com' });
  });

  it('sólo la Secretaría y el Administrador aprueban: el Firmante no puede aprobar su propio aviso (403) y nada sale por el chat', async () => {
    const id = await informar();
    const antes = (await delFirmante()).length;

    expect((await aprobar(id, 'firmante')).status).toBe(403);

    expect((await delFirmante()).length).toBe(antes);
  });
});
