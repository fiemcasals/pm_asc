// Genera los dos archivos del mapa de la provincia de Buenos Aires (HU-20 RNF-02):
//
//   npm run mapa:provincia                          # la última compilación de Protomaps
//   npm run mapa:provincia -- --build 20261214      # una compilación puntual
//   npm run mapa:provincia -- --salida deploy/mapa  # otra carpeta de salida
//
// Usa el CLI oficial `pmtiles` (extract y merge), que lee la compilación diaria de Protomaps (datos de OpenStreetMap,
// ODbL) con pedidos de rango: el script de CABA baja mosaico por mosaico y para la provincia serían ~750 mil pedidos.
// Produce, en apps/web/public/mapa/archivos/ (git la ignora) o en la carpeta de --salida:
//   provincia-ba.pmtiles   la provincia entera, zoom 0 a 15 (el mapa con conexión)
//   sin-senal.pmtiles      la provincia hasta zoom 10 + detalle de zoom 11 a 15 en CABA, conurbano y Gran La Plata
//   LEEME.txt              de qué compilación salieron y con qué licencia
// No sube nada a ningún servidor ni toca la app web: los archivos viven en el servidor (RO-02), no en git.
//
// Todo se arma en una carpeta temporal dentro de la de salida y sólo se pasa a su lugar si las verificaciones dan bien:
// si algo falla, los archivos que ya estaban quedan como estaban.
import { spawnSync } from 'node:child_process';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ARCHIVO_EN_LINEA, ARCHIVO_SIN_SENAL, AYUDA, CONTROLES_EN_LINEA, CONTROLES_SIN_SENAL, DETALLE, ErrorDeUso, LUGARES,
  PROVINCIA, VERSION_CLI, ZOOM_BASE, ZOOM_MAX, armarLeeme, bbox, formatoMib, mosaicoDe, parsearArgumentos,
  parsearVersionCli, textoDelControl, verificarEncabezado, verificarTamanos,
} from './provincia-lib.mjs';

const ORIGEN_POR_DEFECTO = 'https://build.protomaps.com';
const LISTA_POR_DEFECTO = 'https://build-metadata.protomaps.dev/builds.json';
const SALIDA_POR_DEFECTO = resolve(import.meta.dirname, '..', '..', 'apps', 'web', 'public', 'mapa', 'archivos');

/** Corre el CLI. Con `capturar` devuelve su salida; si no, la deja ver (así se ve el avance de la descarga). */
export function ejecutarReal(cli, args, { capturar = false } = {}) {
  const r = spawnSync(cli, args, capturar ? { maxBuffer: 256 * 1024 * 1024 } : { stdio: 'inherit' });
  return { status: r.status, stdout: r.stdout ?? Buffer.alloc(0), error: r.error };
}

/** Un pedido HTTP. Tira si no hay conexión; si el servidor contesta (aunque sea 404), devuelve el estado. */
export async function pedirReal(url, metodo = 'GET') {
  const res = await fetch(url, { method: metodo, signal: AbortSignal.timeout(30_000) });
  return { status: res.status, texto: metodo === 'GET' ? await res.text() : '' };
}

const consola = {
  info: (m) => console.log(m),
  ok: (m) => console.log(`  ✓ ${m}`),
  mal: (m) => console.log(`  ✗ ${m}`),
  aviso: (m) => console.warn(`Aviso: ${m}`),
  error: (m) => console.error(`\nError: ${m}`),
};

const sinConexion = (host, causa) => new ErrorDeUso(
  `No hay conexión con ${host} (${causa}). Revisá la conexión a Internet y volvé a correr el mismo comando.`,
);

/** La compilación a usar: la pedida con --build o la última de la lista; en los dos casos se comprueba que exista. */
async function resolverBuild({ build, pedir, origen, lista }) {
  let elegido = build;
  if (!elegido) {
    let res;
    try { res = await pedir(lista, 'GET'); } catch (e) { throw sinConexion(new URL(lista).host, e.cause?.code ?? e.message); }
    if (res.status !== 200) {
      throw new ErrorDeUso(`Protomaps contestó HTTP ${res.status} al pedir la lista de compilaciones. Probá de nuevo en un rato o indicá una con --build AAAAMMDD.`);
    }
    const compilaciones = JSON.parse(res.texto);
    elegido = String(compilaciones.at(-1)?.key ?? '').replace(/\.pmtiles$/, '');
  }
  let res;
  try { res = await pedir(`${origen}/${elegido}.pmtiles`, 'HEAD'); } catch (e) { throw sinConexion(new URL(origen).host, e.cause?.code ?? e.message); }
  if (res.status === 404) {
    throw new ErrorDeUso(
      `La compilación ${elegido} ya no existe en Protomaps (sólo guardan las recientes). `
      + 'Corré el comando sin --build para usar la última, o elegí una más nueva con --build AAAAMMDD.',
    );
  }
  if (res.status !== 200) throw new ErrorDeUso(`Protomaps contestó HTTP ${res.status} al buscar la compilación ${elegido}. Probá de nuevo en un rato.`);
  return elegido;
}

/** Las comprobaciones sobre los archivos ya armados. Devuelve si todas dieron bien. */
async function verificar({ cli, ejecutar, enLinea, sinSenal, log }) {
  const resultados = [];
  const encabezado = (ruta, nombre) => {
    const r = ejecutar(cli, ['show', ruta, '--header-json'], { capturar: true });
    try {
      if (r.status !== 0) throw new Error(`el CLI salió con código ${r.status}`);
      return verificarEncabezado(JSON.parse(r.stdout.toString()), nombre);
    } catch (e) {
      return [{ ok: false, texto: `${nombre}: no se pudo leer el encabezado (${e.message})` }];
    }
  };
  const mosaicos = (ruta, nombre, controles) => controles.map((c) => {
    const { lat, lon } = LUGARES[c.lugar];
    const { z, x, y } = mosaicoDe(lat, lon, c.z);
    const r = ejecutar(cli, ['tile', ruta, String(z), String(x), String(y)], { capturar: true });
    if (r.status !== 0) return { ok: false, texto: `${nombre}: el CLI no pudo leer el mosaico ${z}/${x}/${y}` };
    const conContenido = r.stdout.length > 0;
    return { ok: conContenido === c.conContenido, texto: `${nombre}, ${textoDelControl(c)} → ${r.stdout.length} bytes` };
  });

  const tamanoEnLinea = (await stat(enLinea)).size;
  const tamanoSinSenal = (await stat(sinSenal)).size;
  resultados.push(
    ...encabezado(enLinea, ARCHIVO_EN_LINEA), ...encabezado(sinSenal, ARCHIVO_SIN_SENAL),
    ...verificarTamanos({ enLinea: tamanoEnLinea, sinSenal: tamanoSinSenal }),
    ...mosaicos(enLinea, ARCHIVO_EN_LINEA, CONTROLES_EN_LINEA), ...mosaicos(sinSenal, ARCHIVO_SIN_SENAL, CONTROLES_SIN_SENAL),
  );
  for (const r of resultados) (r.ok ? log.ok : log.mal)(r.texto);
  return { ok: resultados.every((r) => r.ok), tamanos: { enLinea: tamanoEnLinea, sinSenal: tamanoSinSenal } };
}

/**
 * El flujo completo. Devuelve el código de salida (0 bien, 1 falló algo esperable, 2 argumentos mal) en vez de
 * cortar el proceso, para poder probarlo; los pedidos de red y el CLI entran como parámetros por lo mismo.
 */
export async function generar({
  argv, env = process.env, ejecutar = ejecutarReal, pedir = pedirReal, log = consola, salidaPorDefecto = SALIDA_POR_DEFECTO, ahora = () => new Date(),
}) {
  try {
    const opciones = parsearArgumentos(argv);
    if (opciones.ayuda) { log.info(AYUDA); return 0; }

    // 1. El CLI, antes que nada: no hace falta red para saber si está.
    const cli = opciones.pmtiles ?? env.PMTILES_BIN ?? 'pmtiles';
    const version = ejecutar(cli, ['version'], { capturar: true });
    if (version.error || version.status !== 0) {
      throw new ErrorDeUso(
        `No encuentro el programa pmtiles (probé con «${cli}»). Bajá la versión ${VERSION_CLI} de `
        + 'https://github.com/protomaps/go-pmtiles/releases, descomprimilo y ponelo en el PATH, '
        + 'o indicá dónde está con --pmtiles <ruta> (o con la variable PMTILES_BIN).',
      );
    }
    const instalada = parsearVersionCli(version.stdout.toString());
    if (instalada !== VERSION_CLI) log.aviso(`el script se probó con pmtiles ${VERSION_CLI} y tenés ${instalada ?? 'una versión que no reconozco'}.`);

    // 2. La compilación de Protomaps.
    const origen = env.MAPA_PROTOMAPS_ORIGEN ?? ORIGEN_POR_DEFECTO;
    const build = await resolverBuild({ build: opciones.build, pedir, origen, lista: env.MAPA_PROTOMAPS_LISTA ?? LISTA_POR_DEFECTO });
    const url = `${origen}/${build}.pmtiles`;
    log.info(`Compilación de Protomaps: ${build}\nOrigen: ${url}`);

    // 3. Armar los archivos en una carpeta temporal de la misma carpeta de salida (así el rename final es atómico).
    const salida = resolve(opciones.salida ?? salidaPorDefecto);
    await mkdir(salida, { recursive: true });
    for (const resto of (await readdir(salida)).filter((n) => n.startsWith('.generando-'))) {
      await rm(join(salida, resto), { recursive: true, force: true });
    }
    const temporal = join(salida, `.generando-${process.pid}`);
    await mkdir(temporal);
    try {
      const enLinea = join(temporal, ARCHIVO_EN_LINEA);
      const sinSenal = join(temporal, ARCHIVO_SIN_SENAL);
      const base = join(temporal, 'base.pmtiles');
      const detalle = join(temporal, 'detalle.pmtiles');
      const correr = (titulo, args) => {
        log.info(`\n${titulo}`);
        const r = ejecutar(cli, args);
        if (r.error || r.status !== 0) {
          throw new ErrorDeUso(`El CLI de pmtiles falló en «${args[0]}» (código ${r.status ?? r.error?.code}). Si fue por la conexión, volvé a correr el mismo comando.`);
        }
      };
      correr(`1/4  ${ARCHIVO_EN_LINEA}: la provincia entera, zoom 0 a ${ZOOM_MAX}`,
        ['extract', url, enLinea, `--bbox=${bbox(PROVINCIA)}`, `--maxzoom=${ZOOM_MAX}`]);
      correr(`2/4  ${ARCHIVO_SIN_SENAL}, base: la provincia hasta zoom ${ZOOM_BASE}`,
        ['extract', url, base, `--bbox=${bbox(PROVINCIA)}`, `--maxzoom=${ZOOM_BASE}`]);
      correr(`3/4  ${ARCHIVO_SIN_SENAL}, detalle: CABA, conurbano y Gran La Plata, zoom ${ZOOM_BASE + 1} a ${ZOOM_MAX}`,
        ['extract', url, detalle, `--bbox=${bbox(DETALLE)}`, `--minzoom=${ZOOM_BASE + 1}`, `--maxzoom=${ZOOM_MAX}`]);
      correr(`4/4  ${ARCHIVO_SIN_SENAL}: unir la base con el detalle`, ['merge', base, detalle, sinSenal]);

      log.info('\nVerificaciones');
      const verificacion = await verificar({ cli, ejecutar, enLinea, sinSenal, log });
      if (!verificacion.ok) {
        throw new ErrorDeUso('Alguna verificación falló: no se reemplazó ningún archivo. Si cambió la compilación o los recuadros, revisá los valores de scripts/mapa/provincia-lib.mjs.');
      }

      await writeFile(join(temporal, 'LEEME.txt'), armarLeeme({
        build, origen, tamanos: verificacion.tamanos, generadoEn: ahora().toISOString().slice(0, 10),
      }));
      for (const nombre of [ARCHIVO_EN_LINEA, ARCHIVO_SIN_SENAL, 'LEEME.txt']) await rename(join(temporal, nombre), join(salida, nombre));
      log.info(`\nListo, en ${salida}\n  ${ARCHIVO_EN_LINEA}  ${formatoMib(verificacion.tamanos.enLinea)}\n  ${ARCHIVO_SIN_SENAL}  ${formatoMib(verificacion.tamanos.sinSenal)}`);
      return 0;
    } finally {
      await rm(temporal, { recursive: true, force: true });
    }
  } catch (e) {
    if (!(e instanceof ErrorDeUso)) throw e;
    log.error(e.message);
    return e.codigo ?? 1;
  }
}

// Sólo corre cuando se lo invoca desde la línea de comandos, no cuando lo importan las pruebas.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await generar({ argv: process.argv.slice(2) });
}
