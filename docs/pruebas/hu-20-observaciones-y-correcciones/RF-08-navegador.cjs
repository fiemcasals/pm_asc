// HU-20 / RF-08 — Prueba con Playwright: los mapas cubren toda la provincia de Buenos Aires, en línea y sin señal.
//
//   node docs/pruebas/hu-20-observaciones-y-correcciones/RF-08-navegador.cjs [carpeta-de-capturas]
//   CARGA=5 node docs/pruebas/hu-20-observaciones-y-correcciones/RF-08-navegador.cjs   # además abre N veces el mapa lejos de la Capital y mide
//   SOLO=5,6 node …                                                                   # corre solo esos pasos
//
// Necesita la API con los datos de demo de HU-04 RF-02 y la web compilada y servida (WEB_URL, por defecto https://localhost:4173) con los
// archivos de la provincia en apps/web/public/mapa/archivos/ (npm run mapa:provincia) ANTES de compilar. Cada paso lleva el número del
// criterio. Crea un edificio «DEMO RF08 Mar del Plata» (lo borra la limpieza de los datos de demo); lo demás no cambia datos.
// El criterio 7 (cuadros por segundo en un Android de gama baja) NO se mide acá: hace falta el celular.
const path = require('path');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));
const WEB = process.env.WEB_URL || 'https://localhost:4173';
const SALIDA = process.argv[2] || path.join(__dirname, 'imagenes');
const CARGA = Number(process.env.CARGA || 0);
const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);
const CLAVE = 'Demo-Clave-2026';
const EDIFICIO = `DEMO RF08 Mar del Plata ${Date.now() % 100000}`;
const CABILDO = { latitude: -34.56, longitude: -58.45, accuracy: 8 };
const PROVINCIA = { oeste: -63.4, sur: -41.1, este: -56.6, norte: -33.2 };
const CABA = { oeste: -58.535, sur: -34.705, este: -58.335, norte: -34.525 };
const LUGARES = {
  laPlata: [-57.9545, -34.9215],
  marDelPlata: [-57.5575, -38.0055],
  bahiaBlanca: [-62.2663, -38.7183],
  sanJusto: [-58.5617, -34.6766],
};
const T = (id) => `[data-testid="${id}"]`;
const ok = (c, m) => { console.log(`${c ? 'OK  ' : 'FALLA'} ${m}`); if (!c) process.exitCode = 1; };
const nota = (m) => console.log(`     ${m}`);
const pct = (f) => `${(f * 100).toFixed(2)} %`;
/** Fracción de gris a partir de la cual se considera que hay una franja o una zona en blanco. */
const TOPE_GRIS = 0.01;

// ---------------------------------------------------------------- navegación

async function entrar(b, usuario, extra = {}) {
  const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 800 }, ...extra });
  const p = await ctx.newPage();
  const pedidos = { provincia: 0, errores: [] };
  p.on('request', (r) => { if (r.url().endsWith('/mapa/archivos/provincia-ba.pmtiles')) pedidos.provincia++; });
  p.on('pageerror', (e) => pedidos.errores.push(e.message));
  p.on('crash', () => { pedidos.errores.push('la página se cayó'); console.log('FALLA la página se cayó'); });
  await p.goto(WEB, { waitUntil: 'load' });
  await p.fill(T('login-usuario'), usuario);
  await p.fill(T('login-password'), CLAVE);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(2500);
  if (await p.locator(T('consentimiento-aceptar')).count()) { await p.click(T('consentimiento-aceptar')); await p.waitForTimeout(1200); }
  return { ctx, p, pedidos };
}
const celular = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, geolocation: CABILDO, permissions: ['geolocation'] };
const tab = (p, id) => p.locator(`[data-testid="tab-${id}"]:visible, [data-testid="mob-tab-${id}"]:visible`).first();

/** Espera a que el mapa base `id` esté dibujado. */
async function listo(p, id) {
  await p.locator(T(id)).first().waitFor({ timeout: 40000 });
  await p.waitForFunction((t) => document.querySelector(`[data-testid="${t}"]`)?.getAttribute('data-estado') === 'listo', id, { timeout: 40000 });
  await p.locator(T(id)).first().scrollIntoViewIfNeeded();
  await p.waitForTimeout(800);
}

async function vista(p, id) {
  const [centro, zoom] = await p.locator(T(id)).first().evaluate((e) => [e.dataset.centro, e.dataset.zoom]);
  const [lon, lat] = String(centro).split(',').map(Number);
  return { lon, lat, zoom: Number(zoom) };
}

const mundoX = (lon, z) => ((lon + 180) / 360) * 512 * 2 ** z;
const mundoY = (lat, z) => (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * 512 * 2 ** z;

const firma = (v) => `${v.lon},${v.lat},${v.zoom}`;

/** Espera a que el mapa termine de moverse (publica su vista al terminar). Devuelve false si no se movió. */
async function seMovio(p, id, antes, tope) {
  const fin = Date.now() + tope;
  while (Date.now() < fin) {
    await p.waitForTimeout(100);
    if (firma(await vista(p, id)) !== firma(antes)) return true;
  }
  return false;
}

/** Acerca o aleja con los botones del mapa hasta el zoom pedido, o hasta donde lo deje el límite. */
async function zoomA(p, id, objetivo) {
  for (let i = 0; i < 16; i++) {
    const antes = await vista(p, id);
    if (Math.abs(antes.zoom - objetivo) < 0.51) return;
    const boton = p.locator(`${T(id)} button[aria-label="${antes.zoom < objetivo ? 'Acercar' : 'Alejar'}"]`).first();
    if (await boton.isDisabled()) return; // ya está en el límite
    await boton.click();
    if (!(await seMovio(p, id, antes, 4000))) return; // el límite no deja seguir
    await p.waitForTimeout(150);
  }
}

/** Arrastra el mapa con el mouse hasta que el centro sea el pedido, o hasta que el borde lo frene. */
async function mover(p, id, [lon, lat]) {
  for (let i = 0; i < 45; i++) {
    const v = await vista(p, id);
    const dx = mundoX(lon, v.zoom) - mundoX(v.lon, v.zoom);
    const dy = mundoY(lat, v.zoom) - mundoY(v.lat, v.zoom);
    if (Math.hypot(dx, dy) < 3) return;
    const caja = await p.locator(`${T(id)} canvas`).first().boundingBox();
    const mx = Math.max(-caja.width * 0.6, Math.min(caja.width * 0.6, dx));
    const my = Math.max(-caja.height * 0.6, Math.min(caja.height * 0.6, dy));
    const cx = caja.x + caja.width / 2;
    const cy = caja.y + caja.height / 2;
    await p.mouse.move(cx + mx / 2, cy + my / 2);
    await p.mouse.down();
    await p.mouse.move(cx - mx / 2, cy - my / 2, { steps: 8 });
    await p.waitForTimeout(220); // quieto antes de soltar: sin esto el mapa sigue de largo por inercia
    await p.mouse.up();
    if (!(await seMovio(p, id, v, 2500))) return; // el borde lo frenó
  }
}

async function irA(p, id, punto, zoom) {
  for (const z of [7, 10, zoom]) {
    await zoomA(p, id, Math.min(z, zoom));
    await mover(p, id, punto);
  }
  await p.waitForTimeout(1800);
}

/** Qué fracción del mapa se ve con el gris del fondo (#cccccc en tema claro, #34373d en oscuro): es lo que queda donde no hay datos. */
async function gris(p, id) {
  const png = await p.locator(`${T(id)} canvas`).first().screenshot();
  return p.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const fondo = document.documentElement.dataset.theme === 'dark' ? [52, 55, 61] : [204, 204, 204];
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - fondo[0]) < 2 && Math.abs(d[i + 1] - fondo[1]) < 2 && Math.abs(d[i + 2] - fondo[2]) < 2) n++;
    return n / (d.length / 4);
  }, png.toString('base64'));
}

const cerca = (v, [lon, lat], margen = 0.02) => Math.abs(v.lon - lon) < margen && Math.abs(v.lat - lat) < margen;
const dentro = (v, r) => v.lon >= r.oeste && v.lon <= r.este && v.lat >= r.sur && v.lat <= r.norte;
const foto = async (p, id, nombre) => p.locator(T(id)).first().screenshot({ path: path.join(SALIDA, `RF-08-${nombre}.png`) });

/** Criterio 1: alejar del todo y arrastrar más allá de cada borde; el mapa frena y no aparece gris. */
async function bordes(p, id, pantalla) {
  await zoomA(p, id, 4);
  await p.waitForTimeout(1500);
  const lejos = await vista(p, id);
  const peor = [await gris(p, id)];
  const frenados = [];
  for (const [lado, punto] of [['oeste', [-70, -37]], ['este', [-50, -37]], ['sur', [-60, -46]], ['norte', [-60, -28]]]) {
    await irA(p, id, punto, 9);
    const v = await vista(p, id);
    peor.push(await gris(p, id));
    const borde = lado === 'oeste' ? v.lon - PROVINCIA.oeste : lado === 'este' ? PROVINCIA.este - v.lon : lado === 'sur' ? v.lat - PROVINCIA.sur : PROVINCIA.norte - v.lat;
    if (dentro(v, PROVINCIA) && borde < 2) frenados.push(lado);
  }
  ok(frenados.length === 4 && Math.max(...peor) < TOPE_GRIS,
    `1. ${pantalla}: se aleja hasta zoom ${lejos.zoom.toFixed(1)}, llega a los bordes ${frenados.join(', ') || '(ninguno)'} y se frena; gris máximo ${pct(Math.max(...peor))}`);
}

/** Criterio 8: ninguna pantalla de mapa dice «Mapa de CABA» ni «Mapa base de CABA», ni a la vista ni para el lector de pantalla. */
async function sinCaba(p, pantalla) {
  const texto = await p.evaluate(() => `${document.body.innerText} ${[...document.querySelectorAll('[aria-label], [title]')].map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('title')}`).join(' ')}`);
  const hallado = texto.match(/mapa( base)? de CABA|mapa de edificios en CABA/i);
  ok(!hallado, `8. ${pantalla}: no dice «Mapa de CABA»${hallado ? ` (dice «${hallado[0]}»)` : ''}`);
}

const paso = (n) => SOLO.length === 0 || SOLO.includes(String(n));

(async () => {
  const b = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || 'chrome' });
  const errores = [];
  try {
    // Paso 1 — control del detector: con los mosaicos cortados el gris SÍ aparece, y el detector lo ve.
    if (paso(1)) {
      const { ctx, p } = await entrar(b, 'demo.admin', { serviceWorkers: 'block' });
      await tab(p, 'mapa-sin-conexion').click();
      await listo(p, 'mapa-sistema');
      await ctx.route('**/mapa/archivos/provincia-ba.pmtiles', (r) => r.abort());
      await irA(p, 'mapa-sistema', LUGARES.marDelPlata, 12);
      const f = await gris(p, 'mapa-sistema');
      ok(f > 0.5, `0. Control: con los mosaicos cortados el detector ve gris (${pct(f)})`);
      await ctx.close();
    }

    // Paso 2 — Secretaría: alta, ficha, semáforo y vista de mapa. Criterios 1, 2, 3, 4 y 8.
    if (paso(2)) {
      const { ctx, p, pedidos } = await entrar(b, 'demo.secretaria');
      await tab(p, 'secretaria').click();
      await p.waitForSelector(T('pestana-edificios'), { timeout: 20000 });

      await p.locator('button:has-text("Alta de Nuevo Consorcio")').first().click();
      const alta = 'mapa-alta-consorcio-base';
      await listo(p, alta);
      let v = await vista(p, alta);
      ok(cerca(v, [-58.435, -34.615]) && Math.abs(v.zoom - 11) < 0.05, `3. Alta: abre en la Capital como antes (${v.lat}, ${v.lon}, zoom ${v.zoom})`);
      await sinCaba(p, 'Alta');
      await bordes(p, alta, 'Alta');
      await zoomA(p, alta, 4);
      await foto(p, alta, 'provincia-entera');

      for (const [nombre, punto] of [['La Plata', LUGARES.laPlata], ['Mar del Plata', LUGARES.marDelPlata], ['Bahía Blanca', LUGARES.bahiaBlanca]]) {
        const antes = pedidos.provincia;
        await irA(p, alta, punto, 15);
        await p.waitForTimeout(1500);
        v = await vista(p, alta);
        const f = await gris(p, alta);
        ok(cerca(v, punto) && f < TOPE_GRIS && pedidos.provincia > antes, `2. Con conexión, ${nombre} a zoom ${v.zoom.toFixed(0)}: ${pedidos.provincia - antes} pedidos al servidor, gris ${pct(f)}`);
        await foto(p, alta, `en-linea-${nombre.toLowerCase().replaceAll(' ', '-').replace('í', 'i')}`);
      }

      // Criterio 4: el pin a mano, fuera de la Capital. La dirección se escribe primero: al escribirla se vuelve a buscar sola.
      await p.fill(T('input-nombre'), EDIFICIO);
      await p.fill(T('input-direccion'), 'Calle RF08 1234, Mar del Plata');
      await p.waitForTimeout(3500);
      await irA(p, alta, LUGARES.marDelPlata, 15);
      const caja = await p.locator(`${T(alta)} canvas`).first().boundingBox();
      await p.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2);
      await p.waitForSelector(T('pin-ubicacion-edificio'), { timeout: 10000 });
      const punto = (await p.locator('text=/Punto PostGIS:/').first().textContent()) || '';
      ok(/-38\.00\d*, -57\.55\d*/.test(punto), `4. Pin fijado a mano en Mar del Plata: ${punto.replace(/\s*\(.*$/, '')}`);
      await p.click(T('btn-submit-consorcio'));
      await p.waitForTimeout(3500);

      await p.locator(`text=${EDIFICIO}`).first().click();
      const ficha = 'mapa-lectura-ficha-base';
      await listo(p, ficha);
      v = await vista(p, ficha);
      ok(cerca(v, LUGARES.marDelPlata, 0.005) && (await gris(p, ficha)) < TOPE_GRIS, `4. La ficha abre en el edificio de Mar del Plata (${v.lat}, ${v.lon}, zoom ${v.zoom})`);
      await foto(p, ficha, 'ficha-mar-del-plata');
      await sinCaba(p, 'Ficha');
      await bordes(p, ficha, 'Ficha del edificio');

      await p.locator('button:has-text("Vista Mapa")').first().click();
      await listo(p, 'mapa-global-consorcios-base');
      const enVista = await p.locator(`${T('mapa-global-consorcios')} .mapa-pin[aria-label*="${EDIFICIO}"]`).count();
      ok(enVista === 1, `4. El edificio aparece en la Vista Mapa (${enVista} pin)`);
      await foto(p, 'mapa-global-consorcios-base', 'vista-mapa');

      await p.click(T('pestana-semaforo'));
      await p.fill(T('input-fecha-semaforo'), '2026-11-25');
      const semaforo = 'mapa-semaforo-base';
      await listo(p, semaforo);
      const enSemaforo = await p.locator(`${T('mapa-semaforo')} .mapa-pin[aria-label*="${EDIFICIO}"]`).count();
      ok(enSemaforo === 1, `4. El edificio aparece en el Semáforo (${enSemaforo} pin)`);
      await sinCaba(p, 'Semáforo');
      await bordes(p, semaforo, 'Semáforo');
      errores.push(...pedidos.errores);
      await ctx.close();
    }

    // Paso 3 — el Mapa del RT, en un celular. Criterios 1, 3 y 8.
    if (paso(3)) {
      const { ctx, p, pedidos } = await entrar(b, 'rt.beto', celular);
      const rt = 'mapa-rt-pines-base';
      await listo(p, rt);
      const v = await vista(p, rt);
      ok(dentro(v, CABA) && v.zoom > 10, `3. Mapa del RT: abre en sus edificios de la Capital (${v.lat}, ${v.lon}, zoom ${v.zoom})`);
      await sinCaba(p, 'Mapa del RT');
      await bordes(p, rt, 'Mapa del RT');
      errores.push(...pedidos.errores);
      await ctx.close();
    }

    // Paso 4 — «Mapa sin conexión»: descarga, modo avión y vuelta de la señal. Criterios 1, 2, 3, 5 y 8.
    if (paso(4)) {
      const { ctx, p, pedidos } = await entrar(b, 'demo.admin');
      await tab(p, 'mapa-sin-conexion').click();
      const sis = 'mapa-sistema';
      await listo(p, sis);
      let v = await vista(p, sis);
      ok(cerca(v, [-58.435, -34.615]) && Math.abs(v.zoom - 11) < 0.05, `3. Mapa sin conexión: abre en la Capital como antes (zoom ${v.zoom})`);
      await sinCaba(p, 'Mapa sin conexión');
      await bordes(p, sis, 'Mapa sin conexión');

      const antesDe = (await p.locator(T('mapa-descarga')).first().textContent()) || '';
      const tamano = Number((antesDe.match(/\(([\d.,]+) MB\)/) || [])[1]?.replace(',', '.'));
      ok(tamano > 0 && tamano <= 60, `5. La descarga se anuncia con ${tamano} MB (tope 60)`);
      await p.locator(T('mapa-descargar')).first().click();
      await p.waitForSelector(T('mapa-guardado'), { timeout: 180000 });
      nota((await p.locator(T('mapa-guardado')).first().textContent()) || '');
      await listo(p, sis);
      ok((await p.locator(T(sis)).getAttribute('data-origen')) === 'guardado', '5. Después de bajarlo, el mapa se lee del celular');

      // Con conexión y el paquete bajado: en la Capital no se pide nada; lejos, solo lo que falta.
      let antes = pedidos.provincia;
      await irA(p, sis, [-58.435, -34.615], 14);
      ok(pedidos.provincia === antes, `2. Con el paquete bajado y conexión, la Capital sale del celular: ${pedidos.provincia - antes} pedidos al servidor`);
      antes = pedidos.provincia;
      await irA(p, sis, LUGARES.marDelPlata, 15);
      let f = await gris(p, sis);
      ok(pedidos.provincia > antes && f < TOPE_GRIS, `2. Con el paquete bajado y conexión, Mar del Plata se completa desde el servidor: ${pedidos.provincia - antes} pedidos, gris ${pct(f)}`);
      await irA(p, sis, [-58.435, -34.615], 11);

      // Modo avión. No se recarga: el mapa sabe que no hay red y no intenta salir.
      await ctx.setOffline(true);
      antes = pedidos.provincia;
      for (const [nombre, archivo, punto, zoom] of [
        ['la Capital', 'sin-senal-capital', [-58.3816, -34.6037], 15],
        ['el conurbano (San Justo)', 'sin-senal-conurbano', LUGARES.sanJusto, 15],
        ['La Plata', 'sin-senal-la-plata', LUGARES.laPlata, 15],
        ['Mar del Plata', 'sin-senal-mar-del-plata', LUGARES.marDelPlata, 13],
        ['Bahía Blanca', 'sin-senal-bahia-blanca', LUGARES.bahiaBlanca, 14],
      ]) {
        await irA(p, sis, punto, zoom);
        v = await vista(p, sis);
        f = await gris(p, sis);
        ok(cerca(v, punto) && f < TOPE_GRIS, `5. Sin señal, ${nombre} a zoom ${v.zoom.toFixed(0)}: gris ${pct(f)}`);
        await foto(p, sis, archivo);
      }
      await bordes(p, sis, 'Mapa sin conexión, sin señal');
      ok(pedidos.provincia === antes, `5. Sin señal no se intentó pedir nada al servidor (${pedidos.provincia - antes} pedidos)`);
      // El otro tema (claro u oscuro) usa la misma doble capa: se cambia y se vuelve a mirar.
      const tema = await p.evaluate(() => document.documentElement.dataset.theme);
      const otro = tema === 'dark' ? 'light' : 'dark';
      await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, otro);
      await p.waitForTimeout(3000);
      await irA(p, sis, LUGARES.laPlata, 14);
      f = await gris(p, sis);
      ok(f < TOPE_GRIS, `5. Sin señal, al cambiar al tema ${otro === 'light' ? 'claro' : 'oscuro'}: La Plata sin zonas en blanco (gris ${pct(f)})`);
      await foto(p, sis, 'sin-senal-otro-tema');
      await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, tema);
      await p.waitForTimeout(3000);
      await irA(p, sis, LUGARES.marDelPlata, 13);

      // Vuelve la señal: lo que se había visto en blanco de calles se completa sin tocar nada.
      antes = pedidos.provincia;
      await ctx.setOffline(false);
      await p.waitForTimeout(4000);
      ok(pedidos.provincia > antes, `2. Al volver la señal se completan las calles que no estaban guardadas (${pedidos.provincia - antes} pedidos)`);
      errores.push(...pedidos.errores);
      await ctx.close();
    }

    // Paso 5 — quien ya había bajado el mapa de CABA. Criterio 6.
    if (paso(5)) {
      const { ctx, p, pedidos } = await entrar(b, 'rt.beto', celular);
      const rt = 'mapa-rt-pines-base';
      await listo(p, rt);
      // Lo mismo que dejaba guardado la versión anterior: el archivo de CABA en la caché y su nota.
      await p.evaluate(async () => {
        const r = await fetch('/mapa/caba.pmtiles');
        const cache = await caches.open('mant-asc-mapa-v1');
        await cache.put('/mapa/caba.pmtiles', new Response(await r.blob()));
        localStorage.setItem('mant_asc_mapa', JSON.stringify({ version: '"mapa-de-caba"', bytes: 11190165, fecha: '2026-11-19T12:00:00.000Z' }));
        await navigator.serviceWorker.ready;
      });
      pedidos.provincia = 0;
      await p.reload({ waitUntil: 'load' });
      await listo(p, rt);
      await p.waitForSelector(T('mapa-actualizar'), { timeout: 20000 });
      const guardado = (await p.locator(T('mapa-guardado')).textContent()) || '';
      ok(/10,7 MB/.test(guardado) && (await p.locator(T(rt)).getAttribute('data-origen')) === 'guardado', `6. Con el mapa de CABA bajado: sigue usándolo y avisa que hay una versión nueva («${guardado.slice(0, 55)}…»)`);
      await p.locator(T('mapa-descarga')).screenshot({ path: path.join(SALIDA, 'RF-08-aviso-version-nueva.png') });
      ok(pedidos.provincia <= 1, `6. En la Capital no gasta datos: ${pedidos.provincia} pedido al servidor (la comprobación de que está el archivo)`);

      // Sin bajar el nuevo y sin señal: sigue funcionando en CABA y no deja salir a una zona que no tiene, por ningún lado.
      await ctx.setOffline(true);
      await p.reload({ waitUntil: 'load' }).catch(() => {});
      await listo(p, rt);
      const peor = [];
      let afuera = 0;
      for (const punto of [[-58.9, -34.615], [-57.9, -34.615], [-58.435, -35.1], [-58.435, -34.1]]) {
        await irA(p, rt, punto, 13);
        const v = await vista(p, rt);
        if (!dentro(v, CABA)) afuera++;
        peor.push(await gris(p, rt));
      }
      ok(afuera === 0 && Math.max(...peor) < TOPE_GRIS, `6. Sin bajar el nuevo y sin señal: funciona en CABA, frena en los 4 bordes y no hay franja gris (máximo ${pct(Math.max(...peor))})`);
      await irA(p, rt, [-58.435, -34.615], 15);
      await foto(p, rt, 'mapa-viejo-sin-senal');

      // Lo baja: sin señal ve la provincia.
      await ctx.setOffline(false);
      await p.reload({ waitUntil: 'load' });
      await listo(p, rt);
      await p.locator(T('mapa-actualizar')).click();
      await p.waitForFunction(() => /49,7 MB/.test(document.querySelector('[data-testid="mapa-guardado"]')?.textContent || ''), null, { timeout: 180000 });
      await p.waitForTimeout(1500);
      await ctx.setOffline(true);
      await p.reload({ waitUntil: 'load' }).catch(() => {});
      await listo(p, rt);
      await irA(p, rt, LUGARES.marDelPlata, 13);
      const v = await vista(p, rt);
      const f = await gris(p, rt);
      ok(cerca(v, LUGARES.marDelPlata) && f < TOPE_GRIS, `6. Con el nuevo bajado y sin señal: ve la provincia (Mar del Plata, zoom ${v.zoom.toFixed(0)}, gris ${pct(f)})`);
      errores.push(...pedidos.errores);
      await ctx.close();
    }

    ok(errores.length === 0, `Sin errores de la página durante el recorrido${errores.length ? `: ${[...new Set(errores)].slice(0, 3).join(' | ')}` : ''}`);

    if (CARGA > 0) {
      const tiempos = [];
      for (let i = 0; i < CARGA; i++) {
        const { ctx, p } = await entrar(b, 'demo.admin', { serviceWorkers: 'block' });
        const t0 = Date.now();
        await tab(p, 'mapa-sin-conexion').click();
        await listo(p, 'mapa-sistema');
        tiempos.push(Date.now() - t0 - 800);
        await ctx.close();
      }
      tiempos.sort((a, c) => a - c);
      console.log(`CARGA ${CARGA}: «Mapa sin conexión» hasta el mapa dibujado → promedio ${Math.round(tiempos.reduce((s, v) => s + v, 0) / tiempos.length)} ms · p95 ${tiempos[Math.ceil(tiempos.length * 0.95) - 1]} ms · máx ${tiempos[tiempos.length - 1]} ms`);
    }
  } finally {
    await b.close();
  }
})().catch((e) => { console.error('ERROR', e.message); process.exitCode = 1; });
