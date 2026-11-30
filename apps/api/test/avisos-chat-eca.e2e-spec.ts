import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Mailer } from '../src/auth/mailer';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { VENCIMIENTO_ENLACE_MS } from '../src/avisos/avisos.types';
import { ChatRepository, InMemoryChatRepository } from '../src/chat/chat.repository';
import { MensajeChat } from '../src/chat/chat.types';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { enlaceDelAviso, prepararChatDeAvisos } from './avisos-chat-e2e';
import { createTestApp, InMemoryConsorciosRepository, MailerDePrueba } from './create-test-app';
import { bearer, crearSesiones, NombreSesion, USUARIO_DE } from './sesiones-e2e';

// HU-11 RF-20 por HTTP, con roles reales: la Secretaría aprueba el aviso y la ECA del edificio lo lee en su chat con su propia sesión (y otra ECA no ve nada).
describe('Aviso de falla crítica por el chat a la ECA, por HTTP (HU-11 RF-20)', () => {
  let app: INestApplication;
  let sesiones: Record<NombreSesion, string>;
  let correo: MailerDePrueba;
  let usuarios: InMemoryUsuariosRepository;
  let secretariaId: string;
  let administradorId: string;
  let ecaId: string;
  let edificio: { id: string; nombre: string };

  beforeAll(async () => {
    const consorcios = new InMemoryConsorciosRepository();
    usuarios = new InMemoryUsuariosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'development' }, undefined, consorcios, undefined, { usuarios }));
    correo = app.get(Mailer) as unknown as MailerDePrueba;
    sesiones = await crearSesiones(app, usuarios);
    await prepararChatDeAvisos(app); // «gonza» es el Firmante y «eca.portena@e2e» la ECA («Conservación Porteña S.R.L.») de MAQ-CORRIENTES-M1
    secretariaId = (await usuarios.buscarPorUsuario(USUARIO_DE.secretaria))!.id;
    administradorId = (await usuarios.buscarPorUsuario(USUARIO_DE.administrador))!.id;
    ecaId = (await usuarios.buscarPorUsuario(USUARIO_DE.ecaPortena))!.id;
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

  beforeEach(async () => {
    correo.enviados.length = 0;
    correo.errorAlEnviar = null;
    correo.habilitado = true;
    app.get(WhatsAppConnectorService).setTransport({ postMessage: async () => ({ status: 200 }) });
    await prepararChatDeAvisos(app); // cada prueba empieza con el Firmante y la ECA como contactos
    usuarios.usuarios.get(ecaId)!.activo = true;
  });

  const http = () => request(app.getHttpServer());
  const informar = async () =>
    (await http().post('/api/fallas-criticas/informes').set('Authorization', bearer(sesiones.rt_calle)).send({ maquinaId: 'MAQ-CORRIENTES-M1', inspector: 'rt.e2e', fallasCriticas: ['BOTON_PARE_FALLA'], observaciones: 'Pulsador trabado' }).expect(201)).body.informe.id as string;
  const aprobar = (id: string, quien: NombreSesion = 'secretaria', cuerpo: object = {}) => http().post(`/api/avisos/${id}/aprobar`).set('Authorization', bearer(sesiones[quien])).send(cuerpo);
  /** Lo que la ECA ve en su conversación privada con quien aprobó, leído por la API con su propia sesión. */
  const delaEca = async (quien: NombreSesion = 'ecaPortena', conQuien = secretariaId): Promise<MensajeChat[]> => (await http().get(`/api/chat/mensajes?sala=${conQuien}`).set('Authorization', bearer(sesiones[quien])).expect(200)).body;
  const sinLeer = async (quien: NombreSesion = 'ecaPortena') => (await http().get('/api/chat/no-leidos').set('Authorization', bearer(sesiones[quien])).expect(200)).body as { total: number; conversaciones: { sala: string }[] };
  const deEsteAviso = (mensajes: MensajeChat[], enlace: string) => mensajes.filter((m) => m.contenido.includes(enlace));
  const bandeja = async (id: string) => (await http().get('/api/avisos').set('Authorization', bearer(sesiones.secretaria)).expect(200)).body.find((a: { alertaId: string }) => a.alertaId === id);

  it('criterio 1: la Secretaría aprueba y la ECA recibe en su chat un mensaje privado de ella, con la etiqueta del edificio y del equipo, la falla y el enlace', async () => {
    const id = await informar();
    const antes = (await sinLeer()).total;

    const res = await aprobar(id).expect(201);

    expect(res.body).toMatchObject({ estado: 'Enviado', aprobadoPor: USUARIO_DE.secretaria });
    expect(res.body.envios.map((e: { canal: string }) => e.canal)).toEqual(['chat_firmante', 'chat_eca', 'email_eca']);
    const envio = res.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca');
    expect(envio).toMatchObject({ ok: true, estado: 'enviado' });
    const m = (await delaEca()).find((x) => x.id === envio.mensajeChatId)!; // con su propia sesión
    expect(m).toBeDefined();
    expect(m).toMatchObject({ emisorId: secretariaId, tipoSala: 'directo', destinatarioId: ecaId }); // a nombre de quien aprobó
    expect(m.edificioNombre).toBe(edificio.nombre); // la etiqueta del edificio
    expect(m.maquinaRef).toContain('M1'); // y del equipo
    expect(m.contenido).toContain('Av. Corrientes 1234');
    expect(m.contenido).toMatch(/PARE/);
    expect(enlaceDelAviso(m.contenido)).toMatch(/\/api\/informe-aviso\/[A-Za-z0-9_-]{43}$/);
    expect((await sinLeer()).total).toBe(antes + 1); // le suma uno sin leer
  });

  it('criterio 1: si aprueba el Administrador, el mensaje a la ECA sale a nombre del Administrador', async () => {
    const id = await informar();

    const res = await aprobar(id, 'administrador').expect(201);

    const envio = res.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca');
    const m = (await delaEca('ecaPortena', administradorId)).find((x) => x.id === envio.mensajeChatId)!;
    expect(m).toMatchObject({ emisorId: administradorId, destinatarioId: ecaId });
  });

  it('el mensaje a la ECA lleva el mismo enlace que el del Firmante, y la bandeja de la Secretaría muestra los tres envíos', async () => {
    const id = await informar();

    const res = await aprobar(id).expect(201);

    const delFirmante = (await http().get(`/api/chat/mensajes?sala=${secretariaId}`).set('Authorization', bearer(sesiones.firmante)).expect(200)).body as MensajeChat[];
    const enlaceFirmante = enlaceDelAviso(delFirmante.find((m) => m.id === res.body.envios[0].mensajeChatId)!.contenido);
    const enlaceEca = enlaceDelAviso((await delaEca()).find((m) => m.id === res.body.envios[1].mensajeChatId)!.contenido);
    expect(enlaceEca).toBe(enlaceFirmante);
    const enBandeja = await bandeja(id);
    expect(enBandeja.estado).toBe('Enviado');
    expect(enBandeja.envios.map((e: { canal: string; ok: boolean }) => `${e.canal}:${e.ok}`)).toEqual(['chat_firmante:true', 'chat_eca:true', 'email_eca:true']);
  });

  it('otra ECA no recibe nada: ni mensaje, ni aviso, ni contador', async () => {
    const id = await informar();
    const antes = (await sinLeer('ecaMaicon')).total;

    const res = await aprobar(id).expect(201);

    const envio = res.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca');
    expect((await delaEca('ecaMaicon')).some((m) => m.id === envio.mensajeChatId)).toBe(false);
    expect((await sinLeer('ecaMaicon')).total).toBe(antes);
    const enlace = enlaceDelAviso((await delaEca()).find((m) => m.id === envio.mensajeChatId)!.contenido)!;
    for (const otra of ['ecaMaicon', 'ecaSanMartin'] as const) {
      const canales = (await http().get('/api/chat/canales').set('Authorization', bearer(sesiones[otra])).expect(200)).body as { ultimoMensaje?: string | null }[];
      expect(canales.some((c) => (c.ultimoMensaje ?? '').includes(enlace))).toBe(false);
    }
  });

  it('criterio 4: la ECA abre el enlace del mensaje sin contraseña y ve el informe con la foto; a los 7 días vence', async () => {
    const id = await informar();
    const res = await aprobar(id).expect(201);
    const envio = res.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca');
    const enlace = enlaceDelAviso((await delaEca()).find((m) => m.id === envio.mensajeChatId)!.contenido)!;
    const ruta = new URL(enlace).pathname;

    const abierto = await http().get(ruta).expect(200); // sin Authorization
    expect(abierto.text).toContain('Falla crítica reportada');
    expect(abierto.text).toContain('Pulsador trabado');

    const vence = Date.parse(res.body.enlaceVenceEn);
    expect(vence - Date.parse(res.body.aprobadoEn)).toBeLessThanOrEqual(VENCIMIENTO_ENLACE_MS + 5_000);
    const ahora = jest.spyOn(Date, 'now');
    ahora.mockReturnValue(vence - 60_000);
    await http().get(ruta).expect(200);
    ahora.mockReturnValue(vence + 60_000);
    expect((await http().get(ruta)).status).toBe(410);
    ahora.mockRestore();
  });

  it('criterio 2: si la ECA no tiene usuario activo en el chat, el envío a la ECA queda «Falló el envío» con el motivo, el correo y el Firmante salen igual, y al corregirlo se reintenta sin duplicar', async () => {
    const id = await informar();
    usuarios.usuarios.get(ecaId)!.activo = false; // la ECA no tiene usuario en el chat

    const falla = await aprobar(id, 'secretaria', { emailEca: 'eca@test.com' }).expect(201);

    expect(falla.body.estado).toBe('Falló el envío');
    expect(falla.body.aprobadoPor).toBe(USUARIO_DE.secretaria); // no se pierde
    expect(falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca')).toMatchObject({ ok: false, estado: 'Envío fallido', motivo: 'La ECA no tiene usuario en el chat.' });
    expect(falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_firmante')).toMatchObject({ ok: true });
    expect(correo.enviados.at(-1)).toMatchObject({ a: 'eca@test.com' }); // el correo (y el Portal) salen igual
    expect((await bandeja(id)).estado).toBe('Falló el envío'); // se ve en la bandeja
    const enviadosAntes = correo.enviados.length;

    usuarios.usuarios.get(ecaId)!.activo = true; // se corrige
    const reintento = await aprobar(id).expect(201);

    expect(reintento.body.estado).toBe('Enviado');
    expect(reintento.body.envios.filter((e: { canal: string }) => e.canal === 'chat_firmante')).toHaveLength(1); // el del Firmante no se repitió
    expect(reintento.body.envios.filter((e: { canal: string }) => e.canal === 'chat_eca').map((e: { ok: boolean }) => e.ok)).toEqual([false, true]);
    expect(correo.enviados).toHaveLength(enviadosAntes); // el correo tampoco
    const delReintento = reintento.body.envios.find((e: { canal: string; ok: boolean }) => e.canal === 'chat_eca' && e.ok);
    const enlace = enlaceDelAviso((await delaEca()).find((m) => m.id === delReintento.mensajeChatId)!.contenido)!;
    expect(deEsteAviso(await delaEca(), enlace)).toHaveLength(1); // la ECA tiene un solo mensaje de este aviso
  });

  it('criterio 2: si la ECA no es contacto de quien aprueba en el chat, el motivo lo dice y el aviso no se pierde', async () => {
    const id = await informar();
    await prepararChatDeAvisos(app, 'gonza', { conEca: false }); // el chat ya no tiene a la ECA entre sus contactos

    const res = await aprobar(id).expect(201);

    expect(res.body.estado).toBe('Falló el envío');
    expect(res.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca')).toMatchObject({ ok: false, motivo: expect.stringContaining('no es un contacto del chat') });
    expect(res.body.envios.find((e: { canal: string }) => e.canal === 'chat_firmante')).toMatchObject({ ok: true });
  });

  it('criterio 3: si el correo falló pero los mensajes del chat ya salieron, reintentar no repite el mensaje a la ECA ni al Firmante y el aviso pasa a «Enviado»', async () => {
    const id = await informar();
    correo.errorAlEnviar = new Error('SMTP caído');
    const falla = await aprobar(id, 'secretaria', { emailEca: 'eca@test.com' }).expect(201);
    expect(falla.body.estado).toBe('Falló el envío');
    const envio = falla.body.envios.find((e: { canal: string }) => e.canal === 'chat_eca');
    const enlace = enlaceDelAviso((await delaEca()).find((m) => m.id === envio.mensajeChatId)!.contenido)!;
    expect(deEsteAviso(await delaEca(), enlace)).toHaveLength(1);

    correo.errorAlEnviar = null;
    const reintento = await http().post(`/api/avisos/${id}/reintentar-email`).set('Authorization', bearer(sesiones.secretaria)).send({ emailEca: 'eca@test.com' }).expect(201);

    expect(reintento.body.estado).toBe('Enviado');
    expect(deEsteAviso(await delaEca(), enlace)).toHaveLength(1); // el mensaje a la ECA NO se reenvió
    expect(reintento.body.envios.filter((e: { canal: string }) => e.canal === 'chat_eca')).toHaveLength(1);
  });

  it('un aviso ya enviado no se aprueba de nuevo (409) y no manda nada más a la ECA', async () => {
    const id = await informar();
    await aprobar(id).expect(201);
    const antes = (await sinLeer()).total;

    await aprobar(id).expect(409);

    expect((await sinLeer()).total).toBe(antes);
  });

  it('sólo aprueban la Secretaría y el Administrador: el Firmante y la ECA no pueden aprobar (403) y nada le llega a la ECA', async () => {
    const id = await informar();
    const antes = (await sinLeer()).total;

    await aprobar(id, 'firmante').expect(403);
    await aprobar(id, 'ecaPortena').expect(403);

    expect((await sinLeer()).total).toBe(antes);
  });
});
