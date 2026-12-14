import { ConflictException, forwardRef, Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { Subscription } from 'rxjs';
import { AvisosRepository } from './avisos.repository';
import { Mailer } from '../auth/mailer';
import { APP_CONFIG, AppConfig } from '../config';
import { ConsorciosRepository } from '../consorcios/consorcios.repository';
import { VistaInformeAviso } from './informe-publico';
import { PdfLegalFallaService, PdfLegalGenerado } from './pdf-legal-falla.service';
import { EventoFallaCritica } from '../fallas-criticas/fallas-criticas.types';
import { FallasCriticasService } from '../fallas-criticas/fallas-criticas.service';
import { MaquinaAsignada } from '../firmante/firmante.types';
import { WhatsAppConnectorService } from '../whatsapp/whatsapp-connector.service';
import { UsuarioAutenticado } from '../auth/auth.types';
import { UsuariosRepository } from '../auth/usuarios.repository';
import { ChatService } from '../chat/chat.service';
import { LIMITE_CONTENIDO, LIMITE_MAQUINA } from '../chat/chat.types';
import { FOTO_DATA_URL, ParadasService } from '../paradas/paradas.service';
import { AvisoDeBandeja, AvisoFalla, CanalAviso, DESTINOS_PROVISORIOS, DestinosAviso, EnvioAviso, QuienAprueba, VENCIMIENTO_ENLACE_MS } from './avisos.types';

const TOKEN_VALIDO = /^[A-Za-z0-9_-]{43}$/;
const MENSAJE_CERRADO = 'Este aviso fue cerrado sin enviar: ya no se puede aprobar ni reintentar su envío.';

interface Interno {
  /** El informe que muestra el enlace: se toma al crear el aviso. */
  vista: VistaInformeAviso;
  token?: string;
  /** Cuándo se emitió el enlace (se renueva en cada intento de envío). */
  emitidoEn?: number;
  /** Foto binaria para servir en /:token/foto (HU-10 RF-09). */
  foto?: { tipo: string; datos: Buffer };
}

/**
 * Avisos de falla crítica con revisión previa (HU-11 RF-05). Al registrarse una falla crítica el aviso queda «Pendiente de revisión»
 * y no sale ningún mensaje ni correo; la Secretaría lo aprueba y recién entonces le llega al Firmante del edificio, por un mensaje privado
 * del chat interno a nombre de quien aprobó (HU-11 RF-16), y a la ECA por un mensaje privado del chat (HU-11 RF-20), por correo con el PDF legal
 * y por su Portal.
 *
 * Desde HU-11 RF-11 los avisos se guardan en PostgreSQL (si hay repositorio) y se cargan al arrancar.
 */
@Injectable()
export class AvisosService implements OnModuleInit, OnModuleDestroy {
  private readonly avisos = new Map<string, AvisoFalla>();
  private readonly internos = new Map<string, Interno>();
  private readonly porToken = new Map<string, string>();
  private readonly appUrl: string;
  private suscripcion?: Subscription;

  private readonly pdfService: PdfLegalFallaService;
  private readonly logger = new Logger(AvisosService.name);
  /** Escrituras al repositorio en orden: una versión vieja de un aviso nunca pisa a una nueva. */
  private cola: Promise<void> = Promise.resolve();
  /** Cuántos envíos en curso tiene cada aviso: mientras tanto no se puede cerrar sin enviar (HU-20 RF-10). */
  private readonly enviando = new Map<string, number>();

  constructor(
    private readonly fallas: FallasCriticasService,
    private readonly whatsapp: WhatsAppConnectorService,
    private readonly mailer: Mailer,
    @Optional() @Inject(APP_CONFIG) config?: AppConfig,
    @Optional() pdfLegal?: PdfLegalFallaService,
    @Optional() private readonly consorcios?: ConsorciosRepository,
    @Optional() private readonly repo?: AvisosRepository,
    /** El chat interno (HU-19) y los usuarios: por ahí le llega el aviso al Firmante (HU-11 RF-16). */
    @Optional() private readonly chat?: ChatService,
    @Optional() private readonly usuarios?: UsuariosRepository,
    @Optional() @Inject(forwardRef(() => ParadasService)) private readonly paradas?: ParadasService,
  ) {
    this.appUrl = config?.appUrl ?? 'http://localhost:8050';
    this.pdfService = pdfLegal ?? new PdfLegalFallaService();
  }

  onModuleInit(): void {
    this.suscripcion = this.fallas.eventos$().subscribe((evento) => this.crearDesdeEvento(evento));
  }

  /**
   * HU-11 RF-11: al arrancar, carga los avisos guardados con su enlace. Un aviso que ya se creó en memoria antes de terminar de cargar
   * (una falla registrada muy temprano) se conserva.
   */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.repo) return;
    try {
      for (const g of await this.repo.leer()) {
        const alertaId = g.aviso.alertaId;
        if (this.avisos.has(alertaId)) continue;
        g.aviso.cerradoPor ??= null;
        g.aviso.cerradoEn ??= null;
        this.avisos.set(alertaId, g.aviso);
        this.internos.set(alertaId, { vista: g.vista, ...(g.token ? { token: g.token } : {}), ...(g.emitidoEn !== undefined ? { emitidoEn: g.emitidoEn } : {}) });
        if (g.token) this.porToken.set(g.token, alertaId);
      }
    } catch (err) {
      this.logger.error(`No se pudieron cargar los avisos guardados: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Termina las escrituras pendientes de los avisos (para las pruebas y el apagado). */
  async esperarGuardados(): Promise<void> {
    await this.cola;
  }

  /** Guarda una copia del aviso y su enlace, en orden y en segundo plano. Si la base no responde, lo deja registrado y sigue. */
  private guardar(alertaId: string): void {
    if (!this.repo) return;
    const aviso = this.avisos.get(alertaId);
    const interno = this.internos.get(alertaId);
    if (!aviso || !interno) return;
    const copia = structuredClone({ aviso, vista: interno.vista, ...(interno.token ? { token: interno.token } : {}), ...(interno.emitidoEn !== undefined ? { emitidoEn: interno.emitidoEn } : {}) });
    this.cola = this.cola
      .then(() => this.repo!.guardar(copia))
      .catch((err) => this.logger.error(`No se pudo guardar el aviso ${alertaId}: ${err instanceof Error ? err.message : String(err)}`));
  }

  onModuleDestroy(): void {
    this.suscripcion?.unsubscribe();
  }

  /** Crea el aviso pendiente de una falla crítica recién registrada (una sola vez por informe). */
  crearDesdeEvento(e: EventoFallaCritica): AvisoFalla {
    const existente = this.avisos.get(e.informeId);
    if (existente) return existente;
    const aviso: AvisoFalla = {
      id: `AV-${randomUUID()}`,
      alertaId: e.informeId,
      maquinaId: e.maquinaId,
      consorcio: e.consorcio,
      direccion: e.direccion,
      equipo: `${e.codigoAGC} - ${e.nombreMaquina}`,
      eca: e.eca,
      firmanteUsername: e.firmanteUsername,
      detalle: e.fallasDetalle.map((f) => f.nombre).join(', '),
      enlaceInforme: e.enlaceInforme,
      estado: 'Pendiente de revisión',
      creadoEn: new Date().toISOString(),
      aprobadoPor: null,
      aprobadoEn: null,
      enlaceVenceEn: null,
      enlace: null,
      constanciaEmailLegal: null,
      cerradoPor: null,
      cerradoEn: null,
      envios: [],
    };
    this.avisos.set(e.informeId, aviso);
    const informe = this.fallas.obtenerInforme(e.informeId);
    let fotoBinaria: { tipo: string; datos: Buffer } | undefined;
    const dataUrl = (informe.fotografias ?? []).find((f) => FOTO_DATA_URL.test(f));
    if (dataUrl) {
      const m = FOTO_DATA_URL.exec(dataUrl);
      if (m) fotoBinaria = { tipo: m[1], datos: Buffer.from(m[2], 'base64') };
    }
    this.internos.set(e.informeId, {
      vista: {
        titulo: 'Falla crítica reportada',
        equipo: aviso.equipo,
        direccion: e.direccion,
        consorcio: e.consorcio,
        eca: e.eca,
        fecha: e.registradoEn,
        detalle: e.fallasDetalle.map((f) => f.nombre),
        observaciones: informe.observaciones,
        fotografias: informe.fotografias,
      },
      ...(fotoBinaria ? { foto: fotoBinaria } : {}),
    });
    this.guardar(e.informeId);
    return aviso;
  }

  /** El aviso de la alerta crítica de una máquina; si todavía no tiene, se crea pendiente (nunca sale solo). */
  paraAlertaDeMaquina(maquina: MaquinaAsignada): AvisoFalla {
    const alerta = maquina.alertaCritica;
    if (!alerta) throw new NotFoundException('La máquina no tiene una alerta crítica activa');
    const existente = this.avisos.get(alerta.id);
    if (existente) return existente;
    const aviso: AvisoFalla = {
      id: `AV-${randomUUID()}`,
      alertaId: alerta.id,
      maquinaId: maquina.id,
      consorcio: maquina.edificio.consorcio,
      direccion: maquina.edificio.direccion,
      equipo: `${maquina.codigoAGC} - ${maquina.nombre}`,
      eca: maquina.eca,
      firmanteUsername: maquina.firmanteUsername ?? '',
      detalle: alerta.motivo,
      enlaceInforme: `/api/eca/remito/${alerta.id}/informe`,
      estado: 'Pendiente de revisión',
      creadoEn: new Date().toISOString(),
      aprobadoPor: null,
      aprobadoEn: null,
      enlaceVenceEn: null,
      enlace: null,
      constanciaEmailLegal: null,
      cerradoPor: null,
      cerradoEn: null,
      envios: [],
    };
    this.avisos.set(alerta.id, aviso);
    let fotoBinaria = this.paradas?.obtenerFotoPorAlerta(alerta.id);
    if (!fotoBinaria && alerta.fotografiaCabinaTrabada && FOTO_DATA_URL.test(alerta.fotografiaCabinaTrabada)) {
      const m = FOTO_DATA_URL.exec(alerta.fotografiaCabinaTrabada);
      if (m) fotoBinaria = { tipo: m[1], datos: Buffer.from(m[2], 'base64') };
    }
    this.internos.set(alerta.id, {
      vista: {
        titulo: alerta.titulo,
        equipo: aviso.equipo,
        direccion: maquina.edificio.direccion,
        consorcio: maquina.edificio.consorcio,
        eca: maquina.eca,
        fecha: alerta.fechaDeteccion,
        detalle: [alerta.motivo],
        observaciones: '',
        fotografias: alerta.fotografiaCabinaTrabada ? [alerta.fotografiaCabinaTrabada] : [],
      },
      ...(fotoBinaria ? { foto: fotoBinaria } : {}),
    });
    this.guardar(alerta.id);
    return aviso;
  }

  /**
   * Resuelve el token del enlace (HU-11 RF-06). Un token que no tiene el formato, no existe o fue alterado es «inexistente» y no revela
   * nada; uno emitido hace más de 7 días es «vencido».
   */
  informePorToken(token: string): { resultado: 'ok'; vista: VistaInformeAviso } | { resultado: 'vencido' } | { resultado: 'inexistente' } {
    if (typeof token !== 'string' || !TOKEN_VALIDO.test(token)) return { resultado: 'inexistente' };
    const alertaId = this.porToken.get(token);
    const interno = alertaId ? this.internos.get(alertaId) : undefined;
    if (!alertaId || !interno || interno.token !== token || interno.emitidoEn === undefined) return { resultado: 'inexistente' };
    if (Date.now() - interno.emitidoEn > VENCIMIENTO_ENLACE_MS) return { resultado: 'vencido' };
    const vista = structuredClone(interno.vista);
    const rutaFoto = `/api/informe-aviso/${token}/foto`;
    if (this.tieneFotoParaToken(alertaId, interno)) {
      vista.fotografias = [rutaFoto, ...vista.fotografias.filter((f) => !FOTO_DATA_URL.test(f) && f !== rutaFoto)];
    }
    return { resultado: 'ok', vista };
  }

  /**
   * HU-10 RF-09: sirve la foto del informe del aviso de falla crítica sin sesión mientras el token sea válido.
   * Si el token está vencido devuelve 'vencido' (410); si no existe o no tiene foto devuelve 'inexistente' (404).
   */
  fotoPorToken(token: string): { resultado: 'ok'; tipo: string; datos: Buffer } | { resultado: 'vencido' } | { resultado: 'inexistente' } {
    if (typeof token !== 'string' || !TOKEN_VALIDO.test(token)) return { resultado: 'inexistente' };
    const alertaId = this.porToken.get(token);
    const interno = alertaId ? this.internos.get(alertaId) : undefined;
    if (!alertaId || !interno || interno.token !== token || interno.emitidoEn === undefined) return { resultado: 'inexistente' };
    if (Date.now() - interno.emitidoEn > VENCIMIENTO_ENLACE_MS) return { resultado: 'vencido' };

    if (interno.foto) {
      return { resultado: 'ok', tipo: interno.foto.tipo, datos: interno.foto.datos };
    }
    if (this.paradas) {
      const p = this.paradas.obtenerFotoPorAlerta(alertaId);
      if (p) {
        interno.foto = p;
        return { resultado: 'ok', tipo: p.tipo, datos: p.datos };
      }
    }
    const dataUrl = interno.vista.fotografias.find((f) => FOTO_DATA_URL.test(f));
    if (dataUrl) {
      const m = FOTO_DATA_URL.exec(dataUrl);
      if (m) {
        const bin = { tipo: m[1], datos: Buffer.from(m[2], 'base64') };
        interno.foto = bin;
        return { resultado: 'ok', tipo: bin.tipo, datos: bin.datos };
      }
    }
    return { resultado: 'inexistente' };
  }

  private tieneFotoParaToken(alertaId: string, interno?: Interno): boolean {
    if (interno?.foto) return true;
    if (this.paradas?.obtenerFotoUrlPorAlerta(alertaId)) return true;
    if (interno?.vista.fotografias.some((f) => FOTO_DATA_URL.test(f))) return true;
    return false;
  }

  /** El estado del aviso de una alerta o informe, o null si no tiene aviso todavía. */
  estadoDe(alertaId: string): AvisoFalla['estado'] | null {
    const aviso = this.avisos.get(alertaId);
    if (aviso) this.sincronizarConProveedor(aviso);
    return aviso?.estado ?? null;
  }

  listar(estado?: string): AvisoDeBandeja[] {
    const todos = [...this.avisos.values()].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
    for (const aviso of todos) this.sincronizarConProveedor(aviso);
    return (estado ? todos.filter((a) => a.estado === estado) : todos).map((a) => this.deBandeja(a));
  }

  obtener(id: string): AvisoDeBandeja {
    return this.deBandeja(this.buscar(id));
  }

  /** Copia del aviso para la API, con quién y cuándo solucionó su falla (HU-20 RF-10); `null` en los dos si la falla no está solucionada. */
  private deBandeja(aviso: AvisoFalla): AvisoDeBandeja {
    const solucion = this.fallas.solucionDe(aviso.alertaId);
    return { ...structuredClone(aviso), solucionadaPor: solucion?.solucionadaPor ?? null, solucionadaEn: solucion?.solucionadaEn ?? null };
  }

  /**
   * HU-20 RF-10: la Secretaría (o el Administrador) cierra sin enviar el aviso de una falla que ya se solucionó. Nada se manda a la ECA ni al
   * Firmante: el aviso pasa a «Cerrado sin enviar» con quién y cuándo, y ya no se puede aprobar ni reintentar. Repetirlo no cambia nada y
   * devuelve el primer cierre. Un aviso ya enviado, o de una falla que todavía no se solucionó, se rechaza (409).
   */
  async cerrarSinEnviar(id: string, quien: { usuario: string }): Promise<AvisoDeBandeja> {
    const aviso = this.buscar(id);
    if (aviso.estado === 'Cerrado sin enviar') return this.deBandeja(aviso);
    if (aviso.estado === 'Enviado') throw new ConflictException('Este aviso ya fue enviado: no se puede cerrar sin enviar.');
    if (!this.fallas.solucionDe(aviso.alertaId)) {
      throw new ConflictException('La falla todavía no está solucionada: sólo se puede cerrar sin enviar el aviso de una falla solucionada.');
    }
    if (this.enviando.get(aviso.alertaId)) throw new ConflictException('Este aviso se está enviando en este momento: esperá a que termine.');
    aviso.estado = 'Cerrado sin enviar';
    aviso.cerradoPor = quien.usuario;
    aviso.cerradoEn = new Date().toISOString();
    this.guardar(aviso.alertaId);
    await this.esperarGuardados();
    return this.deBandeja(aviso);
  }

  /**
   * La Secretaría (o el Administrador) aprueba el aviso: se registra quién y cuándo, y se envían el mensaje privado del chat al Firmante,
   * a nombre de quien aprueba (HU-11 RF-16), el mensaje privado del chat a la ECA (HU-11 RF-20) y el correo con el PDF legal y el enlace al
   * informe a la ECA. Si los dos mensajes y el correo salen, el aviso pasa a «Enviado»; si alguno falla queda «Falló el envío» con el motivo
   * (la aprobación se conserva) y se puede reintentar: sólo se vuelve a mandar lo que no salió. Ya no sale ningún WhatsApp.
   */
  async aprobar(id: string, quien: QuienAprueba, destinos: DestinosAviso = {}): Promise<AvisoDeBandeja> {
    const aviso = this.buscar(id);
    if (aviso.estado === 'Enviado') {
      throw new ConflictException('Este aviso ya fue aprobado y enviado.');
    }
    if (aviso.estado === 'Cerrado sin enviar') throw new ConflictException(MENSAJE_CERRADO);
    await this.mientrasSeEnvia(aviso, () => this.enviarAviso(aviso, quien, destinos));
    return this.deBandeja(aviso);
  }

  /** Marca el aviso como «enviándose» mientras dura `trabajo` (HU-20 RF-10): un cierre sin enviar que llegue en el medio se rechaza. */
  private async mientrasSeEnvia(aviso: AvisoFalla, trabajo: () => Promise<void>): Promise<void> {
    this.enviando.set(aviso.alertaId, (this.enviando.get(aviso.alertaId) ?? 0) + 1);
    try {
      await trabajo();
    } finally {
      const quedan = (this.enviando.get(aviso.alertaId) ?? 1) - 1;
      if (quedan > 0) this.enviando.set(aviso.alertaId, quedan);
      else this.enviando.delete(aviso.alertaId);
    }
  }

  private async enviarAviso(aviso: AvisoFalla, quien: QuienAprueba, destinos: DestinosAviso): Promise<void> {
    aviso.aprobadoPor ??= quien.usuario;
    aviso.aprobadoEn ??= new Date().toISOString();

    // HU-11 RF-06: el enlace del mensaje lleva un token aleatorio de 256 bits y vence a los 7 días de emitido (se renueva al reintentar).
    const interno = this.internos.get(aviso.alertaId)!;
    interno.token ??= randomBytes(32).toString('base64url');
    this.porToken.set(interno.token, aviso.alertaId);
    interno.emitidoEn = Date.now();
    aviso.enlaceVenceEn = new Date(interno.emitidoEn + VENCIMIENTO_ENLACE_MS).toISOString();
    const enlace = `${this.appUrl}/api/informe-aviso/${interno.token}`;
    aviso.enlace = enlace;
    const yaSalio = (canal: CanalAviso) => aviso.envios.some((e) => e.canal === canal && e.ok);

    // HU-11 RF-16: el Firmante recibe el aviso por el chat. Un reintento no repite el mensaje que ya salió.
    if (!yaSalio('chat_firmante')) {
      aviso.envios.push(await this.enviarPorChat(aviso, quien, enlace));
    }

    // HU-11 RF-20: la ECA lo recibe también por el chat (a cada usuario suyo), además de su Portal y del correo. Un reintento no lo repite si ya salió.
    if (!yaSalio('chat_eca')) {
      aviso.envios.push(...(await this.enviarPorChatALaEca(aviso, quien, enlace)));
    }

    if (!yaSalio('email_eca')) {
      const emailDestino = await this.resolverEmailEca(aviso, destinos.emailEca);
      aviso.envios.push(await this.enviarCorreoConPdfLegal(aviso, emailDestino, enlace));
    }

    aviso.estado = this.estadoTrasEnviar(aviso);
    this.guardar(aviso.alertaId);
    await this.esperarGuardados();
  }

  /**
   * «Enviado» sólo si salieron el mensaje del chat al Firmante y el de la ECA y el correo a la ECA no falló; si no, «Falló el envío».
   * Un aviso aprobado antes de HU-11 RF-20 no tiene ningún envío por el chat a la ECA (no existía): no se le exige.
   */
  private estadoTrasEnviar(aviso: AvisoFalla): AvisoFalla['estado'] {
    const chatOk = aviso.envios.some((e) => e.canal === 'chat_firmante' && e.ok);
    const delChatEca = aviso.envios.filter((e) => e.canal === 'chat_eca');
    const chatEcaOk = delChatEca.length === 0 || delChatEca.some((e) => e.ok);
    const emailFallo = aviso.constanciaEmailLegal?.estado === 'Envío fallido';
    return chatOk && chatEcaOk && !emailFallo ? 'Enviado' : 'Falló el envío';
  }

  /**
   * HU-11 RF-16: le manda el aviso al Firmante del edificio como un mensaje privado del chat, desde el usuario de quien aprobó, con la etiqueta
   * del edificio y del equipo (HU-19 RF-07), el detalle de la falla y el enlace al informe. Nunca lanza: si no sale, devuelve el envío fallido
   * con el motivo escrito para que figure en la bandeja y se pueda reintentar.
   */
  private async enviarPorChat(aviso: AvisoFalla, quien: QuienAprueba, enlace: string): Promise<EnvioAviso> {
    const fecha = new Date().toISOString();
    const fallo = (motivo: string, destino = aviso.firmanteUsername || 'Firmante'): EnvioAviso => ({ canal: 'chat_firmante', destino, ok: false, estado: 'Envío fallido', motivo, fecha });
    if (!this.chat || !this.usuarios) return fallo('El chat interno no está disponible en este servidor.');
    if (!aviso.firmanteUsername) return fallo('El edificio no tiene un Firmante asignado.');
    try {
      const firmante = await this.usuarios.buscarPorUsuario(aviso.firmanteUsername);
      if (!firmante || firmante.rol !== 'firmante' || !firmante.activo) return fallo('El Firmante no tiene usuario en el chat.');
      const destino = `${firmante.nombre} (${firmante.usuario})`;

      const remitente = await this.usuarioQueAprueba(quien);
      if (!remitente) return fallo('No se encontró el usuario de quien aprobó el aviso para mandar el mensaje.', destino);

      const edificio = await this.consorcioDelAviso(aviso);
      const mensaje = await this.mandarAlChat(aviso, remitente, firmante.id, enlace, edificio);
      return { canal: 'chat_firmante', destino, ok: true, estado: 'enviado', fecha, mensajeChatId: mensaje.id };
    } catch (err) {
      return fallo(err instanceof Error && err.message ? err.message : 'No se pudo mandar el mensaje por el chat.');
    }
  }

  /**
   * HU-11 RF-20: le manda el aviso a la ECA del edificio como un mensaje privado del chat a **cada usuario activo de esa ECA**, desde el usuario de quien
   * aprobó, con el mismo texto que recibe el Firmante (la etiqueta del edificio y del equipo, el detalle de la falla y el enlace al informe). Devuelve un
   * envío por usuario. Si la ECA no tiene usuario en el chat, o no se puede mandar, devuelve un envío fallido con el motivo escrito: el aviso no se pierde,
   * sigue por el Portal y por el correo, y la Secretaría puede reintentar. Nunca lanza. El aviso cuenta el mensaje a la ECA como salido si le llegó a
   * alguno de sus usuarios.
   */
  private async enviarPorChatALaEca(aviso: AvisoFalla, quien: QuienAprueba, enlace: string): Promise<EnvioAviso[]> {
    const fecha = new Date().toISOString();
    const fallo = (motivo: string, destino = aviso.eca.trim() || 'ECA'): EnvioAviso[] => [{ canal: 'chat_eca', destino, ok: false, estado: 'Envío fallido', motivo, fecha }];
    if (!this.chat || !this.usuarios) return fallo('El chat interno no está disponible en este servidor.');
    const empresa = aviso.eca.trim();
    if (!empresa) return fallo('El edificio no tiene una ECA asignada.');
    try {
      // Los usuarios de la ECA son los de su empresa, con el nombre exacto (igual que el aislamiento entre ECA, HU-15)
      const usuariosDeLaEca = (await this.usuarios.listar()).filter((u) => u.rol === 'eca' && u.activo && (u.eca ?? '').trim() === empresa);
      if (usuariosDeLaEca.length === 0) return fallo('La ECA no tiene usuario en el chat.', empresa);

      const remitente = await this.usuarioQueAprueba(quien);
      if (!remitente) return fallo('No se encontró el usuario de quien aprobó el aviso para mandar el mensaje.', empresa);
      const edificio = await this.consorcioDelAviso(aviso);

      const envios: EnvioAviso[] = [];
      for (const u of usuariosDeLaEca) {
        const destino = `${u.nombre} (${u.usuario})`;
        try {
          const mensaje = await this.mandarAlChat(aviso, remitente, u.id, enlace, edificio);
          envios.push({ canal: 'chat_eca', destino, ok: true, estado: 'enviado', fecha, mensajeChatId: mensaje.id });
        } catch (err) {
          envios.push({ canal: 'chat_eca', destino, ok: false, estado: 'Envío fallido', motivo: err instanceof Error && err.message ? err.message : 'No se pudo mandar el mensaje por el chat.', fecha });
        }
      }
      return envios;
    } catch (err) {
      return fallo(err instanceof Error && err.message ? err.message : 'No se pudo mandar el mensaje por el chat.');
    }
  }

  /**
   * El mensaje privado del aviso (HU-11 RF-16 y RF-20): el mismo texto para el Firmante y para la ECA, con la etiqueta del edificio y del equipo
   * (HU-19 RF-07) si el edificio está en la base. La etiqueta es un adorno: si el chat no la acepta, el mensaje sale igual sin ella.
   */
  private async mandarAlChat(aviso: AvisoFalla, remitente: UsuarioAutenticado, destinatarioId: string, enlace: string, edificio: { id: string } | null) {
    const detalle = aviso.detalle.length > 1200 ? `${aviso.detalle.slice(0, 1197)}...` : aviso.detalle;
    const contenido = [
      '🚨 Falla crítica aprobada por la Secretaría',
      `Edificio: ${aviso.direccion} (${aviso.consorcio})`,
      `Equipo: ${aviso.equipo}`,
      `Falla: ${detalle}`,
      `Informe (sin contraseña, vence en 7 días): ${enlace}`,
      `Aprobó: ${aviso.aprobadoPor ?? remitente.usuario}`,
    ].join('\n');
    const enviar = (conEtiqueta: boolean) =>
      this.chat!.enviarMensaje(
        {
          tipoSala: 'directo',
          destinatarioId,
          contenido: contenido.slice(0, LIMITE_CONTENIDO),
          ...(conEtiqueta && edificio ? { consorcioId: edificio.id, maquinaRef: aviso.equipo.slice(0, LIMITE_MAQUINA) } : {}),
        },
        remitente,
      );
    try {
      return await enviar(true);
    } catch (err) {
      // La etiqueta del edificio es un adorno: si el chat no la acepta, un aviso de falla crítica no puede quedar sin salir por eso.
      if (!edificio) throw err;
      return enviar(false);
    }
  }

  /** El usuario con el que sale el mensaje: el que aprobó, con su id y rol; si no vinieron, se lo busca por su usuario. */
  private async usuarioQueAprueba(quien: QuienAprueba): Promise<UsuarioAutenticado | null> {
    if (quien.id && quien.rol) return { id: quien.id, usuario: quien.usuario, rol: quien.rol, eca: quien.eca ?? null };
    const u = await this.usuarios?.buscarPorUsuario(quien.usuario);
    return u ? { id: u.id, usuario: u.usuario, rol: u.rol, eca: u.eca } : null;
  }

  /**
   * El edificio del aviso para etiquetar el mensaje, por su dirección **exacta** (una dirección que es prefijo de otra no alcanza: la etiqueta
   * rotularía mal). Si no se lo encuentra, el mensaje sale igual, sin etiqueta y con el edificio escrito en el texto.
   */
  private async consorcioDelAviso(aviso: AvisoFalla): Promise<{ id: string } | null> {
    if (!this.consorcios) return null;
    try {
      const dirNorm = aviso.direccion.trim().toLowerCase();
      const exacto = (await this.consorcios.listar()).find((c) => c.direccion.trim().toLowerCase() === dirNorm);
      return exacto ? { id: exacto.id } : null;
    } catch {
      return null;
    }
  }

  /** Genera el PDF formal MAICON S.R.L. para el aviso (con membrete, datos del edificio/máquina, fallas y fotos adjuntas). */
  async generarPdfLegal(id: string): Promise<PdfLegalGenerado> {
    const aviso = this.buscar(id);
    const interno = this.internos.get(aviso.alertaId)!;
    return this.pdfService.generarPdf({
      avisoId: aviso.id,
      alertaId: aviso.alertaId,
      consorcio: interno.vista.consorcio,
      direccion: interno.vista.direccion,
      equipo: interno.vista.equipo,
      eca: interno.vista.eca,
      fechaDeteccion: interno.vista.fecha,
      fallas: interno.vista.detalle,
      observaciones: interno.vista.observaciones,
      fotografias: interno.vista.fotografias,
      aprobadoPor: aviso.aprobadoPor,
      aprobadoEn: aviso.aprobadoEn,
      enlaceInforme: aviso.enlace,
    });
  }

  /**
   * Reintenta el envío del email legal con PDF adjunto a la ECA para un aviso ya aprobado cuyo correo falló
   * (HU-06 RF-02, criterio 4). No permite enviar antes de la aprobación de la Secretaría.
   */
  async reintentarEmail(id: string, destinos: DestinosAviso = {}): Promise<AvisoDeBandeja> {
    const aviso = this.buscar(id);
    if (aviso.estado === 'Cerrado sin enviar') throw new ConflictException(MENSAJE_CERRADO);
    if (!aviso.aprobadoPor || !aviso.aprobadoEn) {
      throw new ConflictException(
        'El aviso todavía está pendiente de revisión: la Secretaría debe aprobarlo antes de enviar el correo legal a la ECA.',
      );
    }
    if (aviso.envios.some((e) => e.canal === 'email_eca' && e.ok)) {
      throw new ConflictException('El correo con PDF legal a la ECA ya fue enviado exitosamente para este aviso.');
    }

    const enlace = aviso.enlace ?? `${this.appUrl}${aviso.enlaceInforme}`;
    await this.mientrasSeEnvia(aviso, async () => {
      const emailDestino = await this.resolverEmailEca(aviso, destinos.emailEca);
      aviso.envios.push(await this.enviarCorreoConPdfLegal(aviso, emailDestino, enlace));

      aviso.estado = this.estadoTrasEnviar(aviso);
      this.guardar(aviso.alertaId);
      await this.esperarGuardados();
    });
    return this.deBandeja(aviso);
  }

  private async resolverEmailEca(aviso: AvisoFalla, emailExplicito?: string): Promise<string> {
    if (emailExplicito && emailExplicito.trim()) return emailExplicito.trim();
    if (this.consorcios) {
      try {
        const [edificios, roles] = await Promise.all([
          this.consorcios.listar(),
          this.consorcios.listarRoles(),
        ]);
        const dirNorm = aviso.direccion.trim().toLowerCase();
        const consorcioMatch = edificios.find((c) => {
          const cDir = c.direccion.trim().toLowerCase();
          return cDir === dirNorm || dirNorm.startsWith(cDir) || cDir.startsWith(dirNorm);
        });
        if (consorcioMatch) {
          const rolEdificio = roles.find((r) => r.consorcioId === consorcioMatch.id);
          if (rolEdificio?.eca?.email?.trim()) return rolEdificio.eca.email.trim();
        }
        const ecaNorm = aviso.eca.trim().toLowerCase();
        const porEca = roles.find((r) => r.eca?.nombre.trim().toLowerCase() === ecaNorm && r.eca.email?.trim());
        if (porEca?.eca?.email?.trim()) return porEca.eca.email.trim();
      } catch {
        // Si la consulta de consorcios falla, se usa el destino provisorio sin frenar el flujo.
      }
    }
    return DESTINOS_PROVISORIOS.emailEca;
  }

  private async enviarCorreoConPdfLegal(aviso: AvisoFalla, destino: string, enlace: string): Promise<EnvioAviso> {
    const fecha = new Date().toISOString();
    const intentosPrevios = aviso.constanciaEmailLegal?.intentos ?? 0;
    const pdf = await this.generarPdfLegal(aviso.id);
    const remitente = (this.mailer as { remitente?: string }).remitente ?? 'notificaciones@maicon.com.ar';
    const asunto = `Falla crítica en ${aviso.direccion} — Notificación Formal MAICON S.R.L.`;
    const cuerpo = [
      `Estimada ECA ${aviso.eca},`,
      '',
      `Se notifica formalmente una falla crítica detectada en ${aviso.equipo} (${aviso.direccion}, ${aviso.consorcio}):`,
      `${aviso.detalle}.`,
      '',
      'Se adjunta el PDF legal con membrete de MAICON S.R.L. para el deslinde de responsabilidad.',
      `Informe técnico en línea: ${enlace}`,
      '',
      `Aprobado por Secretaría: ${aviso.aprobadoPor ?? 'Secretaría'} (${aviso.aprobadoEn ?? fecha})`,
    ].join('\n');

    if (!this.mailer.habilitado) {
      await this.mailer.enviar(destino, asunto, cuerpo, [
        { filename: pdf.filename, content: pdf.buffer, contentType: pdf.mimeType },
      ]);
      aviso.constanciaEmailLegal = {
        estado: 'No configurado',
        destino,
        remitente,
        fecha,
        archivoPdf: pdf.filename,
        pdfSha256: pdf.sha256,
        tamanoBytes: pdf.buffer.length,
        intentos: intentosPrevios + 1,
        motivo: 'El correo no está configurado (SMTP).',
      };
      return {
        canal: 'email_eca',
        destino,
        ok: false,
        estado: 'no_configurado',
        motivo: 'El correo no está configurado (SMTP).',
        fecha,
        archivoPdf: pdf.filename,
        pdfSha256: pdf.sha256,
      };
    }

    try {
      await this.mailer.enviar(destino, asunto, cuerpo, [
        { filename: pdf.filename, content: pdf.buffer, contentType: pdf.mimeType },
      ]);
      aviso.constanciaEmailLegal = {
        estado: 'Enviado',
        destino,
        remitente,
        fecha,
        archivoPdf: pdf.filename,
        pdfSha256: pdf.sha256,
        tamanoBytes: pdf.buffer.length,
        intentos: intentosPrevios + 1,
      };
      return {
        canal: 'email_eca',
        destino,
        ok: true,
        estado: 'enviado',
        fecha,
        archivoPdf: pdf.filename,
        pdfSha256: pdf.sha256,
      };
    } catch (err) {
      const motivo = err instanceof Error ? err.message : 'No se pudo enviar el correo';
      aviso.constanciaEmailLegal = {
        estado: 'Envío fallido',
        destino,
        remitente,
        fecha,
        archivoPdf: pdf.filename,
        pdfSha256: pdf.sha256,
        tamanoBytes: pdf.buffer.length,
        intentos: intentosPrevios + 1,
        motivo,
      };
      return {
        canal: 'email_eca',
        destino,
        ok: false,
        estado: 'Envío fallido',
        motivo,
        fecha,
        archivoPdf: pdf.filename,
        pdfSha256: pdf.sha256,
      };
    }
  }

  private buscar(id: string): AvisoFalla {
    const aviso = [...this.avisos.values()].find((a) => a.id === id || a.alertaId === id);
    if (!aviso) throw new NotFoundException('Aviso no encontrado');
    this.sincronizarConProveedor(aviso);
    return aviso;
  }

  /**
   * HU-11 RF-14: un WhatsApp que salió bien («aceptado» por el proveedor) puede fallar después, cuando el proveedor avisa que no lo
   * entregó (HU-11 RF-09). Ese envío pasa a fallido y, si el aviso figuraba «Enviado», vuelve a «Falló el envío»: la Secretaría lo ve en
   * la bandeja sin abrir cada aviso y puede reintentar, que vuelve a mandar sólo lo que no salió. Un envío entregado o leído no cambia.
   */
  private sincronizarConProveedor(aviso: AvisoFalla): void {
    let fallo = false;
    for (const envio of aviso.envios) {
      if (!envio.ok || !envio.idMensaje || envio.canal === 'email_eca' || envio.canal === 'chat_firmante' || envio.canal === 'chat_eca') continue;
      const registro = this.whatsapp.registroDeMensaje(envio.idMensaje);
      if (registro?.estadoEntrega !== 'fallido') continue;
      envio.ok = false;
      envio.estado = 'fallido';
      envio.motivo = registro.motivo ?? 'El proveedor informó que el mensaje no se entregó';
      envio.falloInformadoEn = registro.estadoActualizadoEn ?? new Date().toISOString();
      fallo = true;
    }
    if (fallo && aviso.estado === 'Enviado') aviso.estado = 'Falló el envío';
    if (fallo) this.guardar(aviso.alertaId);
  }
}
