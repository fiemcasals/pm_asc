import { Mailer } from '../src/auth/mailer';
import { AvisosService } from '../src/avisos/avisos.service';
import { LIMITE_CONTENIDO } from '../src/chat/chat.types';
import { ConsorciosRepository } from '../src/consorcios/consorcios.repository';
import { FallasCriticasService } from '../src/fallas-criticas/fallas-criticas.service';
import { FirmanteService } from '../src/firmante/firmante.service';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { WhatsAppFormatterService } from '../src/whatsapp/whatsapp-formatter.service';
import { chatDePrueba, tokenDelEnlace } from './avisos-chat-doble';

// HU-11 RF-16 (servicio): al aprobar, el Firmante recibe el aviso por un mensaje privado del chat, a nombre de quien aprobó, y ya no sale ningún WhatsApp.
const EDIFICIO = { id: 'consorcio-1', nombre: 'Consorcio Corrientes 1234', direccion: 'Av. Corrientes 1234, CABA', cantidadMaquinas: 2 };

describe('Aviso de falla crítica por el chat al Firmante (HU-11 RF-16)', () => {
  let avisos: AvisosService;
  let fallas: FallasCriticasService;
  let firmanteService: FirmanteService;
  let doble: ReturnType<typeof chatDePrueba>;
  let whatsappEnviados: number;
  let correos: { a: string }[];
  let correoFalla: boolean;

  /** Los mensajes del aviso que recibió el Firmante (desde HU-11 RF-20 la ECA también recibe uno: ver avisos-chat-eca.spec.ts). */
  const alFirmante = () => doble.mensajes.filter((m) => m.aId === 'id-gonza');
  const informar = (): string => fallas.registrarInforme({ maquinaId: 'MAQ-CORRIENTES-M1', inspector: 'rt1', fallasCriticas: ['BOTON_PARE_FALLA'] }).informe.id;
  const armar = (opciones: { conEdificio?: boolean; chat?: ReturnType<typeof chatDePrueba> } = {}) => {
    firmanteService = new FirmanteService();
    fallas = new FallasCriticasService(firmanteService);
    const conector = new WhatsAppConnectorService(new WhatsAppFormatterService());
    whatsappEnviados = 0;
    conector.setTransport({ postMessage: async () => { whatsappEnviados += 1; return { status: 200 }; } });
    correos = [];
    correoFalla = false;
    const mailer = {
      habilitado: true,
      remitente: 'notificaciones@maicon.com.ar',
      enviar: async (a: string) => { if (correoFalla) throw new Error('SMTP caído'); correos.push({ a }); },
    } as unknown as Mailer;
    doble = opciones.chat ?? chatDePrueba();
    const consorcios = (opciones.conEdificio === false ? undefined : { listar: async () => [EDIFICIO], listarRoles: async () => [] }) as unknown as ConsorciosRepository | undefined;
    avisos = new AvisosService(fallas, conector, mailer, undefined, undefined, consorcios, undefined, doble.chat, doble.usuarios);
    avisos.onModuleInit();
  };

  beforeEach(() => armar());
  afterEach(() => avisos.onModuleDestroy());

  it('criterio 1: al aprobar, el Firmante recibe un mensaje privado de quien aprobó, con el edificio, el equipo, la falla y el enlace al informe', async () => {
    const id = informar();

    const a = await avisos.aprobar(id, { usuario: 'sec1' });

    expect(a.estado).toBe('Enviado');
    expect(a.aprobadoPor).toBe('sec1');
    expect(alFirmante()).toHaveLength(1);
    const m = alFirmante()[0];
    expect(m).toMatchObject({ deUsuario: 'sec1', aId: 'id-gonza' }); // a nombre de quien aprobó, al usuario del Firmante
    expect(m.contenido).toContain('Av. Corrientes 1234');
    expect(m.contenido).toContain('M1');
    expect(m.contenido).toMatch(/PARE/);
    expect(tokenDelEnlace(m.contenido)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(m.contenido).toContain('Aprobó: sec1');
    expect(a.envios[0]).toMatchObject({ canal: 'chat_firmante', ok: true, estado: 'enviado', mensajeChatId: 'msg-1', destino: 'Nombre gonza (gonza)' });
  });

  it('el mensaje lleva la etiqueta del edificio y del equipo (HU-19 RF-07) cuando el edificio está en la base por su dirección exacta', async () => {
    await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(alFirmante()[0]).toMatchObject({ consorcioId: 'consorcio-1', maquinaRef: expect.stringContaining('M1') });
    expect(alFirmante()[0].maquinaRef!.length).toBeLessThanOrEqual(40);
  });

  it('sin el edificio en la base el mensaje sale igual, sin etiqueta y con el edificio escrito en el texto', async () => {
    armar({ conEdificio: false });

    await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(alFirmante()[0]).toMatchObject({ consorcioId: null, maquinaRef: null });
    expect(alFirmante()[0].contenido).toContain('Av. Corrientes 1234');
  });

  it('una dirección que es prefijo de otra no etiqueta mal: sólo cuenta la dirección exacta', async () => {
    const consorcios = { listar: async () => [{ ...EDIFICIO, direccion: 'Av. Corrientes 12' }], listarRoles: async () => [] } as unknown as ConsorciosRepository;
    avisos = new AvisosService(fallas, new WhatsAppConnectorService(new WhatsAppFormatterService()), { habilitado: false, enviar: async () => undefined } as unknown as Mailer, undefined, undefined, consorcios, undefined, doble.chat, doble.usuarios);
    avisos.onModuleInit();

    await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(alFirmante()[0].consorcioId).toBeNull();
  });

  it('si el chat no acepta la etiqueta del edificio, el aviso sale igual sin etiqueta (una falla crítica no queda sin salir por un adorno)', async () => {
    doble.estado.rechazaEtiqueta = true;

    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(a.estado).toBe('Enviado');
    expect(alFirmante()).toHaveLength(1);
    expect(alFirmante()[0]).toMatchObject({ consorcioId: null, maquinaRef: null });
  });

  it('ya no sale ningún WhatsApp: los envíos del aviso son el chat al Firmante, el chat a la ECA y el correo a la ECA', async () => {
    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(whatsappEnviados).toBe(0);
    expect(a.envios.map((e) => e.canal)).toEqual(['chat_firmante', 'chat_eca', 'email_eca']); // HU-11 RF-20: la ECA también lo recibe por el chat
    expect(correos).toHaveLength(1);
  });

  it('criterio 2: si el Firmante no tiene usuario en el chat, el aviso queda «Falló el envío» con el motivo, no se pierde y se puede reintentar cuando se corrige', async () => {
    doble.estado.sinFirmante = true;
    const id = informar();

    const falla = await avisos.aprobar(id, { usuario: 'sec1' });

    expect(falla.estado).toBe('Falló el envío');
    expect(falla.aprobadoPor).toBe('sec1');
    expect(falla.envios.find((e) => e.canal === 'chat_firmante')).toMatchObject({ ok: false, estado: 'Envío fallido', motivo: 'El Firmante no tiene usuario en el chat.' });
    expect(avisos.listar().map((x) => x.alertaId)).toContain(id); // el aviso sigue en la bandeja
    expect(alFirmante()).toHaveLength(0);
    expect(correos).toHaveLength(1); // el correo a la ECA salió igual

    doble.estado.sinFirmante = false; // se le da de alta el usuario
    const ok = await avisos.aprobar(id, { usuario: 'sec2' });

    expect(ok.estado).toBe('Enviado');
    expect(ok.aprobadoPor).toBe('sec1'); // la primera aprobación se conserva
    expect(alFirmante()).toHaveLength(1);
    expect(alFirmante()[0].deUsuario).toBe('sec2'); // el mensaje sale a nombre de quien reintentó
    expect(correos).toHaveLength(1); // el correo que ya había salido no se repite
  });

  it('un usuario con otro rol que «firmante» no recibe el aviso: sólo el Firmante', async () => {
    armar({ chat: chatDePrueba({ firmante: null, aprobadores: ['sec1', 'gonza'] }) }); // «gonza» existe, pero como Secretaría

    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(a.estado).toBe('Falló el envío');
    expect(a.envios.find((e) => e.canal === 'chat_firmante')?.motivo).toBe('El Firmante no tiene usuario en el chat.');
  });

  it('un equipo sin Firmante asignado: «Falló el envío» con el motivo, sin intentar el chat', async () => {
    const maquina = firmanteService.getMaquinas().find((m) => m.alertaCritica?.id === 'ALT-MAICON-001')!;
    avisos.paraAlertaDeMaquina({ ...maquina, firmanteUsername: undefined } as never);

    const a = await avisos.aprobar('ALT-MAICON-001', { usuario: 'sec1' });

    expect(a.estado).toBe('Falló el envío');
    expect(a.envios.find((e) => e.canal === 'chat_firmante')?.motivo).toBe('El edificio no tiene un Firmante asignado.');
    expect(alFirmante()).toHaveLength(0);
  });

  it('criterio 4: si el correo falló pero el mensaje del chat ya salió, reintentar no repite el mensaje y el aviso pasa a «Enviado» si el correo sale', async () => {
    correoFalla = true;
    const id = informar();
    const falla = await avisos.aprobar(id, { usuario: 'sec1' });
    expect(falla.estado).toBe('Falló el envío');
    expect(alFirmante()).toHaveLength(1);

    correoFalla = false;
    const reintento = await avisos.reintentarEmail(id, { emailEca: 'eca@test.com' });

    expect(reintento.estado).toBe('Enviado');
    expect(alFirmante()).toHaveLength(1); // el mensaje del chat no se mandó de nuevo
    expect(reintento.envios.filter((e) => e.canal === 'chat_firmante')).toHaveLength(1);
    expect(correos).toEqual([{ a: 'eca@test.com' }]);
  });

  it('criterio 4 (por aprobar otra vez): el aviso «Falló el envío» por el correo, al volver a aprobarlo, tampoco repite el mensaje del chat', async () => {
    correoFalla = true;
    const id = informar();
    await avisos.aprobar(id, { usuario: 'sec1' });

    correoFalla = false;
    const ok = await avisos.aprobar(id, { usuario: 'sec1' });

    expect(ok.estado).toBe('Enviado');
    expect(alFirmante()).toHaveLength(1);
  });

  it('quien aprueba sin id ni rol se busca por su usuario; si no se encuentra, el motivo lo dice', async () => {
    const encontrado = await avisos.aprobar(informar(), { usuario: 'administrador' });
    expect(encontrado.estado).toBe('Enviado');
    expect(alFirmante()[0]).toMatchObject({ deUsuario: 'administrador', deId: 'id-administrador' });

    const desconocido = await avisos.aprobar(informar(), { usuario: 'fantasma' });
    expect(desconocido.estado).toBe('Falló el envío');
    expect(desconocido.envios.find((e) => e.canal === 'chat_firmante')?.motivo).toMatch(/usuario de quien aprobó/);
  });

  it('con el id y el rol de quien aprueba (como los manda el controlador) el mensaje sale a su nombre sin buscarlo', async () => {
    await avisos.aprobar(informar(), { usuario: 'otro', id: 'id-otro', rol: 'secretaria', eca: null });

    expect(alFirmante()[0]).toMatchObject({ deUsuario: 'otro', deId: 'id-otro' });
  });

  it('un error del chat queda como motivo del envío fallido, sin romper la aprobación', async () => {
    doble.estado.error = new Error('El destinatario no existe o no es un contacto del chat.');

    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(a.estado).toBe('Falló el envío');
    expect(a.aprobadoPor).toBe('sec1');
    expect(a.envios.find((e) => e.canal === 'chat_firmante')).toMatchObject({ ok: false, motivo: 'El destinatario no existe o no es un contacto del chat.' });
  });

  it('un detalle larguísimo no pasa el tope de un mensaje del chat y el enlace no se corta', async () => {
    const maquina = firmanteService.getMaquinas().find((m) => m.alertaCritica?.id === 'ALT-MAICON-001')!;
    avisos.paraAlertaDeMaquina({ ...maquina, alertaCritica: { ...maquina.alertaCritica!, id: 'ALT-LARGA', motivo: 'x'.repeat(5000) } });

    await avisos.aprobar('ALT-LARGA', { usuario: 'sec1' });

    expect(alFirmante()[0].contenido.length).toBeLessThanOrEqual(LIMITE_CONTENIDO);
    expect(tokenDelEnlace(alFirmante()[0].contenido)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('sin el chat en el servidor (no está disponible) el aviso queda «Falló el envío» con el motivo, no se cae', async () => {
    avisos.onModuleDestroy();
    avisos = new AvisosService(fallas, new WhatsAppConnectorService(new WhatsAppFormatterService()), { habilitado: false, enviar: async () => undefined } as unknown as Mailer);
    avisos.onModuleInit();

    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(a.estado).toBe('Falló el envío');
    expect(a.envios.find((e) => e.canal === 'chat_firmante')?.motivo).toBe('El chat interno no está disponible en este servidor.');
  });

  it('un aviso todavía no aprobado no manda nada por el chat', () => {
    informar();

    expect(alFirmante()).toHaveLength(0);
    expect(avisos.listar()[0].estado).toBe('Pendiente de revisión');
  });
});
