import { INestApplication } from '@nestjs/common';
import { InMemoryUsuariosRepository, UsuariosRepository } from '../src/auth/usuarios.repository';
import { ChatRepository, InMemoryChatRepository, ROLES_DEL_CHAT } from '../src/chat/chat.repository';
import { MensajeChat } from '../src/chat/chat.types';
import { ECA_DE_EJEMPLO } from './avisos-chat-doble';

/**
 * HU-11 RF-16: al aprobar un aviso el Firmante lo recibe por el chat. Las pruebas por HTTP que aprueban avisos necesitan que el Firmante del
 * equipo de ejemplo («gonza») tenga usuario y que el chat en memoria lo tenga entre sus contactos: esto lo deja listo (y no pisa nada si ya está).
 * Desde HU-11 RF-20 la ECA también lo recibe por el chat: si la ECA del equipo de ejemplo («Conservación Porteña S.R.L.») no tiene ningún usuario, se crea
 * uno, y los usuarios de ECA quedan entre los contactos (con su empresa). Con `conEca: false` no se crea ni se deja a ninguna ECA como contacto: la ECA
 * del edificio no tiene usuario en el chat.
 * Devuelve el usuario del Firmante y el de la ECA, para buscar después el mensaje que le llegó a cada uno.
 */
export async function prepararChatDeAvisos(
  app: INestApplication,
  firmante = 'gonza',
  opciones: { conEca?: boolean } = {},
): Promise<{ id: string; usuario: string; eca: { id: string; usuario: string } | null }> {
  const conEca = opciones.conEca ?? true;
  const usuarios = app.get(UsuariosRepository) as InMemoryUsuariosRepository;
  let f = await usuarios.buscarPorUsuario(firmante);
  if (!f) f = await usuarios.crear({ usuario: firmante, nombre: `Firmante ${firmante}`, rol: 'firmante', passwordHash: 'sin-clave', eca: null });
  let todos = await usuarios.listar();
  let usuarioEca = todos.find((u) => u.rol === 'eca' && u.activo && u.eca === ECA_DE_EJEMPLO);
  if (conEca && !usuarioEca) {
    usuarioEca = (await usuarios.crear({ usuario: 'eca.avisos@e2e', nombre: 'ECA de los avisos', rol: 'eca', passwordHash: 'sin-clave', eca: ECA_DE_EJEMPLO })) ?? undefined;
    todos = await usuarios.listar();
  }
  const chat = app.get(ChatRepository) as InMemoryChatRepository;
  chat.setContactos(
    todos
      .filter((u) => u.activo && ROLES_DEL_CHAT.includes(u.rol) && (conEca || u.rol !== 'eca'))
      .map((u) => ({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, ...(u.rol === 'eca' ? { eca: u.eca } : {}) })),
  );
  return { id: f!.id, usuario: f!.usuario, eca: conEca && usuarioEca ? { id: usuarioEca.id, usuario: usuarioEca.usuario } : null };
}

/** Lo que el Firmante tiene en su conversación privada con quien aprobó el aviso (de más viejo a más nuevo). */
export async function mensajesDelAvisoAlFirmante(app: INestApplication, firmanteId: string, aprobadorId: string): Promise<MensajeChat[]> {
  const chat = app.get(ChatRepository) as InMemoryChatRepository;
  return (await chat.listarMensajes(aprobadorId, firmanteId)).mensajes;
}

/** Lo que la ECA tiene en su conversación privada con quien aprobó el aviso (HU-11 RF-20), de más viejo a más nuevo. */
export async function mensajesDelAvisoALaEca(app: INestApplication, ecaId: string, aprobadorId: string): Promise<MensajeChat[]> {
  const chat = app.get(ChatRepository) as InMemoryChatRepository;
  return (await chat.listarMensajes(aprobadorId, ecaId)).mensajes;
}

/** El enlace sin contraseña del aviso (con su token) que viaja en un texto, o null si no hay. */
export const enlaceDelAviso = (texto: string): string | null => /https?:\/\/\S+\/api\/informe-aviso\/[A-Za-z0-9_-]{43}/.exec(texto)?.[0] ?? null;
