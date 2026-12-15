// Pruebas de `npm run mapa:provincia` (HU-20 RNF-02): `npm run test:scripts`.
// El CLI de pmtiles y la red se reemplazan por simulaciones, así que corren sin Internet y en un instante; la corrida con el
// CLI real y la compilación real está en docs/pruebas/hu-20-observaciones-y-correcciones/RNF-02-entrega.md.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { generar } from './provincia.mjs';
import {
  ARCHIVO_EN_LINEA, ARCHIVO_SIN_SENAL, DETALLE, LUGARES, MIB, PROVINCIA, VERSION_CLI, aMib, armarLeeme, bbox, centroDelMosaico,
  fechaDeBuild, formatoMib, mosaicoDe, parsearArgumentos, parsearVersionCli, verificarEncabezado, verificarTamanos,
} from './provincia-lib.mjs';

const temporales = [];
const carpetaTemporal = () => { const d = mkdtempSync(join(tmpdir(), 'mapa-provincia-')); temporales.push(d); return d; };
after(() => { for (const d of temporales) rmSync(d, { recursive: true, force: true }); });

describe('medidas y mosaicos', () => {
  it('calcula el mosaico de un punto (los mismos que devuelve el CLI real)', () => {
    assert.deepEqual(mosaicoDe(LUGARES.caba.lat, LUGARES.caba.lon, 15), { z: 15, x: 11069, y: 19744 });
    assert.deepEqual(mosaicoDe(LUGARES.laPlata.lat, LUGARES.laPlata.lon, 15), { z: 15, x: 11108, y: 19779 });
    assert.deepEqual(mosaicoDe(LUGARES.marDelPlata.lat, LUGARES.marDelPlata.lon, 10), { z: 10, x: 348, y: 629 });
  });

  it('el centro de un mosaico cae dentro de ese mismo mosaico', () => {
    for (const z of [10, 11, 14, 15]) {
      const m = mosaicoDe(LUGARES.bahiaBlanca.lat, LUGARES.bahiaBlanca.lon, z);
      const c = centroDelMosaico(m);
      assert.deepEqual(mosaicoDe(c.lat, c.lon, z), m);
    }
  });

  it('mide en MiB, igual que la app (11.190.165 bytes son «10,7 MiB»)', () => {
    assert.equal(MIB, 1_048_576);
    assert.equal(formatoMib(11_190_165), '10,7 MiB');
    assert.equal(formatoMib(52_076_793), '49,7 MiB');
    assert.ok(Math.abs(aMib(11_190_165) - 10.672) < 0.001);
  });

  it('arma el recuadro en el orden que pide pmtiles: oeste, sur, este, norte', () => {
    assert.equal(bbox(PROVINCIA), '-63.4,-41.1,-56.6,-33.2');
    assert.equal(bbox(DETALLE), '-58.95,-35.05,-57.8,-34.35');
  });
});

describe('argumentos', () => {
  it('sin nada, todo en su valor por defecto', () => {
    assert.deepEqual(parsearArgumentos([]), { build: null, salida: null, pmtiles: null, ayuda: false });
  });

  it('acepta --opcion valor y --opcion=valor', () => {
    const a = parsearArgumentos(['--build', '20261214', '--salida=deploy/mapa', '--pmtiles', 'C:\\bin\\pmtiles.exe']);
    assert.deepEqual(a, { build: '20261214', salida: 'deploy/mapa', pmtiles: 'C:\\bin\\pmtiles.exe', ayuda: false });
    assert.equal(parsearArgumentos(['--ayuda']).ayuda, true);
  });

  it('rechaza lo que no entiende, con código 2', () => {
    for (const malos of [['--zoom', '12'], ['--build'], ['--build', '--salida', 'x'], ['suelto'], ['--build', 'abc'], ['--build', '2026121']]) {
      assert.throws(() => parsearArgumentos(malos), (e) => e.codigo === 2, `debía rechazar ${malos.join(' ')}`);
    }
  });

  it('la compilación tiene que ser una fecha real', () => {
    assert.equal(fechaDeBuild('20261214'), '14/12/2026');
    assert.throws(() => fechaDeBuild('20260230'), /AAAAMMDD/);
    assert.throws(() => fechaDeBuild('20261340'), /AAAAMMDD/);
  });

  it('reconoce la versión del CLI', () => {
    assert.equal(parsearVersionCli('pmtiles 1.31.2, commit a3e4951, built at 2026-07-22'), '1.31.2');
    assert.equal(parsearVersionCli('nada'), null);
  });
});

describe('verificaciones', () => {
  const bien = { minzoom: 0, maxzoom: 15, bounds: [-63.4, -41.1, -56.6, -33.2] };

  it('el encabezado correcto pasa y el incorrecto no', () => {
    assert.ok(verificarEncabezado(bien, 'x').every((r) => r.ok));
    assert.ok(verificarEncabezado({ ...bien, maxzoom: 14 }, 'x').some((r) => !r.ok));
    assert.ok(verificarEncabezado({ ...bien, minzoom: 2 }, 'x').some((r) => !r.ok));
    assert.ok(verificarEncabezado({ ...bien, bounds: [-58.5, -34.7, -58.3, -34.5] }, 'x').some((r) => !r.ok));
    assert.ok(verificarEncabezado({}, 'x').some((r) => !r.ok));
  });

  it('los límites de peso: la provincia menos de 300 MiB, el paquete 60 MiB o menos', () => {
    const ok = (enLinea, sinSenal) => verificarTamanos({ enLinea, sinSenal }).every((r) => r.ok);
    assert.ok(ok(265 * MIB, 49.7 * MIB));
    assert.ok(!ok(300 * MIB, 10 * MIB), '300 MiB justos ya no es «menos de 300»');
    assert.ok(ok(299 * MIB, 60 * MIB), '60 MiB justos entra');
    assert.ok(!ok(10 * MIB, 60 * MIB + 1));
  });

  it('el LEEME dice de qué compilación salió y la licencia', () => {
    const t = armarLeeme({ build: '20261214', origen: 'https://build.protomaps.com', tamanos: { enLinea: 253 * MIB, sinSenal: 49.7 * MIB }, generadoEn: '2026-12-15' });
    for (const esperado of ['20261214 (14/12/2026)', 'https://build.protomaps.com/20261214.pmtiles', 'ODbL', 'OpenStreetMap', ARCHIVO_EN_LINEA, ARCHIVO_SIN_SENAL, `pmtiles ${VERSION_CLI}`]) {
      assert.ok(t.includes(esperado), `falta «${esperado}» en el LEEME`);
    }
  });
});

// --- El flujo completo, con un CLI simulado -------------------------------------------------------------------------

/**
 * Simula `pmtiles`: cada archivo es una lista de capas {minzoom, maxzoom, bbox}; `tile` devuelve contenido si alguna capa cubre
 * el centro del mosaico, y `show` resume el encabezado. Los archivos se escriben de verdad (con su tamaño) para que el script los mida y los mueva.
 */
function cliSimulado({ tamanos = {}, version = `pmtiles ${VERSION_CLI}, commit abc`, sinCli = false, falla = null, capa = (c) => c } = {}) {
  const archivos = new Map();
  const llamadas = [];
  const tamanoDe = (nombre) => tamanos[nombre] ?? 1000;
  const escribir = (ruta, bytes) => { writeFileSync(ruta, ''); truncateSync(ruta, bytes); };
  const ejecutar = (cli, args) => {
    llamadas.push({ cli, args });
    if (sinCli) return { status: null, stdout: Buffer.alloc(0), error: new Error('ENOENT') };
    const [orden, ...resto] = args;
    const bandera = (n) => resto.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
    if (falla === orden) return { status: 1, stdout: Buffer.alloc(0) };
    switch (orden) {
      case 'version': return { status: 0, stdout: Buffer.from(version) };
      case 'extract': {
        const [, salida] = resto;
        const [oeste, sur, este, norte] = bandera('bbox').split(',').map(Number);
        archivos.set(salida, [capa({ minzoom: Number(bandera('minzoom') ?? 0), maxzoom: Number(bandera('maxzoom') ?? 15), bbox: [oeste, sur, este, norte] })]);
        escribir(salida, tamanoDe(basename(salida)));
        return { status: 0, stdout: Buffer.alloc(0) };
      }
      case 'merge': {
        const entradas = resto.slice(0, -1);
        const salida = resto.at(-1);
        archivos.set(salida, entradas.flatMap((e) => archivos.get(e)));
        escribir(salida, entradas.reduce((suma, e) => suma + statSync(e).size, 0));
        return { status: 0, stdout: Buffer.alloc(0) };
      }
      case 'show': {
        const capas = archivos.get(resto[0]);
        const bounds = [Math.min(...capas.map((c) => c.bbox[0])), Math.min(...capas.map((c) => c.bbox[1])), Math.max(...capas.map((c) => c.bbox[2])), Math.max(...capas.map((c) => c.bbox[3]))];
        return { status: 0, stdout: Buffer.from(JSON.stringify({ minzoom: Math.min(...capas.map((c) => c.minzoom)), maxzoom: Math.max(...capas.map((c) => c.maxzoom)), bounds })) };
      }
      case 'tile': {
        const [ruta, z, x, y] = resto;
        const { lat, lon } = centroDelMosaico({ z: Number(z), x: Number(x), y: Number(y) });
        const cubre = archivos.get(ruta).some((c) => Number(z) >= c.minzoom && Number(z) <= c.maxzoom && lon >= c.bbox[0] && lon <= c.bbox[2] && lat >= c.bbox[1] && lat <= c.bbox[3]);
        return { status: 0, stdout: Buffer.alloc(cubre ? 100 : 0) };
      }
      default: return { status: 1, stdout: Buffer.alloc(0) };
    }
  };
  return { ejecutar, llamadas };
}

/** Simula la red: `existen` son las compilaciones que hay; `lista` lo que devuelve builds.json. */
function redSimulada({ existen = ['20261214', '20261215'], lista = existen, caida = false } = {}) {
  const pedidos = [];
  const pedir = async (url, metodo = 'GET') => {
    pedidos.push({ url, metodo });
    if (caida) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
    if (url.endsWith('builds.json')) return { status: 200, texto: JSON.stringify(lista.map((b) => ({ key: `${b}.pmtiles` }))) };
    const build = /\/(\d{8})\.pmtiles$/.exec(url)?.[1];
    return { status: existen.includes(build) ? 200 : 404, texto: '' };
  };
  return { pedir, pedidos };
}

function registro() {
  const m = { info: [], ok: [], mal: [], aviso: [], error: [] };
  return { m, log: Object.fromEntries(Object.keys(m).map((k) => [k, (t) => m[k].push(t)])) };
}

const correr = async ({ argv = ['--build', '20261214'], cli = cliSimulado(), red = redSimulada(), env = {}, salida = join(carpetaTemporal(), 'salida') } = {}) => {
  const { m, log } = registro();
  const codigo = await generar({ argv: [...argv, '--salida', salida], env, ejecutar: cli.ejecutar, pedir: red.pedir, log, ahora: () => new Date('2026-12-15T12:00:00Z') });
  return { codigo, m, salida, cli, red };
};

describe('npm run mapa:provincia', () => {
  it('genera los dos archivos y el LEEME en la carpeta indicada', async () => {
    const r = await correr();
    assert.equal(r.codigo, 0, r.m.error.join('\n'));
    assert.deepEqual(readdirSync(r.salida).sort(), ['LEEME.txt', ARCHIVO_EN_LINEA, ARCHIVO_SIN_SENAL].sort());
    const leeme = readFileSync(join(r.salida, 'LEEME.txt'), 'utf8');
    assert.match(leeme, /20261214 \(14\/12\/2026\)/);
    assert.match(leeme, /ODbL/);
    assert.equal(r.m.mal.length, 0);
  });

  it('pide a pmtiles lo que dice la tarea: la provincia a zoom 15, la base a zoom 10, el detalle de 11 a 15 y la unión', async () => {
    const r = await correr();
    const extract = r.cli.llamadas.filter((l) => l.args[0] === 'extract').map((l) => l.args.filter((a) => a.startsWith('--')));
    assert.deepEqual(extract, [
      [`--bbox=${bbox(PROVINCIA)}`, '--maxzoom=15'],
      [`--bbox=${bbox(PROVINCIA)}`, '--maxzoom=10'],
      [`--bbox=${bbox(DETALLE)}`, '--minzoom=11', '--maxzoom=15'],
    ]);
    assert.equal(r.cli.llamadas.filter((l) => l.args[0] === 'merge').length, 1);
    assert.ok(r.cli.llamadas.filter((l) => l.args[0] === 'extract').every((l) => l.args[1] === 'https://build.protomaps.com/20261214.pmtiles'));
  });

  it('sin --build usa la última compilación de la lista', async () => {
    const r = await correr({ argv: [], red: redSimulada({ existen: ['20261213', '20261215'] }) });
    assert.equal(r.codigo, 0, r.m.error.join('\n'));
    assert.ok(r.cli.llamadas.some((l) => l.args[1] === 'https://build.protomaps.com/20261215.pmtiles'));
  });

  it('no deja nada suelto: sólo escribe dentro de la carpeta de salida y sin restos temporales', async () => {
    const raiz = carpetaTemporal();
    const r = await correr({ salida: join(raiz, 'salida') });
    assert.equal(r.codigo, 0);
    assert.deepEqual(readdirSync(raiz), ['salida']);
    assert.ok(!readdirSync(join(raiz, 'salida')).some((n) => n.startsWith('.generando-')));
  });

  it('si falta el programa pmtiles, se detiene antes de tocar la red y dice qué hacer', async () => {
    const r = await correr({ cli: cliSimulado({ sinCli: true }) });
    assert.equal(r.codigo, 1);
    assert.match(r.m.error[0], /No encuentro el programa pmtiles/);
    assert.match(r.m.error[0], /--pmtiles/);
    assert.match(r.m.error[0], /PMTILES_BIN/);
    assert.equal(r.red.pedidos.length, 0);
    assert.ok(!existsSync(r.salida));
  });

  it('usa el programa indicado con --pmtiles o con PMTILES_BIN', async () => {
    const a = await correr({ argv: ['--build', '20261214', '--pmtiles', 'C:\\bin\\pmtiles.exe'] });
    assert.ok(a.cli.llamadas.every((l) => l.cli === 'C:\\bin\\pmtiles.exe'));
    const b = await correr({ env: { PMTILES_BIN: '/opt/pmtiles' } });
    assert.ok(b.cli.llamadas.every((l) => l.cli === '/opt/pmtiles'));
    const c = await correr();
    assert.ok(c.cli.llamadas.every((l) => l.cli === 'pmtiles'));
  });

  it('si la compilación pedida ya no existe, lo dice y sugiere --build, sin bajar nada', async () => {
    const r = await correr({ argv: ['--build', '20261125'] });
    assert.equal(r.codigo, 1);
    assert.match(r.m.error[0], /20261125 ya no existe/);
    assert.match(r.m.error[0], /--build AAAAMMDD/);
    assert.equal(r.cli.llamadas.filter((l) => l.args[0] === 'extract').length, 0);
  });

  it('si no hay red, lo dice y pide revisar la conexión', async () => {
    for (const argv of [['--build', '20261214'], []]) {
      const r = await correr({ argv, red: redSimulada({ caida: true }) });
      assert.equal(r.codigo, 1);
      assert.match(r.m.error[0], /No hay conexión/);
      assert.match(r.m.error[0], /volvé a correr el mismo comando/);
    }
  });

  it('si el CLI falla a mitad de camino, dice que se puede volver a correr y no deja restos', async () => {
    const r = await correr({ cli: cliSimulado({ falla: 'merge' }) });
    assert.equal(r.codigo, 1);
    assert.match(r.m.error[0], /«merge»/);
    assert.match(r.m.error[0], /volvé a correr/);
    assert.deepEqual(readdirSync(r.salida), []);
  });

  it('con argumentos que no entiende sale con código 2 sin llamar a nada', async () => {
    const r = await correr({ argv: ['--build', 'abc'] });
    assert.equal(r.codigo, 2);
    assert.equal(r.cli.llamadas.length, 0);
    assert.equal(r.red.pedidos.length, 0);
  });

  it('--ayuda muestra el uso y sale bien', async () => {
    const r = await correr({ argv: ['--ayuda'] });
    assert.equal(r.codigo, 0);
    assert.match(r.m.info[0], /npm run mapa:provincia/);
    assert.equal(r.cli.llamadas.length, 0);
  });

  it('una versión distinta del CLI avisa pero sigue', async () => {
    const r = await correr({ cli: cliSimulado({ version: 'pmtiles 1.30.0, commit abc' }) });
    assert.equal(r.codigo, 0);
    assert.match(r.m.aviso[0], /1\.31\.2/);
  });

  describe('si una verificación falla, no se reemplaza ningún archivo', () => {
    const conArchivosViejos = () => {
      const salida = join(carpetaTemporal(), 'salida');
      return { salida, preparar: () => { writeFileSync(join(salida, ARCHIVO_EN_LINEA), 'viejo'); writeFileSync(join(salida, ARCHIVO_SIN_SENAL), 'viejo'); } };
    };
    const sinCambios = (salida) => {
      assert.equal(readFileSync(join(salida, ARCHIVO_EN_LINEA), 'utf8'), 'viejo');
      assert.equal(readFileSync(join(salida, ARCHIVO_SIN_SENAL), 'utf8'), 'viejo');
      assert.ok(!existsSync(join(salida, 'LEEME.txt')));
      assert.ok(!readdirSync(salida).some((n) => n.startsWith('.generando-')));
    };
    const correrConViejos = async (cli) => {
      const { salida, preparar } = conArchivosViejos();
      mkdirSync(salida, { recursive: true });
      preparar();
      return correr({ cli, salida });
    };

    it('el paquete sin señal pesa más de 60 MiB', async () => {
      const r = await correrConViejos(cliSimulado({ tamanos: { 'base.pmtiles': 40 * MIB, 'detalle.pmtiles': 21 * MIB } }));
      assert.equal(r.codigo, 1);
      assert.ok(r.m.mal.some((t) => t.includes(`${ARCHIVO_SIN_SENAL}: 61,0 MiB`)), r.m.mal.join('\n'));
      sinCambios(r.salida);
    });

    it('el paquete sin señal pesa justo 60 MiB: pasa', async () => {
      const r = await correr({ cli: cliSimulado({ tamanos: { 'base.pmtiles': 40 * MIB, 'detalle.pmtiles': 20 * MIB } }) });
      assert.equal(r.codigo, 0, r.m.mal.join('\n'));
    });

    it('la provincia en línea llega a 300 MiB', async () => {
      const r = await correrConViejos(cliSimulado({ tamanos: { [ARCHIVO_EN_LINEA]: 300 * MIB } }));
      assert.equal(r.codigo, 1);
      assert.ok(r.m.mal.some((t) => t.includes(ARCHIVO_EN_LINEA) && t.includes('300,0 MiB')));
      sinCambios(r.salida);
    });

    it('al detalle le falta La Plata (zoom 15 vacío)', async () => {
      const r = await correrConViejos(cliSimulado({ capa: (c) => (c.minzoom === 11 ? { ...c, bbox: [-58.95, -35.05, -58.0, -34.35] } : c) }));
      assert.equal(r.codigo, 1);
      assert.ok(r.m.mal.some((t) => t.includes('La Plata, zoom 15')), r.m.mal.join('\n'));
      sinCambios(r.salida);
    });

    it('el detalle se extiende hasta Mar del Plata (zoom 11 con contenido, y tiene que estar vacío)', async () => {
      const r = await correrConViejos(cliSimulado({ capa: (c) => (c.minzoom === 11 ? { ...c, bbox: [-58.95, -38.5, -57.0, -34.35] } : c) }));
      assert.equal(r.codigo, 1);
      assert.ok(r.m.mal.some((t) => t.includes('Mar del Plata, zoom 11')), r.m.mal.join('\n'));
      sinCambios(r.salida);
    });

    it('la provincia no llega a zoom 15 o no cubre el recuadro', async () => {
      const r1 = await correrConViejos(cliSimulado({ capa: (c) => (c.maxzoom === 15 && c.minzoom === 0 ? { ...c, maxzoom: 14 } : c) }));
      assert.equal(r1.codigo, 1);
      const r2 = await correrConViejos(cliSimulado({ capa: (c) => (c.maxzoom === 15 && c.minzoom === 0 ? { ...c, bbox: [-58.5, -34.7, -58.3, -34.5] } : c) }));
      assert.equal(r2.codigo, 1);
    });
  });
});
