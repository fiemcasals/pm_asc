import { INestApplication } from '@nestjs/common';
import { InMemoryUsuariosRepository, UsuariosRepository } from '../src/auth/usuarios.repository';
import { ChatRepository, InMemoryChatRepository, ROLES_INTERNOS_DEL_CHAT } from '../src/chat/chat.repository';
import { MensajeChat } from '../src/chat/chat.types';

/**
 * HU-11 RF-16: al aprobar un aviso el Firmante lo recibe por el chat. Las pruebas por HTTP que aprueban avisos necesitan que el Firmante del
 * equipo de ejemplo («gonza») tenga usuario y que el chat en memoria lo tenga entre sus contactos: esto lo deja listo (y no pisa nada si ya está).
 * Devuelve el usuario del Firmante, para buscar después el mensaje que le llegó.
 */
export async function prepararChatDeAvisos(app: INestApplication, firmante = 'gonza'): Promise<{ id: string; usuario: string }> {
  const usuarios = app.get(UsuariosRepository) as InMemoryUsuariosRepository;
  let f = await usuarios.buscarPorUsuario(firmante);
  if (!f) f = await usuarios.crear({ usuario: firmante, nombre: `Firmante ${firmante}`, rol: 'firmante', passwordHash: 'sin-clave', eca: null });
  const chat = app.get(ChatRepository) as InMemoryChatRepository;
  const todos = await usuarios.listar();
  chat.setContactos(todos.filter((u) => u.activo && ROLES_INTERNOS_DEL_CHAT.includes(u.rol)).map((u) => ({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol })));
  return { id: f!.id, usuario: f!.usuario };
}

/** Lo que el Firmante tiene en su conversación privada con quien aprobó el aviso (de más viejo a más nuevo). */
export async function mensajesDelAvisoAlFirmante(app: INestApplication, firmanteId: string, aprobadorId: string): Promise<MensajeChat[]> {
  const chat = app.get(ChatRepository) as InMemoryChatRepository;
  return (await chat.listarMensajes(aprobadorId, firmanteId)).mensajes;
}

/** El enlace sin contraseña del aviso (con su token) que viaja en un texto, o null si no hay. */
export const enlaceDelAviso = (texto: string): string | null => /https?:\/\/\S+\/api\/informe-aviso\/[A-Za-z0-9_-]{43}/.exec(texto)?.[0] ?? null;
