import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { UsuarioAutenticado } from '../src/auth/auth.types';
import { InMemoryChatRepository } from '../src/chat/chat.repository';
import { ChatService } from '../src/chat/chat.service';
import { ContactoChat } from '../src/chat/chat.types';

// HU-19 RF-12 — la ECA entra al chat, solo en privado: con quién habla, qué no ve nunca (el grupo general, otra ECA) y que la regla vale en los dos sentidos.
// Dos ECA, cada una con un edificio y su terna (un Técnico de Calle y un Firmante), más la Secretaría y el Administrador.

const id = (n: number): string => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const CONTACTOS: Record<string, ContactoChat> = {
  secretaria: { id: id(1), usuario: 'sec.dora', nombre: 'Dora (Secretaría)', rol: 'secretaria' },
  administrador: { id: id(2), usuario: 'admin', nombre: 'Administrador', rol: 'administrador' },
  rtA: { id: id(3), usuario: 'rt.a', nombre: 'RT del edificio A', rol: 'rt_calle' },
  firmanteA: { id: id(4), usuario: 'firmante.a', nombre: 'Firmante del edificio A', rol: 'firmante' },
  rtB: { id: id(5), usuario: 'rt.b', nombre: 'RT del edificio B', rol: 'rt_calle' },
  firmanteB: { id: id(6), usuario: 'firmante.b', nombre: 'Firmante del edificio B', rol: 'firmante' },
  ecaA: { id: id(7), usuario: 'eca.a', nombre: 'Operador de ECA A', rol: 'eca', eca: 'ECA A' },
  ecaB: { id: id(8), usuario: 'eca.b', nombre: 'Operador de ECA B', rol: 'eca', eca: 'ECA B' },
};
const como = (c: ContactoChat): UsuarioAutenticado => ({ id: c.id, usuario: c.usuario, rol: c.rol, eca: c.eca ?? null });
const U = Object.fromEntries(Object.entries(CONTACTOS).map(([clave, c]) => [clave, como(c)])) as Record<keyof typeof CONTACTOS, UsuarioAutenticado>;
const FOTO = 'data:image/png;base64,iVBORw0KGgo=';

describe('Chat: la ECA entra solo en privado (HU-19 RF-12)', () => {
  let repo: InMemoryChatRepository;
  let service: ChatService;

  beforeEach(() => {
    repo = new InMemoryChatRepository();
    repo.setContactos(Object.values(CONTACTOS));
    repo.setTernas([
      { rtUsuario: 'rt.a', firmanteUsuario: 'firmante.a', eca: 'ECA A' },
      { rtUsuario: 'rt.b', firmanteUsuario: 'firmante.b', eca: 'ECA B' },
    ]);
    service = new ChatService(repo);
  });

  const idsDeContactos = async (u: UsuarioAutenticado): Promise<string[]> => (await repo.listarContactos(u)).map((c) => c.id).sort();
  const ids = (...cs: ContactoChat[]): string[] => cs.map((c) => c.id).sort();

  describe('criterio 1: los contactos de la ECA', () => {
    it('son la Secretaría, el Administrador y el Técnico y el Firmante de los edificios de su empresa, y nadie más', async () => {
      expect(await idsDeContactos(U.ecaA)).toEqual(ids(CONTACTOS.secretaria, CONTACTOS.administrador, CONTACTOS.rtA, CONTACTOS.firmanteA));
      expect(await idsDeContactos(U.ecaB)).toEqual(ids(CONTACTOS.secretaria, CONTACTOS.administrador, CONTACTOS.rtB, CONTACTOS.firmanteB));
    });

    it('nunca incluyen a otra ECA, ni a los Técnicos o Firmantes de edificios que no son suyos', async () => {
      const deA = await idsDeContactos(U.ecaA);
      for (const ajeno of [CONTACTOS.ecaB, CONTACTOS.rtB, CONTACTOS.firmanteB, CONTACTOS.ecaA]) expect(deA).not.toContain(ajeno.id);
    });

    it('la lista de canales de la ECA trae esos contactos con su rol y ningún grupo general', async () => {
      const canales = await service.obtenerCanales(U.ecaA);
      expect(canales.every((c) => c.tipo === 'directo')).toBe(true);
      expect(canales.map((c) => c.id).sort()).toEqual(ids(CONTACTOS.secretaria, CONTACTOS.administrador, CONTACTOS.rtA, CONTACTOS.firmanteA));
      expect(canales.find((c) => c.id === CONTACTOS.firmanteA.id)).toMatchObject({ rol: 'firmante', nombre: 'Firmante del edificio A' });
    });

    it('el canal de un contacto ECA trae su empresa (para rotularlo «ECA · empresa», HU-19 RF-13) y el del resto no trae empresa', async () => {
      const canales = await service.obtenerCanales(U.secretaria);
      expect(canales.find((c) => c.id === CONTACTOS.ecaA.id)).toMatchObject({ rol: 'eca', eca: 'ECA A' });
      expect(canales.find((c) => c.id === CONTACTOS.ecaB.id)).toMatchObject({ rol: 'eca', eca: 'ECA B' });
      expect(canales.find((c) => c.id === CONTACTOS.rtA.id)).not.toHaveProperty('eca');
      expect(canales.find((c) => c.id === 'global')).not.toHaveProperty('eca');
    });

    it('una ECA sin ningún edificio solo tiene a la Secretaría y al Administrador', async () => {
      repo.setTernas([{ rtUsuario: 'rt.b', firmanteUsuario: 'firmante.b', eca: 'ECA B' }]);
      expect(await idsDeContactos(U.ecaA)).toEqual(ids(CONTACTOS.secretaria, CONTACTOS.administrador));
    });

    it('un usuario ECA sin empresa no tiene con quién hablar', async () => {
      expect(await idsDeContactos({ ...U.ecaA, eca: null })).toEqual([]);
      await expect(service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.secretaria.id, contenido: 'hola' }, { ...U.ecaA, eca: null })).rejects.toThrow(BadRequestException);
    });

    it('el nombre de la empresa tiene que coincidir exactamente: «ECA» no es «ECA A» ni «eca a»', async () => {
      expect(await idsDeContactos({ ...U.ecaA, eca: 'ECA' })).toEqual(ids(CONTACTOS.secretaria, CONTACTOS.administrador));
      expect(await idsDeContactos({ ...U.ecaA, eca: 'eca a' })).toEqual(ids(CONTACTOS.secretaria, CONTACTOS.administrador));
    });

    it('si el Técnico o el Firmante dejan de figurar en la terna, dejan de ser contacto de esa ECA', async () => {
      repo.setTernas([{ rtUsuario: 'otro.rt', firmanteUsuario: 'firmante.a', eca: 'ECA A' }]);
      expect(await idsDeContactos(U.ecaA)).toEqual(ids(CONTACTOS.secretaria, CONTACTOS.administrador, CONTACTOS.firmanteA));
    });
  });

  describe('criterio 2: el grupo general no es de la ECA', () => {
    it('pedir el hilo del grupo, con o sin decirlo, es 403', async () => {
      await expect(service.obtenerMensajes('global', U.ecaA)).rejects.toThrow(ForbiddenException);
      await expect(service.obtenerHilo('', U.ecaA)).rejects.toThrow(ForbiddenException);
    });

    it('escribir en el grupo es 403 y no se guarda nada', async () => {
      await expect(service.enviarMensaje({ tipoSala: 'global', contenido: 'hola a todos' }, U.ecaA)).rejects.toThrow(ForbiddenException);
      expect((await service.obtenerMensajes('global', U.rtA)).map((m) => m.contenido)).toEqual([]);
    });

    it('marcar el grupo como leído es 403', async () => {
      const m = await service.enviarMensaje({ tipoSala: 'global', contenido: 'del equipo' }, U.rtA);
      await expect(service.marcarLeido(U.ecaA, 'global', m.id)).rejects.toThrow(ForbiddenException);
    });

    it('lo que se escribe en el grupo no le cuenta como no leído ni le llega como aviso', async () => {
      await service.enviarMensaje({ tipoSala: 'global', contenido: 'aviso para el equipo' }, U.rtA);
      expect(await service.contarNoLeidosTotal(U.ecaA)).toBe(0);
      expect(await service.resumenNoLeidos(U.ecaA)).toEqual({ total: 0, conversaciones: [] });
      expect(await service.contarNoLeidosTotal(U.firmanteA)).toBe(1); // el equipo interno sí
    });

    it('la foto del grupo no la ve la ECA (404, como si no existiera) y el equipo sí', async () => {
      const m = await service.enviarMensaje({ tipoSala: 'global', contenido: '', adjuntoUrl: FOTO }, U.rtA);
      await expect(service.obtenerFoto(m.id, U.ecaA)).rejects.toThrow(NotFoundException);
      await expect(service.obtenerFoto(m.id, U.firmanteB)).resolves.toMatchObject({ tipo: 'image/png' });
    });
  });

  describe('criterio 3: la conversación privada anda en los dos sentidos', () => {
    it('la ECA le escribe a un contacto suyo y él le responde: los dos ven los dos mensajes, en orden', async () => {
      await service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.firmanteA.id, contenido: 'Firmante, el ascensor 2 queda parado' }, U.ecaA);
      await service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaA.id, contenido: 'Gracias, aviso a la administración' }, U.firmanteA);
      const textos = ['Firmante, el ascensor 2 queda parado', 'Gracias, aviso a la administración'];
      expect((await service.obtenerMensajes(CONTACTOS.firmanteA.id, U.ecaA)).map((m) => m.contenido)).toEqual(textos);
      expect((await service.obtenerMensajes(CONTACTOS.ecaA.id, U.firmanteA)).map((m) => m.contenido)).toEqual(textos);
    });

    it('lleva texto con enlaces y fotos, con las reglas de siempre', async () => {
      const m = await service.enviarMensaje(
        { tipoSala: 'directo', destinatarioId: CONTACTOS.secretaria.id, contenido: 'Informe: https://ejemplo.test/informe/123', adjuntoUrl: FOTO },
        U.ecaA,
      );
      expect(m.contenido).toContain('https://ejemplo.test/informe/123');
      expect(m.adjuntoUrl).toBe(`/api/chat/mensajes/${m.id}/foto`);
      await expect(service.obtenerFoto(m.id, U.ecaA)).resolves.toMatchObject({ tipo: 'image/png' });
      await expect(service.obtenerFoto(m.id, U.secretaria)).resolves.toMatchObject({ tipo: 'image/png' });
    });

    it('suma no leídos del que recibe, que se limpian al leer, y avisa del último mensaje', async () => {
      await service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaA.id, contenido: 'Pasamos mañana' }, U.rtA);
      const ultimo = await service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaA.id, contenido: 'a las 9' }, U.rtA);
      expect(await service.contarNoLeidosTotal(U.ecaA)).toBe(2);
      const resumen = await service.resumenNoLeidos(U.ecaA);
      expect(resumen.conversaciones).toEqual([{ sala: CONTACTOS.rtA.id, noLeidos: 2, ultimoMensaje: expect.objectContaining({ id: ultimo.id, contenido: 'a las 9' }) }]);
      expect((await service.obtenerCanales(U.ecaA)).find((c) => c.id === CONTACTOS.rtA.id)?.noLeidos).toBe(2);
      expect(await service.marcarLeido(U.ecaA, CONTACTOS.rtA.id, ultimo.id)).toEqual({ sala: CONTACTOS.rtA.id, noLeidos: 0, total: 0 });
      expect(await service.contarNoLeidosTotal(U.ecaA)).toBe(0);
    });

    it('escribirle a alguien que no es su contacto es 400 con el motivo y no se guarda nada', async () => {
      for (const ajeno of [CONTACTOS.ecaB, CONTACTOS.rtB, CONTACTOS.firmanteB]) {
        await expect(service.enviarMensaje({ tipoSala: 'directo', destinatarioId: ajeno.id, contenido: 'hola' }, U.ecaA)).rejects.toThrow(/no es un contacto del chat/);
        expect(await service.obtenerMensajes(CONTACTOS.ecaA.id, como(ajeno))).toEqual([]);
        expect(await service.obtenerMensajes(ajeno.id, U.ecaA)).toEqual([]);
      }
    });

    it('no se puede escribir a sí misma', async () => {
      await expect(service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaA.id, contenido: 'yo' }, U.ecaA)).rejects.toThrow(BadRequestException);
    });
  });

  describe('criterio 4: los demás ven a las ECA de sus edificios', () => {
    it('el Técnico y el Firmante de un edificio ven a la ECA de su terna y no a las otras', async () => {
      for (const u of [U.rtA, U.firmanteA]) {
        const contactos = await idsDeContactos(u);
        expect(contactos).toContain(CONTACTOS.ecaA.id);
        expect(contactos).not.toContain(CONTACTOS.ecaB.id);
      }
      for (const u of [U.rtB, U.firmanteB]) {
        const contactos = await idsDeContactos(u);
        expect(contactos).toContain(CONTACTOS.ecaB.id);
        expect(contactos).not.toContain(CONTACTOS.ecaA.id);
      }
    });

    it('siguen viendo a todo el equipo interno como antes', async () => {
      expect(await idsDeContactos(U.rtA)).toEqual(expect.arrayContaining(ids(CONTACTOS.secretaria, CONTACTOS.administrador, CONTACTOS.firmanteA, CONTACTOS.rtB, CONTACTOS.firmanteB)));
    });

    it('la Secretaría y el Administrador ven a todas las ECA', async () => {
      for (const u of [U.secretaria, U.administrador]) {
        const contactos = await idsDeContactos(u);
        expect(contactos).toEqual(expect.arrayContaining(ids(CONTACTOS.ecaA, CONTACTOS.ecaB)));
      }
    });

    it('un Firmante asignado en edificios de dos ECA ve a las dos', async () => {
      repo.setTernas([
        { rtUsuario: 'rt.a', firmanteUsuario: 'firmante.a', eca: 'ECA A' },
        { rtUsuario: 'rt.b', firmanteUsuario: 'firmante.a', eca: 'ECA B' },
      ]);
      expect(await idsDeContactos(U.firmanteA)).toEqual(expect.arrayContaining(ids(CONTACTOS.ecaA, CONTACTOS.ecaB)));
    });

    it('pueden escribirle en privado a la ECA de sus edificios, y a la de otro edificio no', async () => {
      await expect(service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaA.id, contenido: 'ECA, ¿cuándo pasan?' }, U.rtA)).resolves.toBeDefined();
      await expect(service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaA.id, contenido: 'ECA, aviso' }, U.secretaria)).resolves.toBeDefined();
      await expect(service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaB.id, contenido: 'no es mi ECA' }, U.rtA)).rejects.toThrow(/no es un contacto del chat/);
      await expect(service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.ecaA.id, contenido: 'tampoco' }, U.firmanteB)).rejects.toThrow(/no es un contacto del chat/);
      expect(await service.obtenerMensajes(CONTACTOS.ecaB.id, U.rtA)).toEqual([]);
    });
  });

  describe('criterio 5: la foto de un privado con una ECA', () => {
    it('solo la ven los dos participantes: otra ECA o un Firmante ajeno reciben 404', async () => {
      const m = await service.enviarMensaje({ tipoSala: 'directo', destinatarioId: CONTACTOS.firmanteA.id, contenido: '', adjuntoUrl: FOTO }, U.ecaA);
      await expect(service.obtenerFoto(m.id, U.ecaA)).resolves.toBeDefined();
      await expect(service.obtenerFoto(m.id, U.firmanteA)).resolves.toBeDefined();
      for (const tercero of [U.ecaB, U.firmanteB, U.rtA, U.secretaria]) {
        await expect(service.obtenerFoto(m.id, tercero)).rejects.toThrow(NotFoundException);
      }
    });
  });
});
