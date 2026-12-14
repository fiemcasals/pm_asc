import { Mailer } from '../src/auth/mailer';
import { AvisosService } from '../src/avisos/avisos.service';
import { AvisoFalla } from '../src/avisos/avisos.types';
import { ConsorciosRepository } from '../src/consorcios/consorcios.repository';
import { FallasCriticasService } from '../src/fallas-criticas/fallas-criticas.service';
import { FirmanteService } from '../src/firmante/firmante.service';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';
import { WhatsAppFormatterService } from '../src/whatsapp/whatsapp-formatter.service';
import { chatDePrueba, tokenDelEnlace } from './avisos-chat-doble';

// HU-11 RF-20 (servicio): al aprobar, la ECA del edificio también recibe el aviso por un mensaje privado del chat (a cada usuario suyo), igual que el
// Firmante (HU-11 RF-16), además de su Portal y del correo con el PDF legal. Si la ECA no tiene usuario en el chat, el aviso no se pierde.
const EDIFICIO = { id: 'consorcio-1', nombre: 'Consorcio Corrientes 1234', direccion: 'Av. Corrientes 1234, CABA', cantidadMaquinas: 2 };
const MOTIVO_SIN_USUARIO = 'La ECA no tiene usuario en el chat.';

describe('Aviso de falla crítica por el chat a la ECA (HU-11 RF-20)', () => {
  let avisos: AvisosService;
  let fallas: FallasCriticasService;
  let doble: ReturnType<typeof chatDePrueba>;
  let correos: { a: string }[];
  let correoFalla: boolean;

  const informar = (): string => fallas.registrarInforme({ maquinaId: 'MAQ-CORRIENTES-M1', inspector: 'rt1', fallasCriticas: ['BOTON_PARE_FALLA'] }).informe.id;
  const armar = (opciones: { chat?: ReturnType<typeof chatDePrueba>; sinChat?: boolean } = {}) => {
    fallas = new FallasCriticasService(new FirmanteService());
    const conector = new WhatsAppConnectorService(new WhatsAppFormatterService());
    correos = [];
    correoFalla = false;
    const mailer = {
      habilitado: true,
      remitente: 'notificaciones@maicon.com.ar',
      enviar: async (a: string) => { if (correoFalla) throw new Error('SMTP caído'); correos.push({ a }); },
    } as unknown as Mailer;
    doble = opciones.chat ?? chatDePrueba();
    const consorcios = { listar: async () => [EDIFICIO], listarRoles: async () => [] } as unknown as ConsorciosRepository;
    avisos = new AvisosService(fallas, conector, mailer, undefined, undefined, consorcios, undefined, opciones.sinChat ? undefined : doble.chat, opciones.sinChat ? undefined : doble.usuarios);
    avisos.onModuleInit();
  };
  /** Lo que recibió cada uno: el Firmante («gonza») y los usuarios de la ECA. */
  const alFirmante = () => doble.mensajes.filter((m) => m.aId === 'id-gonza');
  const aLaEca = (usuario = 'eca.porteña') => doble.mensajes.filter((m) => m.aId === `id-${usuario}`);
  const enviosDe = (a: AvisoFalla, canal: string) => a.envios.filter((e) => e.canal === canal);

  beforeEach(() => armar());
  afterEach(() => avisos.onModuleDestroy());

  it('criterio 1: al aprobar, un usuario de la ECA recibe un mensaje privado de quien aprobó, con la etiqueta del edificio y del equipo, la falla y el enlace', async () => {
    const id = informar();

    const a = await avisos.aprobar(id, { usuario: 'sec1' });

    expect(a.estado).toBe('Enviado');
    expect(aLaEca()).toHaveLength(1);
    const m = aLaEca()[0];
    expect(m).toMatchObject({ deUsuario: 'sec1', aId: 'id-eca.porteña', consorcioId: 'consorcio-1', maquinaRef: expect.stringContaining('M1') }); // a nombre de quien aprobó, con la etiqueta
    expect(m.contenido).toContain('Av. Corrientes 1234');
    expect(m.contenido).toContain('M1');
    expect(m.contenido).toMatch(/PARE/);
    expect(m.contenido).toContain('Aprobó: sec1');
    expect(tokenDelEnlace(m.contenido)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const envio = enviosDe(a, 'chat_eca')[0];
    expect(envio).toMatchObject({ canal: 'chat_eca', ok: true, estado: 'enviado', mensajeChatId: m.id });
    expect(envio.destino).toContain('eca.porteña');
  });

  it('el mensaje a la ECA es el mismo texto y el mismo enlace que recibe el Firmante, y los envíos quedan en el orden Firmante, ECA, correo', async () => {
    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(aLaEca()[0].contenido).toBe(alFirmante()[0].contenido);
    expect(tokenDelEnlace(aLaEca()[0].contenido)).toBe(tokenDelEnlace(alFirmante()[0].contenido));
    expect(a.envios.map((e) => e.canal)).toEqual(['chat_firmante', 'chat_eca', 'email_eca']);
  });

  it('el aviso sigue saliendo por el correo a la ECA con el PDF legal, y por el Portal, como hasta ahora', async () => {
    const a = await avisos.aprobar(informar(), { usuario: 'sec1' }, { emailEca: 'eca@test.com' });

    expect(correos).toEqual([{ a: 'eca@test.com' }]);
    expect(a.constanciaEmailLegal).toMatchObject({ estado: 'Enviado', destino: 'eca@test.com' });
    expect(avisos.estadoDe(a.alertaId)).toBe('Enviado'); // el Portal ECA lee el estado del aviso de esta misma bandeja
  });

  it('cada usuario activo de la ECA recibe su mensaje: dos usuarios, dos mensajes, dos envíos', async () => {
    armar({ chat: chatDePrueba({ ecas: ['eca.uno', 'eca.dos'] }) });

    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(a.estado).toBe('Enviado');
    expect(aLaEca('eca.uno')).toHaveLength(1);
    expect(aLaEca('eca.dos')).toHaveLength(1);
    expect(enviosDe(a, 'chat_eca').map((e) => e.ok)).toEqual([true, true]);
  });

  it('solo los usuarios de la ECA del edificio: una ECA de otra empresa no recibe nada', async () => {
    armar({ chat: chatDePrueba({ ecas: ['eca.otra'], eca: 'Elevadores San Martín' }) });

    const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

    expect(aLaEca('eca.otra')).toHaveLength(0);
    expect(enviosDe(a, 'chat_eca')).toMatchObject([{ ok: false, motivo: MOTIVO_SIN_USUARIO }]);
  });

  describe('criterio 2: la ECA no tiene usuario en el chat', () => {
    it('el envío por el chat a la ECA queda «Falló el envío» con el motivo, y el Firmante y el correo salen igual', async () => {
      doble.estado.sinEca = true;
      const id = informar();

      const a = await avisos.aprobar(id, { usuario: 'sec1' }, { emailEca: 'eca@test.com' });

      expect(a.estado).toBe('Falló el envío');
      expect(a.aprobadoPor).toBe('sec1'); // no se pierde: queda aprobado
      expect(enviosDe(a, 'chat_eca')).toMatchObject([{ canal: 'chat_eca', ok: false, estado: 'Envío fallido', motivo: MOTIVO_SIN_USUARIO }]);
      expect(enviosDe(a, 'chat_eca')[0].mensajeChatId).toBeUndefined();
      expect(alFirmante()).toHaveLength(1); // el Firmante lo recibió
      expect(correos).toEqual([{ a: 'eca@test.com' }]); // y el correo a la ECA salió
      expect(a.constanciaEmailLegal?.estado).toBe('Enviado');
    });

    it('al corregirlo, la Secretaría reintenta y sale solo el mensaje a la ECA: sin duplicar el del Firmante ni el correo', async () => {
      doble.estado.sinEca = true;
      const id = informar();
      await avisos.aprobar(id, { usuario: 'sec1' }, { emailEca: 'eca@test.com' });

      doble.estado.sinEca = false; // la ECA ya tiene usuario
      const ok = await avisos.aprobar(id, { usuario: 'sec2' });

      expect(ok.estado).toBe('Enviado');
      expect(aLaEca()).toHaveLength(1);
      expect(alFirmante()).toHaveLength(1); // el del Firmante no se repitió
      expect(correos).toHaveLength(1); // ni el correo
      expect(ok.aprobadoPor).toBe('sec1'); // la primera aprobación se conserva
      expect(enviosDe(ok, 'chat_eca').map((e) => e.ok)).toEqual([false, true]); // el historial conserva el intento fallido
    });

    it('el edificio sin ECA asignada queda «Falló el envío» con su motivo y sin intentar el chat a nadie', async () => {
      const id = informar();
      (avisos as unknown as { avisos: Map<string, AvisoFalla> }).avisos.get(id)!.eca = '  ';

      const a = await avisos.aprobar(id, { usuario: 'sec1' });

      expect(a.estado).toBe('Falló el envío');
      expect(enviosDe(a, 'chat_eca')).toMatchObject([{ ok: false, motivo: 'El edificio no tiene una ECA asignada.' }]);
      expect(doble.mensajes.filter((m) => m.aId.startsWith('id-eca'))).toHaveLength(0);
    });

    it('sin el chat en el servidor el aviso queda «Falló el envío» con el motivo y no se cae', async () => {
      armar({ sinChat: true });

      const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

      expect(a.estado).toBe('Falló el envío');
      expect(enviosDe(a, 'chat_eca')).toMatchObject([{ ok: false, motivo: 'El chat interno no está disponible en este servidor.' }]);
    });

    it('si quien aprobó no se encuentra, el motivo lo dice y el aviso no se pierde', async () => {
      const a = await avisos.aprobar(informar(), { usuario: 'fantasma' });

      expect(a.estado).toBe('Falló el envío');
      expect(enviosDe(a, 'chat_eca')[0]).toMatchObject({ ok: false, motivo: expect.stringContaining('No se encontró el usuario de quien aprobó') });
    });

    it('un error del chat al mandarle a la ECA queda como motivo del envío fallido, sin romper la aprobación', async () => {
      doble.estado.errorAlEca = new Error('El chat de la ECA no responde');

      const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

      expect(a.estado).toBe('Falló el envío');
      expect(enviosDe(a, 'chat_eca')).toMatchObject([{ ok: false, motivo: 'El chat de la ECA no responde' }]);
      expect(alFirmante()).toHaveLength(1);
    });
  });

  describe('criterio 3: un reintento no repite lo que ya salió', () => {
    it('si el correo falló pero los mensajes del chat ya salieron, volver a aprobar no repite ninguno y el aviso pasa a «Enviado» si el correo sale', async () => {
      const id = informar();
      correoFalla = true;
      const falla = await avisos.aprobar(id, { usuario: 'sec1' }, { emailEca: 'eca@test.com' });
      expect(falla.estado).toBe('Falló el envío');
      expect(alFirmante()).toHaveLength(1);
      expect(aLaEca()).toHaveLength(1);

      correoFalla = false;
      const ok = await avisos.aprobar(id, { usuario: 'sec2' }, { emailEca: 'eca@test.com' });

      expect(ok.estado).toBe('Enviado');
      expect(alFirmante()).toHaveLength(1);
      expect(aLaEca()).toHaveLength(1); // el mensaje a la ECA NO se repitió
      expect(enviosDe(ok, 'chat_eca')).toHaveLength(1);
      expect(correos).toEqual([{ a: 'eca@test.com' }]);
    });

    it('«Reintentar correo» tampoco manda de nuevo el mensaje a la ECA y deja el aviso «Enviado» cuando el correo sale', async () => {
      const id = informar();
      correoFalla = true;
      await avisos.aprobar(id, { usuario: 'sec1' }, { emailEca: 'eca@test.com' });

      correoFalla = false;
      const ok = await avisos.reintentarEmail(id, { emailEca: 'eca@test.com' });

      expect(ok.estado).toBe('Enviado');
      expect(aLaEca()).toHaveLength(1);
      expect(alFirmante()).toHaveLength(1);
    });

    it('si el mensaje al Firmante ya salió y falló el de la ECA, el reintento manda solo el de la ECA', async () => {
      doble.estado.sinEca = true;
      const id = informar();
      await avisos.aprobar(id, { usuario: 'sec1' });
      doble.estado.sinEca = false;

      await avisos.aprobar(id, { usuario: 'sec1' });

      expect(alFirmante()).toHaveLength(1);
      expect(aLaEca()).toHaveLength(1);
    });

    it('si el mensaje a la ECA ya salió y falló el del Firmante, el reintento manda solo el del Firmante', async () => {
      doble.estado.sinFirmante = true;
      const id = informar();
      const falla = await avisos.aprobar(id, { usuario: 'sec1' });
      expect(falla.estado).toBe('Falló el envío');
      expect(aLaEca()).toHaveLength(1);

      doble.estado.sinFirmante = false;
      const ok = await avisos.aprobar(id, { usuario: 'sec1' });

      expect(ok.estado).toBe('Enviado');
      expect(aLaEca()).toHaveLength(1); // no se repitió
      expect(alFirmante()).toHaveLength(1);
    });
  });

  describe('varios usuarios en la ECA', () => {
    it('si le llega a uno y a otro no, el mensaje a la ECA cuenta como salido: el aviso queda «Enviado» y el fallo queda registrado', async () => {
      armar({ chat: chatDePrueba({ ecas: ['eca.uno', 'eca.dos'] }) });
      doble.estado.usuarioQueFalla = 'eca.dos';

      const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

      expect(a.estado).toBe('Enviado');
      expect(enviosDe(a, 'chat_eca').map((e) => e.ok)).toEqual([true, false]);
      expect(enviosDe(a, 'chat_eca')[1].motivo).toBe('El chat no pudo entregarle el mensaje a ese usuario.');
    });

    it('un reintento con el mensaje a la ECA ya salido no se lo manda de nuevo a nadie, ni siquiera al que había fallado', async () => {
      armar({ chat: chatDePrueba({ ecas: ['eca.uno', 'eca.dos'] }) });
      doble.estado.usuarioQueFalla = 'eca.dos';
      const id = informar();
      correoFalla = true;
      await avisos.aprobar(id, { usuario: 'sec1' });

      doble.estado.usuarioQueFalla = null;
      correoFalla = false;
      const ok = await avisos.aprobar(id, { usuario: 'sec1' });

      expect(ok.estado).toBe('Enviado');
      expect(aLaEca('eca.uno')).toHaveLength(1);
      expect(aLaEca('eca.dos')).toHaveLength(0);
    });
  });

  describe('la etiqueta del edificio', () => {
    it('si el chat no acepta la etiqueta, el mensaje a la ECA sale igual sin ella (una falla crítica no queda sin salir por un adorno)', async () => {
      doble.estado.rechazaEtiqueta = true;

      const a = await avisos.aprobar(informar(), { usuario: 'sec1' });

      expect(a.estado).toBe('Enviado');
      expect(aLaEca()).toHaveLength(1);
      expect(aLaEca()[0]).toMatchObject({ consorcioId: null, maquinaRef: null });
      expect(aLaEca()[0].contenido).toContain('Av. Corrientes 1234');
    });
  });

  describe('avisos aprobados antes de HU-11 RF-20', () => {
    it('no tienen ningún envío por el chat a la ECA y no se les exige: «Reintentar correo» los deja «Enviado» si el correo sale', async () => {
      const id = informar();
      correoFalla = true;
      await avisos.aprobar(id, { usuario: 'sec1' }, { emailEca: 'eca@test.com' });
      // el aviso «como lo dejaba aprobar() antes de RF-20»: sin envíos por el chat a la ECA
      const interno = (avisos as unknown as { avisos: Map<string, AvisoFalla> }).avisos.get(id)!;
      interno.envios = interno.envios.filter((e) => e.canal !== 'chat_eca');

      correoFalla = false;
      const ok = await avisos.reintentarEmail(id, { emailEca: 'eca@test.com' });

      expect(ok.estado).toBe('Enviado');
      expect(enviosDe(ok, 'chat_eca')).toHaveLength(0);
    });
  });
});
