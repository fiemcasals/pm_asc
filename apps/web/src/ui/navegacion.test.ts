import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PanelMapaSinConexion } from '../mapa/PanelMapaSinConexion';
import { filterCommandItems, type Vista } from './command';
import { IconMapa } from './Icons';
import { IndicadorEstado, textoDelIndicador } from './IndicadorEstado';
import { NAV_ITEMS, NAV_RT, comandosDeNavegacion, filasBarraMovil, itemsDeNavegacion } from './navegacion';

// HU-12 RF-04 — se retira la telemetría de «Estado del sistema»; la pestaña pasa a ser «Mapa sin conexión».
const TEXTOS_DE_LA_TELEMETRIA = /estado del sistema|telemetr|salud|postgis|service worker|backend|nestjs/i;
const ids = (items: { id: string }[]) => items.map((i) => i.id);

describe('la pestaña «Mapa sin conexión» (criterio 2)', () => {
  const pestana = NAV_ITEMS.find((i) => i.id === 'mapa-sin-conexion');

  it('se llama «Mapa sin conexión» en el menú lateral y en la barra del celular, con su propio identificador', () => {
    expect(pestana).toMatchObject({ label: 'Mapa sin conexión', shortLabel: 'Sin conexión', testId: 'tab-mapa-sin-conexion' });
  });

  it('ninguna pestaña conserva el nombre, el identificador ni el ícono de «Estado del sistema»', () => {
    for (const item of [NAV_RT, ...NAV_ITEMS]) {
      expect(`${item.id} ${item.label} ${item.shortLabel} ${item.testId}`).not.toMatch(/sistema/i);
    }
  });

  it('los identificadores y los testIds no se repiten', () => {
    const todas = [NAV_RT, ...NAV_ITEMS];
    expect(new Set(ids(todas)).size).toBe(todas.length);
    expect(new Set(todas.map((i) => i.testId)).size).toBe(todas.length);
  });

  it('el ícono se dibuja, es el del mapa y ninguna otra pestaña lo comparte', () => {
    expect(renderToString(React.createElement(pestana!.icon, { size: 20 }))).toContain('<svg');
    expect(pestana!.icon).toBe(IconMapa);
    expect([NAV_RT, ...NAV_ITEMS].filter((i) => i.id !== 'mapa-sin-conexion').map((i) => i.icon)).not.toContain(IconMapa);
  });
});

describe('quién ve cada pestaña', () => {
  it('la Secretaría ve los portales, el chat y el mapa sin conexión, sin usuarios', () => {
    expect(ids(itemsDeNavegacion('secretaria'))).toEqual(['firmante', 'inspeccion', 'eca', 'secretaria', 'chat', 'mapa-sin-conexion']);
  });

  // HU-20 RF-04: los portales de otros roles les daban 403. La ECA conserva el «Chat» de HU-19 RF-13 (solo conversaciones privadas).
  it.each(['firmante', 'eca'])('%s ve sólo su portal, el chat y el mapa sin conexión (HU-20 RF-04)', (rol) => {
    expect(ids(itemsDeNavegacion(rol))).toEqual([rol, 'chat', 'mapa-sin-conexion']);
  });

  it('el Administrador ve además Usuarios y permisos', () => {
    expect(ids(itemsDeNavegacion('administrador'))).toEqual(['firmante', 'inspeccion', 'eca', 'secretaria', 'chat', 'mapa-sin-conexion', 'usuarios']);
  });

  it('el RT de Calle ve su mapa, la inspección técnica y el chat, nada más', () => {
    expect(ids(itemsDeNavegacion('rt_calle'))).toEqual(['rt', 'inspeccion', 'chat']);
  });
});

describe('el buscador global (criterio 2)', () => {
  const alNavegar = vi.fn<(v: Vista) => void>();
  const comandos = comandosDeNavegacion(alNavegar);

  it('ofrece un comando por portal, y el último lleva al mapa sin conexión', () => {
    expect(comandos.map((c) => c.title)).toEqual([
      'Portal Firmante (RT Legal)',
      'Inspección Técnica (Checklist)',
      'Portal ECA (Conservadoras)',
      'Secretaría (Edificios y Máquinas)',
      'Mapa sin conexión',
    ]);
  });

  it('cada comando tiene su identificador, que la paleta usa para elegirlo', () => {
    expect(ids(comandos)).toEqual(['nav-firmante', 'nav-inspeccion', 'nav-eca', 'nav-secretaria', 'nav-mapa-sin-conexion']);
    expect(comandos.every((c) => c.group === 'Navegación')).toBe(true);
  });

  it('cada comando lleva a la vista que dice', () => {
    const destinos = ['firmante', 'inspeccion', 'eca', 'secretaria', 'mapa-sin-conexion'];
    comandos.forEach((c) => c.action());
    expect(alNavegar.mock.calls.map(([v]) => v)).toEqual(destinos);
  });

  it.each(['sin conexion', 'offline', 'mapa', 'descargar'])('«%s» encuentra el mapa sin conexión', (busqueda) => {
    expect(filterCommandItems(comandos, busqueda).map((c) => c.id)).toContain('nav-mapa-sin-conexion');
  });

  it.each(['estado del sistema', 'postgis', 'salud', 'service worker'])('«%s» ya no encuentra nada', (busqueda) => {
    expect(filterCommandItems(comandos, busqueda)).toEqual([]);
  });

  it('ningún comando habla de telemetría', () => {
    for (const c of comandos) expect(`${c.title} ${c.subtitle} ${c.keywords}`).not.toMatch(TEXTOS_DE_LA_TELEMETRIA);
  });
});

describe('el buscador sólo ofrece las secciones del menú (HU-20 RF-04)', () => {
  const titulos = (rol: string) => comandosDeNavegacion(vi.fn(), ids(itemsDeNavegacion(rol)) as Vista[]).map((c) => c.title);

  it.each([
    ['firmante', ['Portal Firmante (RT Legal)', 'Mapa sin conexión']],
    ['eca', ['Portal ECA (Conservadoras)', 'Mapa sin conexión']],
  ])('a %s le ofrece %j', (rol, esperados) => {
    expect(titulos(rol)).toEqual(esperados);
  });

  it.each(['secretaria', 'administrador'])('a %s le sigue ofreciendo los cinco portales', (rol) => {
    expect(titulos(rol)).toHaveLength(5);
  });
});

describe('el cartel de falla crítica no tapa el encabezado (HU-20 RF-04)', () => {
  const leer = (ruta: string) => readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const estilos = leer('../styles.css');
  const neo = leer('../neo.css');
  const regla = (css: string) => /(?:^|\n)\.falla-toast \{([^}]*)\}/.exec(css)?.[1] ?? '';

  it('está anclado abajo, no arriba, y con alto acotado', () => {
    expect(regla(estilos)).toMatch(/bottom: 16px;/);
    expect(regla(estilos)).not.toMatch(/(^|\s)top:/);
    expect(regla(estilos)).toContain('max-height: min(45vh, 420px);');
  });

  it('en el celular queda por encima de la barra de pestañas', () => {
    expect(neo).toContain('bottom: calc(128px + env(safe-area-inset-bottom));');
  });

  it('deja lugar al final de la página, con la especificidad que le gana al relleno de .neo-main.page', () => {
    expect(estilos).toContain('.neo-main.page:has(.falla-toast) {');
    expect(neo).toContain('.neo-main.page:has(.falla-toast) {');
  });
});

describe('el campo de escritura del Chat queda por encima de la barra inferior en el celular (HU-20 RF-11)', () => {
  const leer = (ruta: string) => readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const neo = leer('../neo.css');
  const chat = leer('../chat/chat.css');

  it.each([
    ['rt_calle', 1],
    ['firmante', 1],
    ['eca', 1],
    ['secretaria', 2],
    ['administrador', 2],
  ] as const)('la barra inferior del rol %s ocupa %i fila(s)', (rol, filasEsperadas) => {
    expect(filasBarraMovil(itemsDeNavegacion(rol).length)).toBe(filasEsperadas);
  });

  it('en pantallas de celular el contenedor del Chat se ajusta entre el encabezado y la barra inferior sin min-height de 550px', () => {
    expect(neo).toContain('.neo-main.page:has(.chat-contenedor) {');
    expect(neo).toContain('var(--neo-mobile-nav-h, var(--neo-mobile-nav-fallback, 124px))');
    expect(neo).toContain('.neo-main.page:has(.chat-contenedor) .chat-contenedor {');
    expect(neo).toContain('min-height: 220px;');
  });

  it('mantiene compatibilidad con el círculo flotante y la tarjeta expandida de falla crítica (RF-07)', () => {
    expect(neo).toContain('.neo-main.page:has(.chat-contenedor):has(.falla-circulo) {');
    expect(neo).toContain('.neo-main.page:has(.chat-contenedor):has(.falla-toast) {');
  });

  it('los paneles internos del Chat permiten achicarse (min-height: 0) para desplazar solo el área de mensajes', () => {
    expect(chat).toMatch(/\.chat-canales-panel \{[^}]*min-height: 0;/);
    expect(chat).toMatch(/\.chat-conversacion-panel \{[^}]*min-height: 0;/);
  });
});

describe('el indicador del pie del menú (criterio 3)', () => {
  it.each([
    [null, 'Conectando…'],
    [{ kind: 'ok', postgis: '3.4.3' }, 'API + PostGIS OK'],
    [{ kind: 'db-error', message: 'la base no responde' }, 'Revisar sistema'],
    [{ kind: 'api-error', message: 'No se pudo contactar a la API' }, 'Revisar sistema'],
  ] as const)('con %j dice «%s»', (health, texto) => {
    expect(textoDelIndicador(health as never)).toBe(texto);
    expect(renderToString(React.createElement(IndicadorEstado, { health: health as never }))).toContain(texto);
  });

  it('el color del punto sigue al estado', () => {
    const punto = (health: unknown) => renderToString(React.createElement(IndicadorEstado, { health: health as never }));
    expect(punto(null)).toContain('dot-pending');
    expect(punto({ kind: 'ok', postgis: '3.4.3' })).toContain('dot-ok');
    expect(punto({ kind: 'api-error', message: 'x' })).toContain('dot-error');
    expect(punto({ kind: 'db-error', message: 'x' })).toContain('dot-error');
  });

  it('ya no es un botón: no se puede apretar ni lleva a ninguna pantalla', () => {
    const html = renderToString(React.createElement(IndicadorEstado, { health: { kind: 'ok', postgis: '3.4.3' } }));
    expect(html).not.toContain('<button');
    expect(html).not.toContain('onclick');
    expect(html).toContain('role="status"');
    expect(html).toContain('data-testid="indicador-estado"');
  });

  it('con el menú colapsado queda solo el punto', () => {
    const html = renderToString(React.createElement(IndicadorEstado, { health: { kind: 'ok', postgis: '3.4.3' }, colapsado: true }));
    expect(html).toContain('neo-dot');
    expect(html).not.toContain('API + PostGIS OK');
  });
});

describe('el panel del mapa sin conexión sigue en su pestaña (criterio 2)', () => {
  it('muestra su título, su nota y el mapa para bajar y usar sin señal', () => {
    const html = renderToString(React.createElement(PanelMapaSinConexion));

    expect(html).toContain('data-testid="panel-mapa-sin-conexion"');
    expect(html).toContain('Mapa de la provincia para usar sin señal');
    expect(html).toContain('Bajalo una vez con wifi');
  });

  it('ya no habla del «Estado del sistema»', () => {
    expect(renderToString(React.createElement(PanelMapaSinConexion))).not.toMatch(TEXTOS_DE_LA_TELEMETRIA);
  });
});
