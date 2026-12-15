// Piezas puras del script de la provincia (HU-20 RNF-02): argumentos, medidas, mosaicos y textos. Están aparte de
// `provincia.mjs` para poder probarlas sin red y sin el programa pmtiles.

/** Versión del CLI oficial con la que se probó el script. */
export const VERSION_CLI = '1.31.2';

/** Recuadros {oeste, sur, este, norte} en grados. */
export const PROVINCIA = { oeste: -63.4, sur: -41.1, este: -56.6, norte: -33.2 };
/** Conurbano y Gran La Plata: lo único que lleva detalle (zoom 11 a 15) en el paquete sin señal. */
export const DETALLE = { oeste: -58.95, sur: -35.05, este: -57.8, norte: -34.35 };

export const ZOOM_MAX = 15;
/** Hasta este zoom llega el paquete sin señal en toda la provincia; de ahí en adelante, sólo el detalle. */
export const ZOOM_BASE = 10;

/** Lo que la app llama «MB»: mebibytes (1 MB = 2^20 bytes), igual que `formatoTamano` de la web. */
export const MIB = 1024 * 1024;
export const LIMITE_EN_LINEA_MIB = 300;
export const LIMITE_SIN_SENAL_MIB = 60;

export const ARCHIVO_EN_LINEA = 'provincia-ba.pmtiles';
export const ARCHIVO_SIN_SENAL = 'sin-senal.pmtiles';

/** Puntos de control: en cada uno se pide el mosaico que lo contiene. */
export const LUGARES = {
  caba: { nombre: 'CABA (Obelisco)', lat: -34.6037, lon: -58.3816 },
  laPlata: { nombre: 'La Plata', lat: -34.9215, lon: -57.9545 },
  marDelPlata: { nombre: 'Mar del Plata', lat: -38.0055, lon: -57.5426 },
  bahiaBlanca: { nombre: 'Bahía Blanca', lat: -38.7183, lon: -62.2663 },
};

/** Qué mosaicos se piden a cada archivo y si tienen que traer contenido. */
export const CONTROLES_EN_LINEA = [
  { lugar: 'laPlata', z: 14, conContenido: true },
  { lugar: 'marDelPlata', z: 14, conContenido: true },
  { lugar: 'bahiaBlanca', z: 14, conContenido: true },
];
export const CONTROLES_SIN_SENAL = [
  { lugar: 'caba', z: 15, conContenido: true },
  { lugar: 'laPlata', z: 15, conContenido: true },
  { lugar: 'marDelPlata', z: 10, conContenido: true },
  { lugar: 'marDelPlata', z: 11, conContenido: false },
];

export const aMib = (bytes) => bytes / MIB;
export const formatoMib = (bytes) => `${aMib(bytes).toFixed(1).replace('.', ',')} MiB`;

/** `min_lon,min_lat,max_lon,max_lat`, el orden que pide `pmtiles extract --bbox`. */
export const bbox = (r) => `${r.oeste},${r.sur},${r.este},${r.norte}`;

/** El mosaico (z/x/y, esquema XYZ) que contiene el punto. */
export function mosaicoDe(lat, lon, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return { z, x, y };
}

/** Centro del mosaico, en grados: sirve para comprobar si un recuadro lo cubre. */
export function centroDelMosaico({ z, x, y }) {
  const n = 2 ** z;
  const lon = ((x + 0.5) / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) * 180) / Math.PI;
  return { lat, lon };
}

/** Un error esperado: el mensaje ya dice qué hacer y se muestra tal cual, sin pila. `codigo` es el de salida del proceso. */
export class ErrorDeUso extends Error {
  constructor(mensaje, codigo = 1) {
    super(mensaje);
    this.codigo = codigo;
  }
}

export const AYUDA = `Genera los dos archivos del mapa de la provincia de Buenos Aires con el CLI oficial pmtiles.

  npm run mapa:provincia                          # la última compilación de Protomaps
  npm run mapa:provincia -- --build 20261214      # una compilación puntual (AAAAMMDD)
  npm run mapa:provincia -- --salida deploy/mapa  # otra carpeta de salida
  npm run mapa:provincia -- --pmtiles C:\\ruta\\pmtiles.exe

Deja en la carpeta de salida (por defecto apps/web/public/mapa/archivos/, que git ignora):
  ${ARCHIVO_EN_LINEA}   la provincia entera, zoom 0 a ${ZOOM_MAX}, para el mapa en línea
  ${ARCHIVO_SIN_SENAL}       el paquete que se baja al celular para usar sin señal
  LEEME.txt               de qué compilación salieron y con qué licencia

Necesita Internet y el programa pmtiles ${VERSION_CLI} (https://github.com/protomaps/go-pmtiles/releases): en el PATH,
con --pmtiles o con la variable PMTILES_BIN.`;

/** Lee los argumentos de la línea de comandos. Tira ErrorDeUso si algo no se entiende. */
export function parsearArgumentos(argv) {
  const opciones = { build: null, salida: null, pmtiles: null, ayuda: false };
  const conValor = new Set(['build', 'salida', 'pmtiles']);
  for (let i = 0; i < argv.length; i++) {
    const [crudo, inline] = argv[i].split(/=(.*)/s, 2);
    if (crudo === '--ayuda' || crudo === '--help' || crudo === '-h') { opciones.ayuda = true; continue; }
    const nombre = crudo.startsWith('--') ? crudo.slice(2) : null;
    if (!nombre || !conValor.has(nombre)) throw new ErrorDeUso(`No entiendo «${argv[i]}». Con --ayuda se ven las opciones.`, 2);
    const valor = inline ?? argv[++i];
    if (valor === undefined || valor.startsWith('--')) throw new ErrorDeUso(`Falta el valor de --${nombre}.`, 2);
    opciones[nombre] = valor;
  }
  if (opciones.build !== null) fechaDeBuild(opciones.build);
  return opciones;
}

/** «20261214» → «14/12/2026». Tira ErrorDeUso si no es una fecha AAAAMMDD real. */
export function fechaDeBuild(build) {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(build);
  const fecha = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!m || fecha.getUTCFullYear() !== +m[1] || fecha.getUTCMonth() !== +m[2] - 1 || fecha.getUTCDate() !== +m[3]) {
    throw new ErrorDeUso(`«${build}» no es una compilación válida: tiene que ser una fecha AAAAMMDD, por ejemplo 20261214.`, 2);
  }
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** «pmtiles 1.31.2, commit …» → «1.31.2» (o null si no se reconoce). */
export function parsearVersionCli(texto) {
  return /\b(\d+\.\d+\.\d+)\b/.exec(texto)?.[1] ?? null;
}

/** Compara el encabezado de un archivo con lo que se espera: zoom 0 a 15 y el recuadro de la provincia. */
export function verificarEncabezado(encabezado, nombre) {
  const resultados = [];
  const { minzoom, maxzoom, bounds } = encabezado ?? {};
  resultados.push({
    ok: minzoom === 0 && maxzoom === ZOOM_MAX,
    texto: `${nombre}: zoom ${minzoom} a ${maxzoom} (se espera 0 a ${ZOOM_MAX})`,
  });
  const esperado = [PROVINCIA.oeste, PROVINCIA.sur, PROVINCIA.este, PROVINCIA.norte];
  const coincide = Array.isArray(bounds) && bounds.length === 4 && bounds.every((v, i) => Math.abs(v - esperado[i]) < 0.01);
  resultados.push({
    ok: coincide,
    texto: `${nombre}: recuadro ${Array.isArray(bounds) ? bounds.join(', ') : 'desconocido'} (se espera ${esperado.join(', ')})`,
  });
  return resultados;
}

/** Los dos límites de peso, en MiB. */
export function verificarTamanos({ enLinea, sinSenal }) {
  return [
    { ok: aMib(enLinea) < LIMITE_EN_LINEA_MIB, texto: `${ARCHIVO_EN_LINEA}: ${formatoMib(enLinea)} (tiene que pesar menos de ${LIMITE_EN_LINEA_MIB} MiB)` },
    { ok: aMib(sinSenal) <= LIMITE_SIN_SENAL_MIB, texto: `${ARCHIVO_SIN_SENAL}: ${formatoMib(sinSenal)} (tiene que pesar ${LIMITE_SIN_SENAL_MIB} MiB o menos)` },
  ];
}

export function textoDelControl(control) {
  const { nombre } = LUGARES[control.lugar];
  const { z, x, y } = mosaicoDe(LUGARES[control.lugar].lat, LUGARES[control.lugar].lon, control.z);
  return `${nombre}, zoom ${z} (mosaico ${z}/${x}/${y}): ${control.conContenido ? 'tiene que traer contenido' : 'tiene que estar vacío'}`;
}

/** El LEEME.txt que queda junto a los archivos. */
export function armarLeeme({ build, origen, tamanos, generadoEn }) {
  const fecha = fechaDeBuild(build);
  return `Mapa de la provincia de Buenos Aires (${ARCHIVO_EN_LINEA} y ${ARCHIVO_SIN_SENAL})
${'='.repeat(70)}

Compilación de Protomaps usada: ${build} (${fecha})
Origen: ${origen}/${build}.pmtiles
Generado el ${generadoEn} con \`npm run mapa:provincia\` y pmtiles ${VERSION_CLI}.

${ARCHIVO_EN_LINEA} (${formatoMib(tamanos.enLinea)})
  La provincia entera (oeste ${PROVINCIA.oeste}, sur ${PROVINCIA.sur}, este ${PROVINCIA.este}, norte ${PROVINCIA.norte}), zoom 0 a ${ZOOM_MAX}.
  Es el que lee el mapa con conexión.

${ARCHIVO_SIN_SENAL} (${formatoMib(tamanos.sinSenal)})
  La provincia hasta zoom ${ZOOM_BASE}, más el detalle de zoom ${ZOOM_BASE + 1} a ${ZOOM_MAX} sólo en CABA, el conurbano y el Gran La Plata
  (oeste ${DETALLE.oeste}, sur ${DETALLE.sur}, este ${DETALLE.este}, norte ${DETALLE.norte}). Es lo que el celular baja para usar el mapa sin señal.

Datos: (c) OpenStreetMap contributors, licencia Open Database License (ODbL) 1.0: https://www.openstreetmap.org/copyright
Estilo y compilación: Protomaps (https://github.com/protomaps/basemaps).

Estos archivos NO van al repositorio: Protomaps sólo conserva las compilaciones recientes, así que conviene guardar una copia
de los dos ya generados fuera del servidor. Regenerarlos da una versión más nueva de los datos.
Para subirlos al servidor se copian con un nombre temporal (por ejemplo ${ARCHIVO_EN_LINEA}.tmp) y se renombran al terminar,
para que nadie lea un archivo a medio escribir.
`;
}
