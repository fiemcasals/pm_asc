// Cómo se nombra cada rol en el chat (insignia junto al nombre y en la lista de conversaciones).
// HU-19 RF-03: la Secretaría figura como contacto, así que su rol tiene que leerse bien («Secretaría»), no como el valor interno.
const ETIQUETAS: Record<string, string> = {
  firmante: 'Ing. Legal',
  rt_calle: 'Técnico RT',
  administrador: 'Admin',
  secretaria: 'Secretaría',
  // HU-19 RF-13: la empresa conservadora aliada (la insignia de un contacto ECA lleva además su empresa, ver etiquetaDeContacto)
  eca: 'ECA',
};

export function etiquetaDeRol(rol?: string | null): string {
  if (!rol) return '';
  return ETIQUETAS[rol] ?? rol;
}

/**
 * La insignia de un contacto: la de su rol y, si es una ECA, «ECA · nombre de la empresa», para distinguirla del equipo interno (HU-19 RF-13).
 * Sin el nombre de la empresa dice solo «ECA».
 */
export function etiquetaDeContacto(rol?: string | null, eca?: string | null): string {
  if (rol === 'eca' && eca && eca.trim()) return `${etiquetaDeRol('eca')} · ${eca.trim()}`;
  return etiquetaDeRol(rol);
}
