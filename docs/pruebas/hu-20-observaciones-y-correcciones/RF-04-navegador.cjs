// HU-20 / RF-04 — Prueba con Playwright: el menú del Firmante y de la ECA, y el cartel de falla crítica en Secretaría.
//
// No se corre solo: lo llama RF-04-entrega.sh, que crea las cuentas, el edificio y las dos fallas críticas que usa y los borra.
// Variables: WEB_URL (https://localhost:8050), FIRMANTE, ECA, SECRETARIA (usuarios), CLAVE; CAPTURAS=1 rehace las imágenes de la guía;
// REPETICIONES=N repite el recorrido del menú N veces y lo mide; PW_CHANNEL o CHROMIUM_PATH eligen el navegador (Chrome instalado).
const path = require('path');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));

const WEB = process.env.WEB_URL || 'https://localhost:8050';
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = path.join(__dirname, 'imagenes');
const CAPTURAS = process.env.CAPTURAS === '1';
const REPETICIONES = Number(process.env.REPETICIONES || 0);
const { FIRMANTE, ECA, SECRETARIA, CLAVE } = process.env;

const ESPERADO = {
  [FIRMANTE]: { menu: ['tab-firmante', 'tab-chat', 'tab-mapa-sin-conexion'], portales: ['Portal Firmante (RT Legal)', 'Mapa sin conexión'] },
  [ECA]: { menu: ['tab-eca', 'tab-chat', 'tab-mapa-sin-conexion'], portales: ['Portal ECA (Conservadoras)', 'Mapa sin conexión'] },
};
const TODOS_LOS_PORTALES = [
  'Portal Firmante (RT Legal)',
  'Inspección Técnica (Checklist)',
  'Portal ECA (Conservadoras)',
  'Secretaría (Edificios y Máquinas)',
  'Mapa sin conexión',
];
const PANTALLAS = [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 600 },
  { width: 390, height: 844 },
];

let fallas = 0;
const ok = (condicion, mensaje) => {
  console.log(`${condicion ? '   OK   ' : '   FALLA'} ${mensaje}`);
  if (!condicion) fallas += 1;
};

async function foto(pagina, locator, n) {
  if (!CAPTURAS) return;
  await pagina.addStyleTag({ path: CSS });
  // El resaltado pone position: relative y descoloca lo que es flotante: el cartel sigue fijo mientras dura la foto.
  await pagina.addStyleTag({ content: '.falla-toast.scrum-qa-foco { position: fixed !important; }' });
  await locator.evaluate((el) => {
    el.classList.add('scrum-qa-foco');
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  await pagina.waitForTimeout(400);
  await pagina.screenshot({ path: path.join(SALIDA, `RF-04-paso-${n}.png`) });
  await locator.evaluate((el) => el.classList.remove('scrum-qa-foco'));
}

async function ingresar(navegador, usuario, pantalla = PANTALLAS[0]) {
  const contexto = await navegador.newContext({ ignoreHTTPSErrors: true, viewport: pantalla, serviceWorkers: 'block' });
  const pagina = await contexto.newPage();
  const prohibidos = [];
  pagina.on('response', (r) => {
    if (r.status() === 403) prohibidos.push(new URL(r.url()).pathname);
  });
  await pagina.goto(WEB);
  await pagina.getByTestId('login-usuario').fill(usuario);
  await pagina.getByTestId('login-password').fill(CLAVE);
  await pagina.getByTestId('login-ingresar').click();
  await pagina.getByTestId('btn-cerrar-sesion').first().waitFor({ state: 'attached' });
  return { contexto, pagina, prohibidos };
}

const testIds = (locator) => locator.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));

/** Criterio 1: el menú trae sólo lo del rol, ninguna de sus secciones pide algo que dé 403, y el buscador no ofrece otra. */
async function revisarMenu(navegador, usuario, pasoMenu, pasoBuscador) {
  const { menu, portales } = ESPERADO[usuario];
  const { contexto, pagina, prohibidos } = await ingresar(navegador, usuario);

  const visto = await testIds(pagina.locator('.neo-sidebar .tab-btn'));
  ok(JSON.stringify(visto) === JSON.stringify(menu), `menú lateral de ${usuario}: ${visto.join(', ')}`);
  for (const id of visto) {
    await pagina.getByTestId(id).click();
    await pagina.waitForTimeout(1500);
  }
  await pagina.getByTestId(menu[0]).click();
  await pagina.waitForTimeout(1500);
  await foto(pagina, pagina.locator('.neo-sidebar .neo-nav-group'), pasoMenu);

  await pagina.getByTestId('global-search-input').click();
  await pagina.waitForTimeout(1500);
  const opciones = (await pagina.getByTestId('global-search-results').getByRole('option').allInnerTexts()).map((t) => t.split('\n')[0].trim());
  const ofrecidos = opciones.filter((o) => TODOS_LOS_PORTALES.includes(o));
  ok(JSON.stringify(ofrecidos) === JSON.stringify(portales), `portales que ofrece el buscador: ${ofrecidos.join(', ')}`);
  if (pasoBuscador) await foto(pagina, pagina.getByTestId('global-search-results').getByRole('option').first(), pasoBuscador);
  ok(prohibidos.length === 0, `respuestas 403 en todo el recorrido: ${prohibidos.length}${prohibidos.length ? ` (${[...new Set(prohibidos)].join(', ')})` : ''}`);
  await contexto.close();

  const celular = await ingresar(navegador, usuario, PANTALLAS[3]);
  const barra = await testIds(celular.pagina.locator('.neo-mobile-nav .neo-mobile-btn'));
  ok(JSON.stringify(barra) === JSON.stringify(menu.map((id) => `mob-${id}`)), `barra del celular: ${barra.join(', ')}`);
  await celular.contexto.close();
}

/** Qué hay en el centro del elemento y si su rectángulo se cruza con el del cartel. */
const medir = (locator) =>
  locator.evaluate((el) => {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    const c = document.querySelector('.falla-toast').getBoundingClientRect();
    const arriba = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      cruzado: r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top,
      recibeElClick: !!arriba && el.contains(arriba),
    };
  });

/** Criterio 2: con fallas críticas abiertas, el cartel no toca el alta ni las pestañas, en escritorio y en celular. */
async function revisarCartel(navegador) {
  for (const pantalla of PANTALLAS) {
    const { contexto, pagina } = await ingresar(navegador, SECRETARIA, pantalla);
    const celular = pantalla.width <= 840;
    const nombre = `${pantalla.width}x${pantalla.height}`;
    const cartel = pagina.getByTestId('alerta-falla-critica');
    await cartel.waitFor();
    await pagina.waitForTimeout(500);

    const alta = pagina.getByRole('button', { name: '+ Alta de Nuevo Consorcio' });
    await alta.waitFor();
    const objetivos = [alta];
    for (const id of ['edificios', 'roles', 'semaforo', 'avisos', 'monitoreo']) objetivos.push(pagina.getByTestId(`pestana-${id}`));
    const menu = pagina.locator(celular ? '.neo-mobile-nav .neo-mobile-btn' : '.neo-sidebar .tab-btn');
    for (let i = 0; i < (await menu.count()); i += 1) objetivos.push(menu.nth(i));

    const medidas = [];
    for (const objetivo of objetivos) medidas.push(await medir(objetivo));
    const cruzados = medidas.filter((m) => m.cruzado).length;
    const tapados = medidas.filter((m) => !m.recibeElClick).length;
    ok(cruzados === 0 && tapados === 0, `${nombre}: ${objetivos.length} controles medidos, ${cruzados} cruzados con el cartel, ${tapados} sin recibir el click`);

    const caja = await cartel.boundingBox();
    const botones = [await pagina.getByTestId('alerta-falla-ver-informe').boundingBox(), await pagina.getByTestId('alerta-falla-entendido').boundingBox()];
    ok(
      botones.every((b) => b.y >= caja.y && b.y + b.height <= Math.min(caja.y + caja.height, pantalla.height) + 1),
      `${nombre}: «Ver informe técnico» y «Entendido» a la vista (cartel de ${Math.round(caja.width)}x${Math.round(caja.height)} px)`,
    );

    if (pantalla.width === 1440) {
      await foto(pagina, cartel, 4);
      await foto(pagina, alta, 5);
    }
    if (celular) await foto(pagina, cartel, 7);

    await alta.click({ timeout: 3000 });
    const formulario = pagina.getByTestId('formulario-alta-consorcio');
    await formulario.waitFor({ timeout: 5000 });
    ok(true, `${nombre}: el click en «+ Alta de Nuevo Consorcio» abre el alta`);
    if (pantalla.width === 1440) await foto(pagina, formulario.locator('h3').first(), 6);

    // El cartel ahora está abajo: al llegar al final de la página, el «Guardar» de la terna tiene que quedar libre.
    await pagina.getByTestId('pestana-roles').click();
    const guardar = pagina.getByTestId('btn-guardar-roles');
    await guardar.waitFor();
    await pagina.mouse.move(pantalla.width / 2, pantalla.height / 3);
    await pagina.mouse.wheel(0, 30000);
    await pagina.waitForTimeout(800);
    const alFinal = await medir(guardar);
    ok(!alFinal.cruzado && alFinal.recibeElClick, `${nombre}: al final de la página, «Guardar» de la terna queda libre`);
    await contexto.close();
  }
}

async function medirRecorrido(navegador) {
  const tiempos = [];
  const antes = fallas;
  for (let i = 0; i < REPETICIONES; i += 1) {
    const usuario = i % 2 === 0 ? FIRMANTE : ECA;
    const inicio = Date.now();
    const { contexto, pagina, prohibidos } = await ingresar(navegador, usuario);
    const visto = await testIds(pagina.locator('.neo-sidebar .tab-btn'));
    for (const id of visto) await pagina.getByTestId(id).click();
    if (JSON.stringify(visto) !== JSON.stringify(ESPERADO[usuario].menu) || prohibidos.length > 0) fallas += 1;
    tiempos.push(Date.now() - inicio);
    await contexto.close();
  }
  tiempos.sort((a, b) => a - b);
  const promedio = tiempos.reduce((a, b) => a + b, 0) / tiempos.length;
  console.log(
    `   ${REPETICIONES} recorridos, ${fallas - antes} con error, promedio ${Math.round(promedio)} ms, máximo ${tiempos[tiempos.length - 1]} ms`,
  );
}

(async () => {
  const navegador = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: process.env.PW_CHANNEL || 'chrome' },
  );
  try {
    console.log('-- Criterio 1: menú del Firmante');
    await revisarMenu(navegador, FIRMANTE, 1, 2);
    console.log('-- Criterio 1: menú de la ECA');
    await revisarMenu(navegador, ECA, 3);
    console.log('-- Criterio 2: cartel de falla crítica en Secretaría');
    await revisarCartel(navegador);
    if (REPETICIONES > 0) {
      console.log(`-- Carga: ${REPETICIONES} recorridos del menú`);
      await medirRecorrido(navegador);
    }
  } finally {
    await navegador.close();
  }
  console.log(fallas === 0 ? 'Navegador: todas las verificaciones pasaron.' : `Navegador: ${fallas} verificaciones fallaron.`);
  process.exit(fallas === 0 ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
