// HU-11 / RF-16 — Prueba con Playwright: la Secretaría aprueba un aviso de falla crítica y el Firmante lo recibe por el chat.
//
//   node docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-16-navegador.cjs [carpeta-de-capturas]
//
// Necesita la API con los datos de demo de HU-04 RF-02 y la web compilada (WEB_URL, por defecto https://localhost:4173:
// npm run build -w apps/web && npm run preview -w apps/web). La API en vivo ya no tiene las máquinas de ejemplo (HU-08 RF-06), así que el
// recorrido es real: crea un edificio de prueba con su terna (rt.beto, demo.firmante y ECA Demo), rt.beto informa una falla crítica del equipo,
// demo.secretaria la aprueba en Secretaría › Avisos a la ECA y demo.firmante la lee en su Chat Operativo, con la etiqueta del edificio y del
// equipo y el enlace, que se abre sin contraseña. Al terminar borra el edificio por la API y lo que se guardó del aviso, del informe y del
// chat: no deja nada. Deja RF-16-paso-1.png a RF-16-paso-4.png en imagenes/.
const path = require('path');
const { execFileSync } = require('child_process');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));
const WEB = process.env.WEB_URL || 'https://localhost:4173';
const API = process.env.API_URL || 'http://127.0.0.1:3050/api';
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = process.argv[2] || path.join(__dirname, 'imagenes');
const CLAVE = 'Demo-Clave-2026';
const NOMBRE = 'DEMO HU11 aviso por el chat';
// Una dirección distinta en cada corrida: la API guarda los avisos en memoria y los de una corrida anterior seguirían apareciendo en la bandeja
const CORRIDA = String(Date.now() % 1000000);
const CALLE = `Calle Aviso Chat 16 (${CORRIDA})`;
const DIRECCION = `${CALLE}, CABA`;
const ok = (c, m) => { console.log(`${c ? 'OK  ' : 'FALLA'} ${m}`); if (!c) process.exitCode = 1; };
const T = (id) => `[data-testid="${id}"]`;
const psql = (sql) => execFileSync('docker', ['exec', 'mant-asc-db', 'psql', '-U', 'ascensores', '-d', 'ascensores', '-tAc', sql], { encoding: 'utf8' }).trim();

async function api(metodo, ruta, token, cuerpo) {
  const r = await fetch(API + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* sin cuerpo */ }
  return { status: r.status, json, texto };
}
const ingresar = async (usuario) => (await api('POST', '/auth/login', null, { usuario, password: CLAVE })).json?.accessToken;

async function captura(p, sel, archivo) {
  await p.addStyleTag({ path: CSS });
  const el = p.locator(sel).first();
  await el.evaluate((e) => { e.classList.add('scrum-qa-foco'); e.scrollIntoView({ block: 'center' }); });
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SALIDA, archivo) });
  await el.evaluate((e) => e.classList.remove('scrum-qa-foco'));
}

async function entrar(b, usuario) {
  const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(WEB, { waitUntil: 'load' });
  await p.fill(T('login-usuario'), usuario);
  await p.fill(T('login-password'), CLAVE);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(2500);
  if (await p.locator(T('consentimiento-aceptar')).count()) { await p.click(T('consentimiento-aceptar')); await p.waitForTimeout(1200); }
  return { ctx, p };
}
/** Cierra los avisos emergentes de falla crítica que tapan la pantalla (hasta que no quede ninguno). */
async function cerrarAvisosEmergentes(p) {
  for (let i = 0; i < 10; i++) {
    const boton = p.locator(T('alerta-falla-entendido')).first();
    if (!(await boton.waitFor({ timeout: i === 0 ? 8000 : 1500 }).then(() => true, () => false))) return;
    await boton.click();
    await p.waitForTimeout(400);
  }
}
const tab = (p, id) => p.locator(`[data-testid="tab-${id}"]:visible, [data-testid="mob-tab-${id}"]:visible`).first();

(async () => {
  const b = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || 'chrome' });
  let edificio = null;
  let informeId = null;
  const tokens = {};
  try {
    for (const u of ['demo.admin', 'rt.beto', 'demo.secretaria', 'demo.firmante']) {
      tokens[u] = await ingresar(u);
      if (!tokens[u]) throw new Error(`No pude ingresar como ${u}: corré antes RF-02-datos-demo.sh de HU-04`);
    }
    // 1) Un edificio de prueba con su terna: rt.beto, demo.firmante y ECA Demo
    const e = await api('POST', '/consorcios', tokens['demo.admin'], { nombre: NOMBRE, direccion: DIRECCION, maquinas: [{ referenciaAgc: 'M1' }] });
    edificio = e.json?.id;
    ok(e.status === 201 && edificio, `se crea el edificio de prueba «${DIRECCION}» → ${e.status}`);
    const roles = await api('PUT', `/consorcios/${edificio}/roles`, tokens['demo.admin'], {
      rtCalle: { nombre: 'rt.beto', telefono: '11 0000-0000', email: 'rt@demo.com' },
      firmante: { nombre: 'demo.firmante', telefono: '11 0000-0001', email: 'f@demo.com' },
      eca: { nombre: 'ECA Demo', telefono: '11 0000-0002', email: 'e@demo.com' },
    });
    ok(roles.status === 200, `se le asigna la terna → ${roles.status}`);
    const ficha = (await api('GET', `/consorcios/${edificio}`, tokens['demo.admin'])).json;
    const maquinaId = `MAQ-${edificio}-${ficha.maquinas[0].id}`;

    // 2) El RT informa una falla crítica del equipo: nace el aviso «Pendiente de revisión»; todavía no sale ningún mensaje
    const inf = await api('POST', '/fallas-criticas/informes', tokens['rt.beto'], { maquinaId, inspector: 'rt.beto', fallasCriticas: ['BOTON_PARE_FALLA'], observaciones: 'Pulsador trabado (RF-16)' });
    informeId = inf.json?.informe?.id;
    ok(inf.status === 201 && informeId, `rt.beto informa la falla crítica del equipo → ${inf.status}`);
    const pend = (await api('GET', '/avisos', tokens['demo.secretaria'])).json.find((a) => a.alertaId === informeId);
    ok(pend?.estado === 'Pendiente de revisión' && pend.envios.length === 0, 'el aviso nace «Pendiente de revisión» y todavía no salió ningún envío');
    const antes = (await api('GET', '/chat/no-leidos', tokens['demo.firmante'])).json?.total ?? 0;

    // 3) La Secretaría aprueba en la bandeja (Secretaría › Avisos a la ECA)
    const sec = await entrar(b, 'demo.secretaria');
    // La Secretaría ya recibe en pantalla el aviso emergente de la falla crítica (HU-06): se lo cierra con «Entendido» para llegar a la bandeja
    await cerrarAvisosEmergentes(sec.p);
    await tab(sec.p, 'secretaria').click();
    await cerrarAvisosEmergentes(sec.p);
    await sec.p.click(T('pestana-avisos'));
    const fila = sec.p.locator(`${T('aviso')}:has-text("${DIRECCION}")`).first();
    await fila.waitFor({ timeout: 20000 });
    await captura(sec.p, `${T('aviso')}:has-text("${DIRECCION}")`, 'RF-16-paso-1.png'); // antes de aprobar
    await fila.locator(T('aviso-aprobar')).click();
    await sec.p.waitForFunction((d) => { const li = [...document.querySelectorAll('[data-testid="aviso"]')].find((x) => x.textContent.includes(d)); return li && li.getAttribute('data-estado') !== 'Pendiente de revisión'; }, DIRECCION, { timeout: 30000 });
    const envios = await fila.locator(T('aviso-envio')).allTextContents();
    const estadoFinal = await fila.getAttribute('data-estado');
    ok(estadoFinal === 'Enviado', `el aviso queda «${estadoFinal}» (envíos: ${envios.map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ')})`);
    ok(envios.some((t) => /Chat al Firmante \(.*demo\.firmante.*\)/.test(t)) && envios.length === 2 && !envios.some((t) => /WhatsApp/.test(t)), `la bandeja muestra el aviso «Enviado» con sus dos envíos: ${envios.map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 70)).join(' | ')}`);
    await captura(sec.p, `${T('aviso')}:has-text("${DIRECCION}")`, 'RF-16-paso-2.png'); // después de aprobar
    await sec.ctx.close();

    // 4) El Firmante recibe un mensaje sin leer y lo lee en su chat
    const secId = (await api('GET', '/chat/canales', tokens['demo.firmante'])).json.find((c) => c.usuario === 'demo.secretaria')?.id;
    const despues = (await api('GET', '/chat/no-leidos', tokens['demo.firmante'])).json?.total ?? 0;
    ok(Boolean(secId) && despues === antes + 1, `el Firmante tiene un mensaje más sin leer (${antes} → ${despues})`);
    const fir = await entrar(b, 'demo.firmante');
    await tab(fir.p, 'chat').click();
    await fir.p.waitForSelector(T('vista-chat'), { timeout: 20000 });
    const contador = await fir.p.locator(T(`chat-contador-${secId}`)).waitFor({ timeout: 20000 }).then(() => true, () => false);
    ok(contador, 'en su lista de conversaciones, la de la Secretaría muestra el contador de mensajes sin leer');
    await captura(fir.p, T('chat-lista-canales'), 'RF-16-paso-3.png'); // antes de abrirla: el contador
    await fir.p.click(T(`chat-canal-item-${secId}`));
    const globo = fir.p.locator(`${T('chat-globo-mensaje')}:has-text("Falla crítica aprobada")`).last();
    await globo.waitFor({ timeout: 20000 });
    const texto = (await globo.innerText()).replace(/\s+/g, ' ');
    const etiqueta = ((await globo.locator(T('chat-tag-edificio')).innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    ok(texto.includes(CALLE) && /PARE/.test(texto) && /informe-aviso/.test(texto), `el mensaje trae el edificio, la falla y el enlace: «${texto.slice(0, 120)}…»`);
    ok(etiqueta.includes(NOMBRE) && /M1/.test(etiqueta), `la etiqueta del mensaje dice «${etiqueta}»`);
    await captura(fir.p, T('chat-hilo-mensajes'), 'RF-16-paso-4.png');

    // 5) El enlace se abre sin contraseña (sin ninguna sesión): informe, observaciones
    const href = await globo.locator('a[href*="/api/informe-aviso/"]').first().getAttribute('href');
    const ruta = new URL(href).pathname;
    const abierto = await fetch(new URL(API).origin + ruta);
    const html = await abierto.text();
    ok(abierto.status === 200 && html.includes('Falla crítica reportada') && html.includes(CALLE) && html.includes('Pulsador trabado'), `el enlace del mensaje abre el informe sin sesión → ${abierto.status}, con el edificio y las observaciones`);
    await fir.ctx.close();

    // 6) Ningún WhatsApp: el historial no tiene registros de este aviso
    const hist = (await api('GET', '/whatsapp/historial', tokens['demo.secretaria'])).json?.registros ?? [];
    ok(hist.filter((r) => r.alertaId === informeId).length === 0, 'el historial de WhatsApp no tiene ningún envío de este aviso');
  } finally {
    // La API guarda los avisos en segundo plano: se espera a que termine para no borrar antes de que escriba
    await new Promise((r) => setTimeout(r, 2000));
    // Limpieza: el edificio por la API (se llevan en cascada su informe y la máquina) y lo que se guardó del aviso y del chat
    try {
      if (edificio) ok((await api('DELETE', `/consorcios/${edificio}`, tokens['demo.admin'])).status === 204, 'limpieza: el edificio de prueba se borra → 204');
      if (informeId) {
        psql(`select set_config('app.rol_actual','administrador',false); delete from avisos_falla where alerta_id = '${informeId}'; delete from whatsapp_envios where alerta_id = '${informeId}'; delete from informes_falla where id = '${informeId}'`);
      }
      psql(`select set_config('app.rol_actual','administrador',false); delete from chat_mensajes where contenido like '%Calle Aviso Chat 16%'`);
      ok(psql(`select count(*) from chat_mensajes where contenido like '%Calle Aviso Chat 16%'`) === '0', 'limpieza: el mensaje del chat y el aviso guardados se borran');
    } catch (err) {
      console.log('AVISO: la limpieza no terminó:', err.message);
      process.exitCode = 1;
    }
    await b.close();
  }
})().catch((e) => { console.error('ERROR', e.message); process.exitCode = 1; });
