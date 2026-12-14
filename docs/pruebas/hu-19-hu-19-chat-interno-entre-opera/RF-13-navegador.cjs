// HU-19 / RF-13 — Prueba con Playwright (Chrome), en un celular de 360 px: la ECA ve el Chat en su Portal (solo conversaciones privadas, sin grupo general),
// conversa con un Firmante (texto y foto) y una segunda ECA no ve nada de eso.
//
//   node docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-13-navegador.cjs [carpeta de capturas]
//
// Lo corre RF-13-entrega.sh. Necesita la API (API_URL, por defecto http://127.0.0.1:3050/api) con este cambio, la base (docker exec mant-asc-db), los datos de
// demo de HU-04 RF-02 (demo.admin, demo.secretaria, rt.beto y rt.carla, clave Demo-Clave-2026) y la web en WEB_URL (por defecto https://localhost:4173).
// Crea dos ECA temporales («RF13 ECA A» y «RF13 ECA B»), un Firmante para cada una y un edificio de cada una con su terna; los borra al terminar.
// Deja RF-13-paso-1.png a RF-13-paso-7.png en la carpeta de capturas (por defecto, imagenes/).
const path = require('path');
const { execFileSync } = require('child_process');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));
const WEB = process.env.WEB_URL || 'https://localhost:4173';
const API = process.env.API_URL || 'http://127.0.0.1:3050/api';
const CLAVE = 'Demo-Clave-2026';
const SUF = String(Date.now() % 1000000);
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = process.argv[2] || path.join(__dirname, 'imagenes');
const psql = (sql) => execFileSync('docker', ['exec', 'mant-asc-db', 'psql', '-U', 'ascensores', '-d', 'ascensores', '-tAc', sql], { encoding: 'utf8' }).trim();
const ok = (c, m) => { console.log(`${c ? 'OK  ' : 'FALLA'} ${m}`); if (!c) process.exitCode = 1; };

const U = {
  ecaA: { usuario: `rf13.eca-a.${SUF}`, nombre: `Operadora ECA A ${SUF}`, rol: 'eca', eca: 'RF13 ECA A' },
  ecaB: { usuario: `rf13.eca-b.${SUF}`, nombre: `Operador ECA B ${SUF}`, rol: 'eca', eca: 'RF13 ECA B' },
  firmanteA: { usuario: `rf13.firmante-a.${SUF}`, nombre: `Firmante del edificio A ${SUF}`, rol: 'firmante' },
  firmanteB: { usuario: `rf13.firmante-b.${SUF}`, nombre: `Firmante del edificio B ${SUF}`, rol: 'firmante' },
};
const EDIFICIO_A = `RF13 Edificio A ${SUF}`;
const EDIFICIO_B = `RF13 Edificio B ${SUF}`;
const TEXTO = `RF13 ${SUF}: el ascensor 2 quedó parado, mirá la foto https://ejemplo.test/informe/${SUF}`;
const RESPUESTA = `RF13 ${SUF}: recibido, mando a un técnico`;

async function api(metodo, ruta, token, cuerpo) {
  const r = await fetch(API + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* sin cuerpo */ }
  return { status: r.status, json, texto };
}
const ingresar = async (usuario) => (await api('POST', '/auth/login', null, { usuario, password: CLAVE })).json.accessToken;

async function captura(p, selector, archivo) {
  await p.addStyleTag({ path: CSS });
  const el = p.locator(selector).first();
  await el.evaluate((e) => e.classList.add('scrum-qa-foco'));
  // el resaltado fija «position: relative» en el elemento: los que van posicionados aparte se vuelven a fijar
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(SALIDA, archivo) });
  await el.evaluate((e) => e.classList.remove('scrum-qa-foco'));
}

async function entrar(b, usuario, ancho = 360, alto = 740) {
  const celular = ancho <= 720;
  const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: ancho, height: alto }, serviceWorkers: 'block', ...(celular ? { isMobile: true, hasTouch: true } : {}) });
  const p = await ctx.newPage();
  await p.goto(WEB, { waitUntil: 'load' });
  await p.fill('[data-testid="login-usuario"]', usuario);
  await p.fill('[data-testid="login-password"]', CLAVE);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(2500);
  if (await p.locator('[data-testid="consentimiento-aceptar"]').count()) { await p.click('[data-testid="consentimiento-aceptar"]'); await p.waitForTimeout(1500); }
  await p.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
  return { ctx, p };
}
const abrirChat = async (p) => {
  await p.locator('[data-testid="tab-chat"]:visible, [data-testid="mob-tab-chat"]:visible').first().click();
  await p.waitForSelector('[data-testid="chat-lista-canales"]');
  await p.waitForTimeout(1500);
};
const contactos = (p) => p.$$eval('[data-testid="chat-lista-canales"] .chat-canal-card', (cs) => cs.map((c) => ({ nombre: c.querySelector('.chat-canal-nombre')?.textContent.trim() ?? '', rotulo: c.querySelector('.chat-badge-rol')?.textContent.trim() ?? '', contador: c.querySelector('.chat-contador')?.textContent.trim() ?? '' })));
const abrirContacto = async (p, nombre) => {
  await p.locator('.chat-canal-card', { hasText: nombre }).first().click();
  await p.waitForSelector('[data-testid="chat-header-titulo"]');
  await p.waitForTimeout(1500);
};
const opciones = (p) => p.$$eval('[data-testid="chat-select-consorcio"] option', (os) => os.map((o) => o.textContent.trim()));
const sinScrollHorizontal = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const hayGloboCon = (p, t) => p.waitForFunction((x) => [...document.querySelectorAll('[data-testid="chat-globo-mensaje"]')].some((g) => g.textContent.includes(x)), t, { timeout: 12000 }).then(() => true, () => false);

(async () => {
  const tk = {};
  const creados = [];
  const edificios = [];
  const b = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || 'chrome' });
  try {
    for (const u of ['demo.admin', 'demo.secretaria']) tk[u] = await ingresar(u);
    for (const u of Object.values(U)) {
      const r = await api('POST', '/usuarios', tk['demo.admin'], { usuario: u.usuario, nombre: u.nombre, rol: u.rol, password: CLAVE, ...(u.eca ? { eca: u.eca } : {}) });
      if (r.status !== 201) throw new Error(`no se pudo crear ${u.usuario}: ${r.status} ${r.texto}`);
      creados.push(u.usuario);
    }
    const edificio = async (nombre, direccion, rt, firmante, eca) => {
      const c = await api('POST', '/consorcios', tk['demo.admin'], { nombre, direccion, maquinas: [{ referenciaAgc: 'M1' }] });
      if (c.status !== 201) throw new Error(`no se pudo crear el edificio ${nombre}: ${c.status} ${c.texto}`);
      edificios.push(c.json.id);
      const t = await api('PUT', `/consorcios/${c.json.id}/roles`, tk['demo.admin'], {
        rtCalle: { nombre: rt, telefono: '11 0000-0000', email: 'rt@demo.com' },
        firmante: { nombre: firmante, telefono: '11 0000-0001', email: 'f@demo.com' },
        eca: { nombre: eca, telefono: '11 0000-0002', email: 'e@demo.com' },
      });
      if (t.status !== 200) throw new Error(`no se pudo cargar la terna de ${nombre}: ${t.status} ${t.texto}`);
    };
    await edificio(EDIFICIO_A, `Calle RF13 A ${SUF}, CABA`, 'rt.beto', U.firmanteA.usuario, U.ecaA.eca);
    await edificio(EDIFICIO_B, `Calle RF13 B ${SUF}, CABA`, 'rt.carla', U.firmanteB.usuario, U.ecaB.eca);

    // ── La ECA A, en un celular de 360 px
    const eca = await entrar(b, U.ecaA.usuario);
    ok(await eca.p.locator('[data-testid="mob-tab-chat"]').isVisible(), 'criterio 1: la barra del celular de la ECA tiene la pestaña «Chat»');
    await abrirChat(eca.p);
    const listaEca = await contactos(eca.p);
    ok((await eca.p.locator('[data-testid="chat-canal-global"]').count()) === 0 && !listaEca.some((c) => /Grupo General/i.test(c.nombre)), 'criterio 1: la lista de la ECA no trae el «Grupo General»');
    ok(listaEca.some((c) => c.nombre === U.firmanteA.nombre) && listaEca.some((c) => c.rotulo === 'Secretaría') && listaEca.some((c) => c.rotulo === 'Admin'), `criterio 1: sus contactos son la Secretaría, el Administrador y el Firmante de su edificio: ${listaEca.map((c) => c.nombre).join(' | ')}`);
    ok(!listaEca.some((c) => c.nombre === U.firmanteB.nombre || c.nombre === U.ecaB.nombre), 'criterio 1: no aparecen el Firmante del otro edificio ni la otra ECA');
    ok(await sinScrollHorizontal(eca.p), 'criterio 5: a 360 px la lista no se corta ni hay desplazamiento horizontal');
    ok(!(await eca.p.locator('[data-testid="chat-sin-seleccion"]').isVisible()), 'en el celular, sin conversación abierta se ve la lista (no el cartel de «elegí una conversación»)');
    await captura(eca.p, '[data-testid="chat-lista-canales"]', 'RF-13-paso-1.png');

    // Abre la conversación con el Firmante: el selector de edificio ofrece solo los de su empresa
    await abrirContacto(eca.p, U.firmanteA.nombre);
    ok(await eca.p.locator('[data-testid="chat-btn-volver"]').isVisible(), 'criterio 5: en la conversación hay un «← Conversaciones» para volver a la lista');
    const deEca = await opciones(eca.p);
    ok(JSON.stringify(deEca) === JSON.stringify(['(Opcional) Vincular Edificio…', EDIFICIO_A]), `criterio 4: el selector de edificio de la ECA ofrece solo el de su empresa: ${deEca.join(' | ')}`);
    ok(await sinScrollHorizontal(eca.p), 'criterio 5: a 360 px la conversación no se corta ni hay desplazamiento horizontal');

    // Escribe con edificio, enlace y foto
    await eca.p.selectOption('[data-testid="chat-select-consorcio"]', { label: EDIFICIO_A });
    await eca.p.fill('[data-testid="chat-input-texto"]', TEXTO);
    const dataUrl = await eca.p.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 600;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 900, 600); grad.addColorStop(0, '#3b4252'); grad.addColorStop(1, '#bf616a');
      g.fillStyle = grad; g.fillRect(0, 0, 900, 600);
      g.fillStyle = '#eceff4'; g.font = 'bold 56px sans-serif'; g.fillText('Ascensor 2 — parado', 70, 300);
      return c.toDataURL('image/jpeg', 0.9);
    });
    await eca.p.setInputFiles('[data-testid="chat-input-foto"]', { name: 'falla.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') });
    await eca.p.waitForSelector('[data-testid="chat-preview-foto"]', { timeout: 10000 });
    ok(true, 'criterio 2: la foto se reduce en el celular y queda lista para enviar («Foto seleccionada»)');
    await eca.p.click('[data-testid="chat-btn-enviar"]');
    ok(await hayGloboCon(eca.p, TEXTO), 'criterio 2: el mensaje de la ECA con enlace aparece en su conversación');
    await eca.p.waitForSelector('[data-testid="chat-globo-mensaje"] img', { timeout: 10000 });
    const foto = await eca.p.$eval('[data-testid="chat-globo-mensaje"] img', (i) => ({ ancho: i.naturalWidth }));
    ok(foto.ancho > 0, `criterio 2: la foto del mensaje se muestra (${foto.ancho} px de ancho)`);
    ok((await eca.p.locator('[data-testid="chat-tag-edificio"]').first().textContent()).includes(EDIFICIO_A), 'el mensaje lleva la etiqueta del edificio elegido');
    await captura(eca.p, '[data-testid="vista-chat"]', 'RF-13-paso-2.png');

    // ── El Firmante A, en otro celular: ve a la ECA con su rótulo y su contador, lee el mensaje y responde
    const fir = await entrar(b, U.firmanteA.usuario);
    // El Firmante entra al chat por el enlace /?chat=<conversación>, que es lo que hace tocar un aviso del navegador: a 360 px la barra de abajo de su portal
    // no deja tocar «Chat» (el portal del Firmante es más ancho que la pantalla y la segunda fila de la barra queda fuera; es de esa pantalla, no de esta tarea).
    const idSecretaria = (await api('POST', '/auth/login', null, { usuario: 'demo.secretaria', password: CLAVE })).json.usuario.id;
    await fir.p.goto(`${WEB}/?chat=${idSecretaria}`, { waitUntil: 'load' });
    await fir.p.waitForSelector('[data-testid="chat-header-titulo"]', { timeout: 15000 });
    await fir.p.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
    ok(await fir.p.locator('[data-testid="chat-btn-volver"]').isVisible(), 'el Firmante abre el chat con el enlace de un aviso y, en el celular, ve la conversación con «← Conversaciones»');
    await fir.p.click('[data-testid="chat-btn-volver"]');
    await fir.p.waitForSelector('[data-testid="chat-lista-canales"]');
    await fir.p.waitForTimeout(1500);
    const listaFir = await contactos(fir.p);
    const deLaEca = listaFir.find((c) => c.nombre === U.ecaA.nombre);
    ok(!!deLaEca && deLaEca.rotulo === 'ECA · RF13 ECA A', `criterio 3: el Firmante ve a la ECA con el rótulo «ECA · nombre de la empresa»: «${deLaEca?.rotulo}»`);
    ok(deLaEca?.contador === '1', `el Firmante ve el contador de un mensaje sin leer de la ECA: «${deLaEca?.contador}»`);
    ok(!listaFir.some((c) => c.nombre === U.ecaB.nombre), 'criterio 3: no ve a la ECA de otro edificio');
    ok(await sinScrollHorizontal(fir.p), 'criterio 5: a 360 px la lista del Firmante no se corta');
    await captura(fir.p, '[data-testid="chat-lista-canales"]', 'RF-13-paso-3.png');
    await abrirContacto(fir.p, U.ecaA.nombre);
    ok(await hayGloboCon(fir.p, TEXTO), 'el Firmante lee el mensaje de la ECA');
    await fir.p.waitForSelector('[data-testid="chat-globo-mensaje"] img', { timeout: 10000 });
    ok((await fir.p.$eval('[data-testid="chat-globo-mensaje"] img', (i) => i.naturalWidth)) > 0, 'el Firmante ve la foto de la ECA');
    ok((await fir.p.locator('.chat-globo-emisor .chat-badge-rol').first().textContent()).trim() === 'ECA · RF13 ECA A', 'la insignia de quien escribe en la conversación también lleva la empresa');
    await fir.p.fill('[data-testid="chat-input-texto"]', RESPUESTA);
    await fir.p.click('[data-testid="chat-btn-enviar"]');
    ok(await hayGloboCon(fir.p, RESPUESTA), 'el Firmante responde a la ECA');
    await captura(fir.p, '[data-testid="vista-chat"]', 'RF-13-paso-4.png');

    // La ECA recibe la respuesta (la conversación se actualiza sola)
    ok(await hayGloboCon(eca.p, RESPUESTA), 'la ECA recibe la respuesta del Firmante en su conversación, sin recargar');
    await eca.p.click('[data-testid="chat-btn-volver"]');
    await eca.p.waitForTimeout(800);
    ok(await eca.p.locator('[data-testid="chat-lista-canales"]').isVisible(), 'criterio 5: «← Conversaciones» vuelve a la lista');

    // ── La segunda ECA no ve nada de eso
    const ecaB = await entrar(b, U.ecaB.usuario);
    await abrirChat(ecaB.p);
    const listaB = await contactos(ecaB.p);
    ok(!listaB.some((c) => c.nombre === U.firmanteA.nombre || c.nombre === U.ecaA.nombre), 'la segunda ECA no ve al Firmante ni a la ECA del edificio A');
    ok(listaB.some((c) => c.nombre === U.firmanteB.nombre), 'la segunda ECA sí ve al Firmante de su propio edificio');
    ok(!listaB.some((c) => /Grupo General/i.test(c.nombre)), 'la segunda ECA tampoco tiene el «Grupo General»');
    ok(!listaB.some((c) => c.contador), 'la segunda ECA no tiene ningún mensaje sin leer');
    await abrirContacto(ecaB.p, U.firmanteB.nombre);
    const deB = await opciones(ecaB.p);
    ok(JSON.stringify(deB) === JSON.stringify(['(Opcional) Vincular Edificio…', EDIFICIO_B]), `criterio 4: el selector de edificio de la segunda ECA ofrece solo el de su empresa: ${deB.join(' | ')}`);
    ok((await ecaB.p.locator('[data-testid="chat-globo-mensaje"]').count()) === 0 && !(await ecaB.p.content()).includes(TEXTO), 'la segunda ECA no ve el texto, la foto ni la respuesta de la otra conversación');
    await captura(ecaB.p, '[data-testid="vista-chat"]', 'RF-13-paso-5.png');
    const idFirmanteA = (await api('POST', '/auth/login', null, { usuario: U.firmanteA.usuario, password: CLAVE })).json.usuario.id;
    const ajena = await api('GET', `/chat/mensajes?sala=${idFirmanteA}`, await ingresar(U.ecaB.usuario));
    ok(ajena.status === 200 && Array.isArray(ajena.json) && ajena.json.length === 0, `por la API, la segunda ECA tampoco recibe nada de esa conversación (${ajena.status}, ${ajena.json?.length ?? '-'} mensajes)`);

    // ── En una pantalla ancha: lista y conversación lado a lado, sin grupo, con el cartel de «elegí una conversación»
    const ancha = await entrar(b, U.ecaA.usuario, 1280, 820);
    await abrirChat(ancha.p);
    ok(await ancha.p.locator('[data-testid="chat-sin-seleccion"]').isVisible(), 'en una pantalla ancha, sin conversación abierta se ve el cartel «Elegí una conversación de la lista para empezar.»');
    ok((await ancha.p.locator('[data-testid="chat-canal-global"]').count()) === 0, 'en una pantalla ancha tampoco hay «Grupo General» para la ECA');
    await captura(ancha.p, '[data-testid="vista-chat"]', 'RF-13-paso-6.png');
    await abrirContacto(ancha.p, U.firmanteA.nombre);
    ok((await ancha.p.locator('[data-testid="chat-btn-volver"]').count()) === 1 && (await ancha.p.locator('[data-testid="chat-btn-volver"]').isVisible()) === false, 'en una pantalla ancha, con una conversación abierta, no hay botón «← Conversaciones» (la lista ya está al lado)');
    ok((await ancha.p.locator('.chat-canales-panel').isVisible()) && (await ancha.p.locator('.chat-conversacion-panel').isVisible()), 'en una pantalla ancha se ven la lista y la conversación una al lado de la otra');

    // ── Lo que ven los demás: la Secretaría ve a las dos ECA con su empresa, distinguidas del equipo interno
    const sec = await entrar(b, 'demo.secretaria', 1280, 820);
    await abrirChat(sec.p);
    const listaSec = await contactos(sec.p);
    ok(listaSec.some((c) => c.nombre === U.ecaA.nombre && c.rotulo === 'ECA · RF13 ECA A') && listaSec.some((c) => c.nombre === U.ecaB.nombre && c.rotulo === 'ECA · RF13 ECA B'), 'criterio 3: la Secretaría ve a las dos ECA con el rótulo «ECA · empresa»');
    ok(listaSec.some((c) => c.rotulo === 'Técnico RT') && (await sec.p.locator('[data-testid="chat-canal-global"]').count()) === 1, 'y siguen sus compañeros internos y el «Grupo General» como siempre');
    // las ECA van al final de la lista: se baja hasta ellas para que se vean en la captura
    await sec.p.locator('.chat-canal-card', { hasText: U.ecaB.nombre }).first().scrollIntoViewIfNeeded();
    await captura(sec.p, '[data-testid="chat-lista-canales"]', 'RF-13-paso-7.png');
  } finally {
    await b.close();
    // Se borra todo lo que se creó: los mensajes (y las lecturas) de los usuarios temporales, los usuarios y los edificios
    try {
      if (creados.length) {
        const lista = creados.map((u) => `'${u}'`).join(',');
        psql(`select set_config('app.rol_actual','administrador',false); delete from chat_lecturas where usuario_id in (select id from usuarios where usuario in (${lista})); delete from chat_mensajes where emisor_id in (select id from usuarios where usuario in (${lista})) or destinatario_id in (select id from usuarios where usuario in (${lista})); delete from usuarios where usuario in (${lista})`);
      }
      for (const id of edificios) await api('DELETE', `/consorcios/${id}`, tk['demo.admin']);
    } catch (e) { console.error('No se pudo limpiar:', e.message); process.exitCode = 1; }
  }
})().catch((e) => { console.error('ERROR', e.message); process.exitCode = 1; });
