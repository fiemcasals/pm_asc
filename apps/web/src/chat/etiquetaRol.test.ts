import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { etiquetaDeContacto, etiquetaDeRol } from './etiquetaRol';

// HU-19 RF-03 — la Secretaría figura como contacto del chat: su rol se nombra bien en la insignia y en la lista.
describe('etiquetaDeRol (etiqueta de cada rol en el chat)', () => {
  it('nombra a la Secretaría «Secretaría», no con el valor interno «secretaria»', () => {
    expect(etiquetaDeRol('secretaria')).toBe('Secretaría');
  });

  it('conserva las etiquetas de los demás roles del chat', () => {
    expect(etiquetaDeRol('firmante')).toBe('Ing. Legal');
    expect(etiquetaDeRol('rt_calle')).toBe('Técnico RT');
    expect(etiquetaDeRol('administrador')).toBe('Admin');
  });

  it('sin rol devuelve texto vacío y un rol desconocido se muestra tal cual', () => {
    expect(etiquetaDeRol(undefined)).toBe('');
    expect(etiquetaDeRol(null)).toBe('');
    expect(etiquetaDeRol('')).toBe('');
    expect(etiquetaDeRol('otro_rol')).toBe('otro_rol');
  });
});

describe('la pantalla del chat usa esa etiqueta y la insignia de la Secretaría tiene estilo propio', () => {
  const vista = readFileSync(fileURLToPath(new URL('./ChatOperativoView.tsx', import.meta.url)), 'utf8');
  const estilos = readFileSync(fileURLToPath(new URL('./chat.css', import.meta.url)), 'utf8');

  it('la vista nombra los roles con etiquetaDeRol (insignia propia, de cada contacto y de cada mensaje)', () => {
    expect(vista).toContain("from './etiquetaRol'");
    // HU-19 RF-13: la insignia de un contacto se arma con etiquetaDeContacto (rol y, si es ECA, su empresa), que se apoya en etiquetaDeRol
    expect(vista.match(/etiquetaDe(Rol|Contacto)\(/g)?.length).toBeGreaterThanOrEqual(4);
    expect(vista).not.toContain('rolLabel');
  });

  it('hay estilo para la insignia de la Secretaría', () => {
    expect(estilos).toMatch(/\.chat-badge-rol\.secretaria\s*\{/);
  });
});

// HU-19 RF-13 — la ECA entra al chat: su rótulo lleva el nombre de la empresa y se distingue del equipo interno.
describe('etiquetaDeContacto (insignia de un contacto del chat, HU-19 RF-13)', () => {
  it('una ECA se rotula «ECA · nombre de la empresa»', () => {
    expect(etiquetaDeContacto('eca', 'Conservación Porteña S.R.L.')).toBe('ECA · Conservación Porteña S.R.L.');
    expect(etiquetaDeContacto('eca', '  MAICON Mantenimiento ')).toBe('ECA · MAICON Mantenimiento');
  });

  it('una ECA sin empresa dice solo «ECA»', () => {
    expect(etiquetaDeContacto('eca')).toBe('ECA');
    expect(etiquetaDeContacto('eca', null)).toBe('ECA');
    expect(etiquetaDeContacto('eca', '   ')).toBe('ECA');
  });

  it('el equipo interno se rotula como siempre, aunque traiga una empresa', () => {
    expect(etiquetaDeContacto('firmante')).toBe('Ing. Legal');
    expect(etiquetaDeContacto('rt_calle', 'Otra')).toBe('Técnico RT');
    expect(etiquetaDeContacto('secretaria')).toBe('Secretaría');
    expect(etiquetaDeContacto('administrador')).toBe('Admin');
    expect(etiquetaDeContacto(undefined)).toBe('');
  });

  it('etiquetaDeRol nombra a la ECA «ECA»', () => {
    expect(etiquetaDeRol('eca')).toBe('ECA');
  });
});

describe('la pantalla distingue a las ECA de los internos (HU-19 RF-13, criterio 3)', () => {
  const vista = readFileSync(fileURLToPath(new URL('./ChatOperativoView.tsx', import.meta.url)), 'utf8');
  const estilos = readFileSync(fileURLToPath(new URL('./chat.css', import.meta.url)), 'utf8');

  it('la lista, la cabecera de la conversación y la insignia propia usan el rótulo con la empresa', () => {
    expect(vista).toContain('{etiquetaDeContacto(c.rol, c.eca)}');
    expect(vista).toContain('etiquetaDeContacto(canalActivo.rol, canalActivo.eca)');
    expect(vista).toContain('{etiquetaDeContacto(usuario.rol, usuario.eca)}');
    expect(vista).toContain("canalActivo.tipo === 'directo' ? canalActivo.eca : null");
  });

  it('el canal que trae la API incluye la empresa del contacto', () => {
    expect(vista).toMatch(/export interface CanalChat \{[^}]*eca\?: string \| null;/s);
  });

  it('hay estilo propio para la insignia y el avatar de una ECA', () => {
    expect(estilos).toMatch(/\.chat-badge-rol\.eca\s*\{/);
    expect(estilos).toMatch(/\.chat-canal-avatar\.eca\s*\{/);
  });
});
