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
 * chat falle con ese error, `sinFirmante` quita al Firmante de los usuarios (no tiene usuario en el chat) y `rechazaEtiqueta` hace que el chat no
 * acepte un mensaje con la etiqueta del edificio.
 */
export function chatDePrueba(opciones: { firmante?: string | null; aprobadores?: string[] } = {}) {
  const firmante = opciones.firmante === undefined ? 'gonza' : opciones.firmante;
  const aprobadores = opciones.aprobadores ?? ['sec1', 'sec2', 'secretaria', 'administrador'];
  const mensajes: MensajeDeAviso[] = [];
  const estado: { error: Error | null; sinFirmante: boolean; rechazaEtiqueta: boolean } = { error: null, sinFirmante: false, rechazaEtiqueta: false };
  const usuario = (u: string, rol: UsuarioGuardado['rol']): UsuarioGuardado => ({
    id: `id-${u}`, usuario: u, nombre: `Nombre ${u}`, rol, passwordHash: 'x', activo: true, sesionesRevocadasEn: null, eca: null, telefono: null, email: null, zona: null,
  }) as UsuarioGuardado;
  const usuarios = {
    buscarPorUsuario: async (u: string) => {
      if (firmante && !estado.sinFirmante && u === firmante) return usuario(u, 'firmante');
      return aprobadores.includes(u) ? usuario(u, u === 'administrador' ? 'administrador' : 'secretaria') : null;
    },
  } as unknown as UsuariosRepository;
  const chat = {
    enviarMensaje: async (dto: CrearMensajeDto, de: { id: string; usuario: string }): Promise<MensajeChat> => {
      if (estado.error) throw estado.error;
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
