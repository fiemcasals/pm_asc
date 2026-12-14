import type { Rol } from '../auth/auth.types';

/** Aviso de una falla crítica a la ECA y al Firmante: nada sale hasta que la Secretaría lo aprueba (HU-11 RF-05). */
export type EstadoAviso = 'Pendiente de revisión' | 'Enviado' | 'Falló el envío' | 'Cerrado sin enviar';

/**
 * Por dónde sale un aviso. Desde HU-11 RF-16 el Firmante lo recibe por el chat interno (`chat_firmante`) y la ECA por correo (`email_eca`) y por su
 * Portal; desde HU-11 RF-20 la ECA lo recibe además por un mensaje privado del chat (`chat_eca`, uno por cada usuario de la ECA). Los dos canales de
 * WhatsApp ya no se usan: quedan sólo para leer los envíos viejos (la tarea siguiente los retira).
 */
export type CanalAviso = 'chat_firmante' | 'chat_eca' | 'whatsapp_eca' | 'whatsapp_firmante' | 'email_eca';

export interface EnvioAviso {
  canal: CanalAviso;
  destino: string;
  ok: boolean;
  /** entregado / enviado / Envío fallido / no_configurado (como informa el proveedor o el correo). */
  estado: string;
  motivo?: string;
  fecha: string;
  /** Id del mensaje que devolvió el proveedor de WhatsApp (wamid o SM): con él se sigue el estado real del envío (HU-11 RF-14). Sólo en los envíos viejos. */
  idMensaje?: string;
  /** Id del mensaje privado del chat con el que le llegó el aviso al Firmante (canal `chat_firmante`) o a un usuario de la ECA (canal `chat_eca`). */
  mensajeChatId?: string;
  /** Cuándo el proveedor informó que este envío, ya aceptado, no se entregó (HU-11 RF-14). */
  falloInformadoEn?: string;
  /** Archivo PDF legal adjunto cuando el canal es `email_eca`. */
  archivoPdf?: string;
  pdfSha256?: string;
}

/** Constancia del envío del PDF legal MAICON S.R.L. por correo a la ECA (HU-06 RF-02). */
export interface ConstanciaEmailLegal {
  estado: 'Enviado' | 'Envío fallido' | 'No configurado';
  destino: string;
  remitente: string;
  fecha: string;
  archivoPdf: string;
  pdfSha256: string;
  tamanoBytes: number;
  intentos: number;
  motivo?: string;
}

export interface AvisoFalla {
  id: string;
  /** El informe de falla crítica (o la alerta de la máquina) que lo originó. */
  alertaId: string;
  maquinaId: string;
  consorcio: string;
  direccion: string;
  equipo: string;
  eca: string;
  firmanteUsername: string;
  detalle: string;
  enlaceInforme: string;
  estado: EstadoAviso;
  creadoEn: string;
  /** Quién aprobó el envío y cuándo (HU-11 RF-05, criterio 4). */
  aprobadoPor: string | null;
  aprobadoEn: string | null;
  /** Hasta cuándo sirve el enlace del informe que va en el aviso (7 días desde el envío); null mientras no se envió (HU-11 RF-06). */
  enlaceVenceEn: string | null;
  /** El enlace del informe que viaja en el aviso; sólo lo ven la Secretaría y el Administrador (si un envío falla se puede mandar a mano). */
  enlace: string | null;
  /** Constancia formal del envío del PDF legal MAICON S.R.L. por email a la ECA (HU-06 RF-02). */
  constanciaEmailLegal: ConstanciaEmailLegal | null;
  /** Quién cerró el aviso sin enviarlo y cuándo (HU-20 RF-10); null mientras no se cerró. Los avisos guardados antes de esta tarea no lo traen. */
  cerradoPor?: string | null;
  cerradoEn?: string | null;
  /** Cada envío intentado al aprobar (el mensaje del chat al Firmante, el de cada usuario de la ECA y el correo a la ECA; los de WhatsApp son de antes de HU-11 RF-16). */
  envios: EnvioAviso[];
}

/**
 * Lo que devuelve la API de la bandeja: el aviso y, si su falla ya se dio por solucionada, quién y cuándo (HU-20 RF-10). Esos dos datos no se
 * guardan en el aviso: se leen de la falla cada vez, así la bandeja los muestra apenas se marca la solución, sin tocar el aviso.
 */
export interface AvisoDeBandeja extends AvisoFalla {
  solucionadaPor: string | null;
  solucionadaEn: string | null;
}

/** Destinos que se pueden indicar al aprobar; sin ellos se usan los provisorios (todavía no hay agenda de contactos por ECA). */
export interface DestinosAviso {
  /** Ya no se usa: el aviso al Firmante va por el chat (HU-11 RF-16). Se acepta y se ignora para no romper a quien todavía lo manda. */
  telefonoEca?: string;
  /** Ya no se usa: el aviso al Firmante va por el chat (HU-11 RF-16). Se acepta y se ignora para no romper a quien todavía lo manda. */
  telefonoFirmante?: string;
  emailEca?: string;
}

/** Quién aprueba el aviso: con su `id` y `rol` el mensaje del chat sale a su nombre; sin ellos se lo busca por su usuario. */
export interface QuienAprueba {
  usuario: string;
  id?: string;
  rol?: Rol;
  eca?: string | null;
}

export const DESTINOS_PROVISORIOS = {
  telefonoEca: '+5491144009988',
  telefonoFirmante: '+5491155000001',
  emailEca: 'avisos-eca@maicon.com.ar',
} as const;

/** El enlace del aviso vence a los 7 días del envío (HU-11 RF-06). */
export const VENCIMIENTO_ENLACE_MS = 7 * 24 * 60 * 60 * 1000;
