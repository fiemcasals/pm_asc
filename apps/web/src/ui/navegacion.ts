import type React from 'react';
import type { CommandItem, Vista } from './command';
import { IconBrand, IconChat, IconChecklist, IconEca, IconFirmante, IconMapa, IconSecretaria, IconUsuarios } from './Icons';

export interface ItemNavegacion {
  id: Vista;
  label: string;
  shortLabel: string;
  testId: string;
  icon: (props: { size?: number }) => React.ReactElement;
}

/** La pestaña del Mapa del RT: es la primera que ve el RT de Calle. */
export const NAV_RT: ItemNavegacion = {
  id: 'rt',
  label: 'Mapa del RT',
  shortLabel: 'Mapa',
  testId: 'tab-rt',
  icon: IconBrand,
};

/** El chat interno entre operarios e ingenieros (HU-19). */
export const NAV_CHAT: ItemNavegacion = {
  id: 'chat',
  label: 'Chat Operativo',
  shortLabel: 'Chat',
  testId: 'tab-chat',
  icon: IconChat,
};

export const NAV_ITEMS: ItemNavegacion[] = [
  { id: 'firmante', label: 'Portal Firmante (RT Legal)', shortLabel: 'Firmante', testId: 'tab-firmante', icon: IconFirmante },
  { id: 'inspeccion', label: 'Inspección Técnica (Checklist)', shortLabel: 'Inspección', testId: 'tab-inspeccion', icon: IconChecklist },
  { id: 'eca', label: 'Portal ECA (Conservadoras)', shortLabel: 'Portal ECA', testId: 'tab-eca', icon: IconEca },
  { id: 'secretaria', label: 'Secretaría (Edificios y Máquinas)', shortLabel: 'Secretaría', testId: 'tab-secretaria', icon: IconSecretaria },
  NAV_CHAT,
  { id: 'mapa-sin-conexion', label: 'Mapa sin conexión', shortLabel: 'Sin conexión', testId: 'tab-mapa-sin-conexion', icon: IconMapa },
  { id: 'usuarios', label: 'Usuarios y permisos', shortLabel: 'Usuarios', testId: 'tab-usuarios', icon: IconUsuarios },
];

/** El Firmante y la ECA tienen un portal propio: además de él, sólo el chat y el mapa sin conexión (HU-20 RF-04). */
const SECCIONES_POR_ROL: Partial<Record<string, readonly Vista[]>> = {
  firmante: ['firmante', 'chat', 'mapa-sin-conexion'],
  eca: ['eca', 'chat', 'mapa-sin-conexion'],
};

/**
 * Las pestañas del menú lateral y de la barra del celular según quién ingresó. El RT de Calle ve su mapa, la inspección técnica y el chat
 * operativo (HU-19). El Firmante y la ECA ven sólo su portal, sin los de otros roles, que la API les contesta con 403 (HU-20 RF-04).
 * Secretaría y Administrador ven todos los portales. Las empresas conservadoras (ECA) también tienen «Chat» (HU-19 RF-13), pero sólo con
 * conversaciones privadas, sin el grupo general. Usuarios y permisos es sólo del Administrador (la API además lo exige).
 */
export function itemsDeNavegacion(rol: string): ItemNavegacion[] {
  if (rol === 'rt_calle') return [NAV_RT, ...NAV_ITEMS.filter((item) => item.id === 'inspeccion'), NAV_CHAT];
  const propias = SECCIONES_POR_ROL[rol];
  if (propias) return NAV_ITEMS.filter((item) => propias.includes(item.id));
  return NAV_ITEMS.filter((item) => {
    if (item.id === 'usuarios' && rol !== 'administrador') return false;
    return true;
  });
}

/** La barra inferior del celular tiene 4 columnas: con hasta 4 pestañas ocupa 1 fila; con más, 2 filas (HU-20 RF-11). */
export function filasBarraMovil(cantidadItems: number): 1 | 2 {
  return cantidadItems > 4 ? 2 : 1;
}

/** Los comandos de «Navegación» del buscador global: llevan a cada portal. Con `vistas`, sólo a las secciones del menú de quien busca. */
export function comandosDeNavegacion(onNavigate: (vista: Vista) => void, vistas?: readonly Vista[]): CommandItem[] {
  const comandos: CommandItem[] = [
    {
      id: 'nav-firmante',
      group: 'Navegación',
      title: 'Portal Firmante (RT Legal)',
      subtitle: 'Liquidación, auditoría de fotos y firma AGC',
      keywords: 'firmante rt legal agc liquidacion',
      action: () => onNavigate('firmante'),
    },
    {
      id: 'nav-inspeccion',
      group: 'Navegación',
      title: 'Inspección Técnica (Checklist)',
      subtitle: 'Relevamiento móvil por solapas para RT de Calle',
      keywords: 'inspeccion checklist solapas rt calle ascensor',
      action: () => onNavigate('inspeccion'),
    },
    {
      id: 'nav-eca',
      group: 'Navegación',
      title: 'Portal ECA (Conservadoras)',
      subtitle: 'Cobertura mensual, alertas críticas y WhatsApp',
      keywords: 'eca conservadora cobertura alerta whatsapp',
      action: () => onNavigate('eca'),
    },
    {
      id: 'nav-secretaria',
      group: 'Navegación',
      title: 'Secretaría (Edificios y Máquinas)',
      subtitle: 'Alta de consorcios, fichas técnicas y roles',
      keywords: 'secretaria consorcios edificios maquinas roles',
      action: () => onNavigate('secretaria'),
    },
    {
      id: 'nav-mapa-sin-conexion',
      group: 'Navegación',
      title: 'Mapa sin conexión',
      subtitle: 'Mapa de la provincia para bajar al celular y usar sin señal',
      keywords: 'mapa sin conexion offline senal descargar celular caba',
      action: () => onNavigate('mapa-sin-conexion'),
    },
  ];
  // El id de cada comando es «nav-» seguido de la vista a la que lleva.
  return vistas ? comandos.filter((c) => vistas.includes(c.id.slice('nav-'.length) as Vista)) : comandos;
}
