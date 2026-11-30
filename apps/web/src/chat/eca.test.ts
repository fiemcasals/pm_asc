import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ANCHO_MAXIMO_CELULAR_PX, CONSULTA_CELULAR, conversacionALaVista } from './movil';
import { itemsDeNavegacion } from '../ui/navegacion';

// HU-19 RF-13 — la ECA ve el Chat en su Portal: solo conversaciones privadas, sin grupo general; y el chat se usa en un celular de 360 px.
const leer = (ruta: string) => readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), 'utf8');
const vista = leer('./ChatOperativoView.tsx');
const estilos = leer('./chat.css');
const app = leer('../App.tsx');
const hookAvisos = leer('./useAvisosDelChat.ts');
const hookNoLeidos = leer('./useNoLeidosChat.ts');

describe('criterio 1: el menú de la ECA tiene «Chat»', () => {
  it('el menú lateral y la barra del celular de una ECA traen la pestaña del chat', () => {
    const items = itemsDeNavegacion('eca');
    expect(items.map((i) => i.id)).toContain('chat');
    expect(items.find((i) => i.id === 'chat')).toMatchObject({ label: 'Chat Operativo', shortLabel: 'Chat', testId: 'tab-chat' });
  });

  it('la aplicación ya no le quita la pantalla del chat a la ECA, y le da los contadores y los avisos como a los demás', () => {
    expect(app).not.toMatch(/usuario\.rol !== 'eca'/);
    expect(app).toMatch(/\{vista === 'chat' && \(\s*<ChatOperativoView usuario=\{usuario\}/);
    expect(app).toContain("const tieneChat = navItems.some((item) => item.id === 'chat');");
    expect(hookAvisos).toMatch(/if \(!habilitado\) return undefined;/);
    expect(hookNoLeidos).toContain('habilitado');
  });
});

describe('criterio 1: sin «Grupo General» y sin nada abierto hasta que elige un contacto', () => {
  it('la ECA empieza con la lista vacía (sin canal «global») y sin conversación abierta', () => {
    expect(vista).toContain("const sinGrupo = usuario.rol === 'eca';");
    expect(vista).toMatch(/useState<CanalChat\[\]>\(\s*sinGrupo\s*\?\s*\[\]/);
    expect(vista).toContain("useState<string>(sinGrupo ? '' : 'global')");
    expect(vista).toContain("useRef<string>(sinGrupo ? '' : 'global')");
  });

  it('sin conversación abierta no se pide ningún hilo (pedir el grupo le daría 403 y la cabecera diría «sin conexión»)', () => {
    expect(vista).toMatch(/const sala = canalActivoId;\s*if \(!sala\) \{\s*setCargando\(false\);[^\n]*\s*return;\s*\}/);
  });

  it('sin conversación abierta se muestra el cartel «Elegí una conversación» en vez del hilo y la caja de texto', () => {
    expect(vista).toMatch(/\{!canalActivo && \(\s*<main className="chat-conversacion-panel chat-sin-seleccion" data-testid="chat-sin-seleccion">/);
    expect(vista).toContain('Elegí una conversación de la lista para empezar.');
    expect(vista).toMatch(/\{canalActivo && \(\s*<main className="chat-conversacion-panel">/);
  });

  it('no se puede enviar sin conversación abierta', () => {
    expect(vista).toContain('if (!canalActivoId || (!textoLimpio && !fotoBase64)) return;');
  });

  it('el grupo general se sigue mostrando y abriendo por defecto para el resto de los roles', () => {
    expect(vista).toContain("nombre: '👥 Grupo General (Operarios e Ingenieros)'");
    expect(vista).toMatch(/sinGrupo\s*\?\s*\[\]\s*:\s*\[\s*\{\s*id: 'global',/);
  });
});

describe('criterio 2: escribir, fotos y estado de la conexión andan igual', () => {
  it('la ECA usa el mismo formulario, el mismo reductor de fotos y los mismos avisos de envío que el resto', () => {
    expect(vista).toContain('reducirFoto(file)');
    expect(vista).toContain('avisoDeEnvio(');
    expect(vista).toContain('textoDeConexion(conexion)');
    expect(vista).toContain("tipoSala: canalActivoId === 'global' ? 'global' : 'directo'");
  });

  it('el texto de la caja dice «mensaje privado» en un privado y «para el equipo» en el grupo', () => {
    expect(vista).toContain("'Escribe un mensaje privado… (puedes incluir enlaces http)'");
    expect(vista).toContain("'Escribe un mensaje para el equipo… (puedes incluir enlaces http)'");
  });
});

describe('criterio 4: el selector de edificio ofrece lo que la API le da a quien escribe', () => {
  it('se arma con GET /api/consorcios, que para una ECA devuelve solo los edificios de su empresa (HU-15), sin filtrar de más en la pantalla', () => {
    expect(vista).toContain("fetchConSesion('/api/consorcios')");
    expect(vista).toContain('setConsorcios(data.map((c) => ({ id: c.id, nombre: c.nombre })));');
  });
});

describe('el chat en un celular (criterio 5): la lista y la conversación se ven de a una', () => {
  it('conversacionALaVista: en una pantalla ancha siempre; en un celular, solo con una conversación abierta', () => {
    expect(conversacionALaVista(false, false)).toBe(true);
    expect(conversacionALaVista(false, true)).toBe(true);
    expect(conversacionALaVista(true, false)).toBe(false);
    expect(conversacionALaVista(true, true)).toBe(true);
  });

  it('el ancho que la pantalla considera celular es el mismo que el de la regla @media de chat.css', () => {
    expect(ANCHO_MAXIMO_CELULAR_PX).toBe(720);
    expect(CONSULTA_CELULAR).toBe('(max-width: 720px)');
    expect(estilos).toContain(`@media (max-width: ${ANCHO_MAXIMO_CELULAR_PX}px)`);
  });

  it('en un celular la lista ocupa todo el ancho, la conversación se oculta hasta abrir una y vuelve con «← Conversaciones»', () => {
    const celular = estilos.slice(estilos.indexOf('@media (max-width: 720px)'));
    expect(celular).toMatch(/\.chat-canales-panel\s*\{[^}]*width: 100%;[^}]*min-width: 0;/s);
    expect(celular).toMatch(/\.chat-conversacion-panel\s*\{[^}]*display: none;/s);
    expect(celular).toMatch(/\.chat-contenedor\.en-conversacion \.chat-canales-panel\s*\{[^}]*display: none;/s);
    expect(celular).toMatch(/\.chat-contenedor\.en-conversacion \.chat-conversacion-panel\s*\{[^}]*display: flex;/s);
    // con «.chat-header» delante: la clase genérica .btn también fija display y le ganaría a una regla de una sola clase (en pantallas anchas se vería el botón)
    expect(celular).toMatch(/\.chat-header \.chat-btn-volver\s*\{[^}]*display: inline-flex;/s);
    expect(estilos).toMatch(/\.chat-header \.chat-btn-volver\s*\{\s*display: none;/);
    expect(vista).toContain('onClick={() => setEnConversacion(false)}');
    expect(vista).toContain('data-testid="chat-btn-volver"');
  });

  it('a 360 px la cabecera se parte en dos filas y la caja de texto se achica antes que los botones (nada se sale del ancho)', () => {
    const celular = estilos.slice(estilos.indexOf('@media (max-width: 720px)'));
    expect(celular).toMatch(/\.chat-header\s*\{[^}]*flex-wrap: wrap;/s);
    expect(celular).toMatch(/\.chat-header-info\s*\{[^}]*order: 3;[^}]*flex: 1 1 100%;/s);
    expect(celular).toMatch(/\.chat-text-input\s*\{[^}]*min-width: 0;/s);
    expect(celular).toMatch(/\.chat-btn-enviar\s*\{[^}]*flex-shrink: 0;/s);
    expect(celular).toMatch(/\.chat-input-context-row\s*\{[^}]*flex-wrap: wrap;/s);
  });

  it('abrir una conversación de la lista, o tocar un aviso del navegador, pasa a la conversación', () => {
    expect(vista).toMatch(/onClick=\{\(\) => \{\s*setCanalActivoId\(c\.id\);\s*setEnConversacion\(true\);\s*\}\}/);
    expect(vista).toContain("className={`chat-contenedor ${celular && enConversacion ? 'en-conversacion' : ''}`}");
  });

  it('lo que no se ve no se marca como leído: con la lista a la vista la conversación abierta no cuenta', () => {
    expect(vista).toContain('const conversacionVisible = conversacionALaVista(celular, enConversacion);');
    expect(vista).toContain('conversacionVisibleRef.current = conversacionVisible;');
    expect(vista).toContain('!conversacionVisibleRef.current');
  });
});
