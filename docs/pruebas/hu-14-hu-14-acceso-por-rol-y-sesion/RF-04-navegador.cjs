// HU-14 / RF-04 — Prueba con Playwright (Chrome): cuando la sesión vence con la app abierta, se cierra y se vuelve al ingreso.
//
//   RF04_SECRETARIA=<usuario> RF04_ADMIN=<usuario> RF04_DB=<contenedor> node docs/pruebas/hu-14-hu-14-acceso-por-rol-y-sesion/RF-04-navegador.cjs
//
// Lo corre RF-04-entrega.sh con usuarios temporales (clave Demo-Clave-2026). Necesita la API, la base (docker) y la web compilada en WEB_URL
// (por defecto https://localhost:4173). Lo único que simula es que el token de acceso (dura 15 minutos) ya caducó: hace que UN pedido del chat
// responda 401, que es lo que pasaría a los 15 minutos. Todo lo demás es real: la sesión se vence en la base, el refresco lo contesta el servidor,
// y la revocación la hace un Administrador por la API. Deja RF-04-paso-1.png a RF-04-paso-4.png en imagenes/.
const path = require('path');
const { execFileSync } = require('child_process');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));
const WEB = process.env.WEB_URL || 'https://localhost:4173';
const SEC = process.env.RF04_SECRETARIA || 'rf04.secretaria';
const ADMIN = process.env.RF04_ADMIN || 'rf04.admin';
const DB = process.env.RF04_DB || 'mant-asc-db';
const API = process.env.BASE_URL || 'http://127.0.0.1:3050';
const CLAVE = 'Demo-Clave-2026';
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = process.argv[2] || path.join(__dirname, 'imagenes');
const ok = (c, m) => { console.log(`${c ? 'OK  ' : 'FALLA'} ${m}`); if (!c) process.exitCode = 1; };
const sql = (q) => execFileSync('docker', ['exec', DB, 'psql', '-U', 'ascensores', '-d', 'ascensores', '-tAc', q], { encoding: 'utf8' }).trim();
const AUTOMATICOS = /\/api\/(chat|fallas-criticas)\//;

async function captura(p, sel, archivo) {
  await p.addStyleTag({ path: CSS });
  const el = p.locator(sel).first();
  await el.evaluate((e) => { e.classList.add('scrum-qa-foco'); e.scrollIntoView({ block: 'center' }); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(SALIDA, archivo) });
  await el.evaluate((e) => e.classList.remove('scrum-qa-foco'));
}

async function entrar(p) {
  await p.goto(WEB, { waitUntil: 'load' });
  await p.fill('[data-testid="login-usuario"]', SEC);
  await p.fill('[data-testid="login-password"]', CLAVE);
  await p.click('[data-testid="login-ingresar"]');
  await p.locator('[data-testid="tab-chat"]:visible').first().click({ timeout: 20000 });
  await p.waitForSelector('[data-testid="chat-hilo-mensajes"]', { timeout: 15000 });
}

/** El próximo pedido del chat responde 401, como cuando caduca el token de acceso (15 minutos). Solo ese: lo demás va al servidor. */
async function caducarTokenDeAcceso(p) {
  let usado = false;
  const ruta = '**/api/chat/mensajes?*';
  await p.route(ruta, (r) => {
    if (usado) return r.continue();
    usado = true;
    return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ statusCode: 401, message: 'Token de acceso vencido.' }) });
  });
  return () => p.unroute(ruta);
}

const avisoDeIngreso = async (p) => {
  await p.waitForSelector('[data-testid="login-aviso"]', { timeout: 15000 });
  return (await p.textContent('[data-testid="login-aviso"]')).trim();
};

(async () => {
  const b = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || 'chrome' });
  const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const automaticos = [];
  p.on('request', (r) => { if (AUTOMATICOS.test(r.url())) automaticos.push(Date.now()); });
  try {
    const idSec = sql(`select id from usuarios where usuario='${SEC}'`);

    // Criterio 1: la sesión vence de verdad en la base; el servidor rechaza el refresco y la app vuelve al ingreso con su motivo
    await entrar(p);
    sql(`update sesiones set expira_en = now() - interval '1 minute' where usuario_id = '${idSec}'`);
    let soltar = await caducarTokenDeAcceso(p);
    const aviso1 = await avisoDeIngreso(p);
    await soltar();
    ok(aviso1 === 'La sesión venció. Volvé a ingresar.', `criterio 1: con la sesión vencida la app volvió al ingreso diciendo «${aviso1}» (el motivo que manda el servidor)`);
    await captura(p, '[data-testid="login-aviso"]', 'RF-04-paso-1.png');

    // Criterio 5: después de cerrarse, los pedidos automáticos (chat, fallas críticas) no se repiten
    const desde = automaticos.length;
    await p.waitForTimeout(12000);
    ok(automaticos.length - desde === 0, `criterio 5: en los 12 s siguientes hubo ${automaticos.length - desde} pedidos automáticos (antes del arreglo seguían repitiéndose contra el 401, según el PR #157)`);

    // Criterio 2: el servidor rechaza el refresco sin decir por qué
    await entrar(p);
    await p.route('**/api/auth/refresh', (r) => r.fulfill({ status: 401, body: '' }));
    soltar = await caducarTokenDeAcceso(p);
    const aviso2 = await avisoDeIngreso(p);
    await soltar(); await p.unroute('**/api/auth/refresh');
    ok(aviso2 === 'Tu sesión terminó. Volvé a ingresar.', `criterio 2: sin motivo del servidor, el ingreso dice «${aviso2}»`);
    await captura(p, '[data-testid="login-aviso"]', 'RF-04-paso-2.png');

    // Criterio 3: un Administrador revoca las sesiones (por la API, como en «Usuarios Activos»)
    await entrar(p);
    // El Administrador entra desde su propia compu (fuera de este navegador, para no pisarle la sesión a la Secretaría)
    const tokenAdmin = (await (await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: ADMIN, password: CLAVE }) })).json()).accessToken;
    const revocar = (await fetch(`${API}/api/usuarios/${idSec}/revocar-sesiones`, { method: 'POST', headers: { Authorization: `Bearer ${tokenAdmin}` } })).status;
    soltar = await caducarTokenDeAcceso(p);
    const aviso3 = await avisoDeIngreso(p);
    await soltar();
    ok(revocar < 300 && aviso3 === 'Tu sesión fue cerrada por un Administrador. Volvé a ingresar.', `criterio 3: el Administrador revocó la sesión (${revocar}) y el ingreso dice «${aviso3}»`);
    await captura(p, '[data-testid="login-aviso"]', 'RF-04-paso-3.png');

    // Criterio 4: sin señal o con un 5xx en el refresco, la sesión NO se cierra
    await entrar(p);
    await ctx.setOffline(true);
    await p.waitForTimeout(9000);
    const sigueSinSenal = (await p.locator('[data-testid="login-usuario"]').count()) === 0 && (await p.locator('[data-testid="chat-hilo-mensajes"]').count()) === 1;
    await ctx.setOffline(false);
    await p.route('**/api/auth/refresh', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"statusCode":503,"message":"Servicio no disponible"}' }));
    soltar = await caducarTokenDeAcceso(p);
    await p.waitForTimeout(9000);
    const sigueCon503 = (await p.locator('[data-testid="login-usuario"]').count()) === 0;
    const perfil = await p.evaluate(() => localStorage.getItem('mant_asc_sesion') !== null);
    await soltar(); await p.unroute('**/api/auth/refresh');
    ok(sigueSinSenal && sigueCon503 && perfil, `criterio 4: sin señal la app siguió abierta (${sigueSinSenal}); con un 503 en el refresco también (${sigueCon503}); el perfil del dispositivo sigue guardado (${perfil})`);
    await captura(p, '[data-testid="chat-hilo-mensajes"]', 'RF-04-paso-4.png');
  } catch (e) {
    ok(false, `error inesperado: ${e.message}`);
  } finally {
    await b.close();
  }
})();
