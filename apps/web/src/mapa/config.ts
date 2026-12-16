// Constantes del mapa de la provincia de Buenos Aires (HU-20 RF-08; antes, solo CABA). Hay dos archivos: la provincia entera, que se lee del
// servidor por pedidos de rango, y un paquete más chico que se baja al celular. Los genera `npm run mapa:provincia` (HU-20 RNF-02), no van en el
// repositorio y el servidor los entrega desde su propia carpeta (HU-20 RO-02). Las tipografías y los íconos salen de `npm run mapa:assets`;
// todo se sirve desde esta misma app, sin servidores de terceros.

/** La provincia entera con todas las calles (PMTiles). No se baja: el mapa le pide solo los pedazos que va mostrando. */
export const URL_MAPA = '/mapa/archivos/provincia-ba.pmtiles';

/** El paquete que se baja para usar sin señal: la provincia hasta `ZOOM_BASE_DEL_PAQUETE` y el detalle de CABA, conurbano y La Plata. */
export const URL_PAQUETE = '/mapa/archivos/sin-senal.pmtiles';

/** Claves de las fuentes en el protocolo `pmtiles://`: lo guardado en el celular, y lo guardado completado con el servidor. */
export const CLAVE_FUENTE = 'guardado';
export const CLAVE_COMBINADA = 'guardado-y-servidor';

/**
 * Caché del navegador donde queda el mapa descargado, y las claves con que se guarda. Las claves conservan el nombre de cuando el mapa era
 * solo de CABA: cambiarlo dejaría huérfano el que ya está guardado en los celulares.
 */
export const CACHE_MAPA = 'mant-asc-mapa-v1';
export const CLAVE_CACHE = '/mapa/caba.pmtiles';
export const CLAVE_CACHE_NUEVO = '/mapa/caba.pmtiles?nuevo';

/** Dónde se anota qué versión se bajó y cuándo. */
export const STORAGE_MAPA = 'mant_asc_mapa';

/** Recuadro de la provincia con el que se generan los dos archivos (el mismo que el generador). */
export const PROVINCIA = { oeste: -63.4, sur: -41.1, este: -56.6, norte: -33.2 } as const;

/** Recuadro de CABA: es hasta donde llega el mapa que se bajaba antes. */
export const CABA = { oeste: -58.535, sur: -34.705, este: -58.335, norte: -34.525 } as const;

/** [longitud, latitud] del centro de CABA, como los pide MapLibre. */
export const CENTRO_CABA: [number, number] = [-58.435, -34.615];

/** Zoom: los archivos tienen mosaicos hasta el 15; más cerca se agranda el 15 (hasta 17). Alejado, lo frena antes el límite del mapa. */
export const ZOOM = { inicial: 11, min: 4, max: 17 } as const;

/** Hasta qué zoom tiene el paquete sin señal la provincia entera; de ahí en más solo hay detalle en CABA, conurbano y La Plata. */
export const ZOOM_BASE_DEL_PAQUETE = 10;

/**
 * Hasta dónde se puede arrastrar y alejar el mapa: el recuadro de la provincia, sin margen. Los archivos solo tienen datos ahí; con límites
 * más amplios el mapa se podría alejar o correr hasta mostrar el gris.
 */
export const LIMITES_DEL_MAPA: [[number, number], [number, number]] = [
  [PROVINCIA.oeste, PROVINCIA.sur],
  [PROVINCIA.este, PROVINCIA.norte],
];

/**
 * Los límites de quien tiene guardado el mapa de antes y no puede completarlo con el servidor. Sin margen: el archivo termina apenas
 * pasado el recuadro, y con el margen que tenía antes se veía una franja gris al llegar al borde sur.
 */
export const LIMITES_CABA: [[number, number], [number, number]] = [
  [CABA.oeste, CABA.sur],
  [CABA.este, CABA.norte],
];

/** Atribución obligatoria: datos de OpenStreetMap (ODbL) y estilo de Protomaps. */
export const ATRIBUCION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · ' +
  '<a href="https://github.com/protomaps/basemaps" target="_blank" rel="noopener">Protomaps</a>';

/** Textos de los controles de MapLibre en castellano (por defecto vienen en inglés). */
export const TEXTOS_DEL_MAPA: Record<string, string> = {
  'NavigationControl.ZoomIn': 'Acercar',
  'NavigationControl.ZoomOut': 'Alejar',
  'AttributionControl.ToggleAttribution': 'Mostrar u ocultar la atribución del mapa',
  'AttributionControl.MapFeedback': 'Comentarios sobre el mapa',
  'CooperativeGesturesHandler.WindowsHelpText': 'Usá Ctrl + la rueda del mouse para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usá ⌘ + la rueda del mouse para acercar el mapa',
  'CooperativeGesturesHandler.MobileHelpText': 'Usá dos dedos para mover el mapa',
};
