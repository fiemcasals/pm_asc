// HU-19 RF-13 — el chat en un celular: la lista de conversaciones y la conversación abierta se ven de a una (con 360 px de ancho no entran las dos).

/** Hasta qué ancho de pantalla (en px) se considera un celular. Es el mismo número que el de la regla `@media` de chat.css. */
export const ANCHO_MAXIMO_CELULAR_PX = 720;

/** La consulta de pantalla de un celular, para `window.matchMedia`. */
export const CONSULTA_CELULAR = `(max-width: ${ANCHO_MAXIMO_CELULAR_PX}px)`;

/**
 * ¿Se está viendo la conversación abierta? En una pantalla ancha, siempre (la lista y la conversación van una al lado de la otra); en un celular,
 * solo cuando se abrió una conversación de la lista. Lo que no se ve no se marca como leído ni cuenta como «ya visto» para los avisos del navegador.
 */
export function conversacionALaVista(celular: boolean, enConversacion: boolean): boolean {
  return !celular || enConversacion;
}
