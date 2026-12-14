import { UsuarioGuardado } from '../src/auth/auth.types';
import { UsuariosRepository } from '../src/auth/usuarios.repository';
import { ChatService } from '../src/chat/chat.service';
import { CrearMensajeDto, MensajeChat } from '../src/chat/chat.types';

/** Un mensaje que el aviso mandó por el chat, tal como lo recibió el servicio del chat. */
export interface MensajeDeAviso {
  id: string;
  contenido: string;
  deUsuario: string;
  deId: string;
  aId: string;
  consorcioId: string | null;
  maquinaRef: string | null;
}

/**
 * HU-11 RF-16, para las pruebas del servicio de avisos sin levantar la aplicación: un chat y unos usuarios de mentira.
 * `usuarios` sabe de un Firmante («gonza» por defecto) y de quienes aprueban. Con `estado` se cambia en medio de una prueba: `error` hace que el
 * chat falle con ese error, `sinFirmante` quita al Firmante de los usuarios (no tiene usuario en el chat), `sinEca` quita a los usuarios de la ECA
 * (HU-11 RF-20: la ECA no tiene usuario en el chat), `errorAlEca` hace que el chat falle al mandarle a cualquier usuario de la ECA, `usuarioQueFalla` solo a ese usuario de la ECA, y `rechazaEtiqueta`
 * hace que el chat no acepte un mensaje con la etiqueta del edificio. `ecas` son los usuarios de la ECA del equipo de ejemplo
 * («Conservación Porteña S.R.L.», la de MAQ-CORRIENTES-M1): por defecto uno.
 */
export const ECA_DE_EJEMPLO = 'Conservación Porteña S.R.L.';

export function chatDePrueba(opciones: { firmante?: string | null; aprobadores?: string[]; ecas?: string[]; eca?: string } = {}) {
  const firmante = opciones.firmante === undefined ? 'gonza' : opciones.firmante;
  const aprobadores = opciones.aprobadores ?? ['sec1', 'sec2', 'secretaria', 'administrador'];
  const ecas = opciones.ecas ?? ['eca.porteña'];
  const empresa = opciones.eca ?? ECA_DE_EJEMPLO;
  const mensajes: MensajeDeAviso[] = [];
  const estado: { error: Error | null; sinFirmante: boolean; sinEca: boolean; errorAlEca: Error | null; usuarioQueFalla: string | null; rechazaEtiqueta: boolean } = {
    error: null, sinFirmante: false, sinEca: false, errorAlEca: null, usuarioQueFalla: null, rechazaEtiqueta: false,
  };
  const usuario = (u: string, rol: UsuarioGuardado['rol'], eca: string | null = null): UsuarioGuardado => ({
    id: `id-${u}`, usuario: u, nombre: `Nombre ${u}`, rol, passwordHash: 'x', activo: true, sesionesRevocadasEn: null, eca, telefono: null, email: null, zona: null,
  }) as UsuarioGuardado;
  const usuarios = {
    buscarPorUsuario: async (u: string) => {
      if (firmante && !estado.sinFirmante && u === firmante) return usuario(u, 'firmante');
      return aprobadores.includes(u) ? usuario(u, u === 'administrador' ? 'administrador' : 'secretaria') : null;
    },
    listar: async () => (estado.sinEca ? [] : ecas.map((u) => usuario(u, 'eca', empresa))),
  } as unknown as UsuariosRepository;
  const chat = {
    enviarMensaje: async (dto: CrearMensajeDto, de: { id: string; usuario: string }): Promise<MensajeChat> => {
      if (estado.error) throw estado.error;
      if (estado.errorAlEca && dto.destinatarioId?.startsWith('id-eca')) throw estado.errorAlEca;
      if (estado.usuarioQueFalla && dto.destinatarioId === `id-${estado.usuarioQueFalla}`) throw new Error('El chat no pudo entregarle el mensaje a ese usuario.');
      if (estado.rechazaEtiqueta && dto.consorcioId) throw new Error('El edificio elegido no existe o no está disponible para vos.');
      const m: MensajeDeAviso = { id: `msg-${mensajes.length + 1}`, contenido: dto.contenido, deUsuario: de.usuario, deId: de.id, aId: dto.destinatarioId ?? '', consorcioId: dto.consorcioId ?? null, maquinaRef: dto.maquinaRef ?? null };
      mensajes.push(m);
      return { id: m.id } as MensajeChat;
    },
  } as unknown as ChatService;
  return { chat, usuarios, mensajes, estado };
}

/** El enlace sin contraseña del aviso, con su token, dentro de un texto. */
export const tokenDelEnlace = (texto: string): string | null => /\/api\/informe-aviso\/([A-Za-z0-9_-]+)/.exec(texto)?.[1] ?? null;
