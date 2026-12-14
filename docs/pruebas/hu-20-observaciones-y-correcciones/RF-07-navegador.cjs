// HU-20 / RF-07 — Prueba con Playwright: el aviso de falla crítica como tarjeta, como círculo y al marcarlo como solucionada.
//
// No se corre solo: lo llama RF-07-entrega.sh, que crea las cuentas y el edificio que usa y los borra.
// Variables: WEB_URL (https://localhost:8050), BASE_URL (http://127.0.0.1:3050), RT, FIRMANTE, OTRO, SECRETARIA, ADMIN (usuarios),
// CLAVE, MAQ1, MAQ2 (máquinas del edificio de prueba); CAPTURAS=1 rehace las imágenes; PW_CHANNEL o CHROMIUM_PATH eligen el navegador.
const path = require('path');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));

const WEB = process.env.WEB_URL || 'https://localhost:8050';
const API = process.env.BASE_URL || 'http://127.0.0.1:3050';
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = path.join(__dirname, 'imagenes');
const CAPTURAS = process.env.CAPTURAS === '1';
const { RT, FIRMANTE, OTRO, SECRETARIA, ADMIN, CLAVE, MAQ1, MAQ2 } = process.env;
const EDIFICIO = 'DP H20RF07';
const ESCRITORIO = { width: 1366, height: 768 };
const PANTALLAS = [ESCRITORIO, { width: 1280, height: 600 }, { width: 390, height: 844 }];

let fallas = 0;
const ok = (condicion, mensaje) => {
  console.log(`${condicion ? '   OK   ' : '   FALLA'} ${mensaje}`);
  if (!condicion) fallas += 1;
};

async function api(usuario, ruta, cuerpo) {
  const login = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: CLAVE }) });
  const { accessToken } = await login.json();
  return fetch(`${API}${ruta}`, {
    method: cuerpo ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${accessToken}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
}
const informar = async (maquinaId) => {
  const r = await api(RT, '/api/fallas-criticas/informes', { maquinaId, inspector: RT, cablesDesgastados: true, limitadorAnulado: false });
  if (r.status !== 201) throw new Error(`no pude registrar la falla: ${r.status}`);
  return (await r.json()).informe.id;
};

async function foto(pagina, locator, n) {
  if (!CAPTURAS) return;
  await pagina.addStyleTag({ path: CSS });
  // El resaltado pone position: relative y descoloca lo que es flotante: el aviso sigue fijo mientras dura la foto.
  await pagina.addStyleTag({ content: '.falla-toast.scrum-qa-foco, .falla-circulo.scrum-qa-foco { position: fixed !important; }' });
  await locator.evaluate((el) => el.classList.add('scrum-qa-foco'));
  await pagina.waitForTimeout(400);
  await pagina.screenshot({ path: path.join(SALIDA, `RF-07-paso-${n}.png`) });
  await locator.evaluate((el) => el.classList.remove('scrum-qa-foco'));
}

async function ingresar(navegador, usuario, pantalla = ESCRITORIO) {
  const contexto = await navegador.newContext({ ignoreHTTPSErrors: true, viewport: pantalla, serviceWorkers: 'block' });
  // Cada tanda de pitidos crea un AudioContext: se cuentan para saber si la alarma suena.
  await contexto.addInitScript(() => {
    window.__pitidos = 0;
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(...args) {
        super(...args);
        window.__pitidos += 1;
      }
    };
  });
  const p = await contexto.newPage();
  await p.goto(WEB);
  await p.getByTestId('login-usuario').fill(usuario);
  await p.getByTestId('login-password').fill(CLAVE);
  await p.getByTestId('login-ingresar').click();
  await p.getByTestId('btn-cerrar-sesion').first().waitFor({ state: 'attached' });
  return p;
}

const tarjeta = (p) => p.getByTestId('alerta-falla-critica');
const circulo = (p) => p.getByTestId('alerta-falla-circulo');
const entendido = (p) => p.getByTestId('alerta-falla-entendido');
const pitidos = (p) => p.evaluate(() => window.__pitidos);
const ver = (locator) => locator.waitFor({ timeout: 8000 }).then(() => true, () => false);
const cantidad = async (p) => ((await ver(circulo(p))) ? Number(await p.getByTestId('alerta-falla-circulo-cantidad').innerText()) : -1);
const esperarCantidad = (p, n) =>
  p.waitForFunction((esperada) => document.querySelector('[data-testid="alerta-falla-circulo-cantidad"]')?.textContent === esperada, String(n), { timeout: 8000 }).then(() => true, () => false);
const abajoALaDerecha = async (locator, pantalla = ESCRITORIO) => {
  const c = await locator.boundingBox();
  return !!c && c.x + c.width > pantalla.width - 40 && c.y + c.height / 2 > pantalla.height / 2;
};
const secciones = (p, pantalla) => p.locator(pantalla.width <= 840 ? '.neo-mobile-nav .neo-mobile-btn' : '.neo-sidebar .tab-btn');
const irA = async (p, testId) => {
  await p.getByTestId(testId).click();
  await p.waitForTimeout(800);
};
/** Aprieta «Entendido» hasta que sólo queda el círculo. */
async function entenderTodas(p) {
  for (let i = 0; i < 50 && (await entendido(p).count()); i += 1) {
    await entendido(p).click();
    await p.waitForTimeout(250);
  }
}

/** Qué controles no se pueden usar: quedan debajo del aviso se desplace como se desplace la pantalla (al centro, arriba o abajo). */
const tapadosPorElAviso = (p) =>
  p.evaluate(() => {
    const tapados = [];
    for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="button"]')) {
      if (el.closest('.falla-toast, .falla-circulo') || el.disabled || getComputedStyle(el).visibility === 'hidden') continue;
      const siempreDebajo = ['center', 'start', 'end'].every((block) => {
        el.scrollIntoView({ block, inline: 'center' });
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (!r.width || !r.height || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
        return !!document.elementFromPoint(x, y)?.closest('.falla-toast, .falla-circulo');
      });
      if (siempreDebajo) {
        tapados.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
      }
    }
    return tapados;
  });

async function revisarSecciones(p, pantalla, conQue) {
  const malas = [];
  const botones = secciones(p, pantalla);
  const total = await botones.count();
  for (let i = 0; i < total; i += 1) {
    await botones.nth(i).click();
    await p.waitForTimeout(900);
    const nombre = (await botones.nth(i).innerText()).trim();
    // En el chat se abre una conversación: ahí están el campo para escribir y el botón de enviar, abajo a la derecha.
    const conversacion = p.getByRole('button', { name: /Conversación privada/ }).first();
    if (/Chat/.test(nombre) && (await conversacion.count())) {
      await conversacion.click();
      await p.waitForTimeout(900);
      // En escritorio el chat llega al borde de la ventana: «Enviar» tiene que verse entero sin desplazar, no alcanza con poder despejarlo.
      if (pantalla.width > 840 && (await circulo(p).count())) {
        const enviar = await p.locator('.chat-btn-enviar').boundingBox();
        const aviso = await circulo(p).boundingBox();
        if (enviar.x < aviso.x + aviso.width && enviar.x + enviar.width > aviso.x && enviar.y < aviso.y + aviso.height && enviar.y + enviar.height > aviso.y) {
          malas.push(`${nombre}: el círculo pisa «Enviar» sin desplazar`);
        }
      }
    }
    const hayAviso = (await tarjeta(p).count()) + (await circulo(p).count()) > 0;
    const tapados = await tapadosPorElAviso(p);
    if (!hayAviso) malas.push(`${nombre}: sin aviso`);
    if (tapados.length) malas.push(`${nombre}: tapa ${[...new Set(tapados)].join(', ')}`);
  }
  ok(malas.length === 0, `${pantalla.width}x${pantalla.height}, ${conQue}: ${total} secciones con el aviso y ningún control tapado${malas.length ? ` — ${malas.join(' | ')}` : ''}`);
}

(async () => {
  const navegador = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: process.env.PW_CHANNEL || 'chrome' },
  );
  try {
    // Las fallas que ya estaban en la base se dan por abiertas y entendidas para las cuentas de prueba: no son parte de este recorrido.
    const previas = await (await api(SECRETARIA, '/api/fallas-criticas/informes')).json();
    for (const usuario of [SECRETARIA, ADMIN]) {
      for (const f of previas) {
        await api(usuario, `/api/fallas-criticas/informes/${f.informeId}/abrir`, {});
        await api(usuario, `/api/fallas-criticas/informes/${f.informeId}/entendido`, {});
      }
    }
    const base = previas.length;

    const firmante = await ingresar(navegador, FIRMANTE);
    const otro = await ingresar(navegador, OTRO);
    const secretaria = await ingresar(navegador, SECRETARIA);
    const admin = await ingresar(navegador, ADMIN);
    await irA(secretaria, 'tab-chat');
    await irA(admin, 'tab-mapa-sin-conexion');
    await secretaria.waitForTimeout(1500);

    console.log('-- Criterio 1: la tarjeta, en cualquier sección y sólo a quien le corresponde');
    await informar(MAQ1);
    for (const [quien, p] of [['Secretaría (en Chat Operativo)', secretaria], ['Administrador (en Mapa sin conexión)', admin], ['Firmante del edificio', firmante]]) {
      ok((await ver(tarjeta(p))) && (await abajoALaDerecha(tarjeta(p))) && (await tarjeta(p).innerText()).includes(EDIFICIO), `${quien}: ve la tarjeta abajo a la derecha, sin recargar`);
    }
    await otro.waitForTimeout(1000);
    ok((await tarjeta(otro).count()) === 0 && (await circulo(otro).count()) === 0, 'un Firmante de otro edificio no ve ni tarjeta ni círculo');
    await foto(secretaria, tarjeta(secretaria), 1);

    console.log('-- Criterio 5: la alarma de la Secretaría se repite hasta abrir la alerta');
    const antes = [await pitidos(secretaria), await pitidos(admin)];
    await secretaria.waitForTimeout(7000);
    ok((await pitidos(secretaria)) > antes[0] && (await pitidos(admin)) > antes[1], `sin abrirla, vuelve a sonar en Secretaría y en Administrador (fuera de la sección Secretaría)`);
    await foto(secretaria, entendido(secretaria), 2);
    await entendido(secretaria).click();

    console.log('-- Criterio 2: «Entendido» la deja en un círculo, y el círculo la vuelve a abrir');
    ok((await esperarCantidad(secretaria, base + 1)) && (await tarjeta(secretaria).count()) === 0 && (await abajoALaDerecha(circulo(secretaria))), `Secretaría: círculo 🚨 abajo a la derecha con ${base + 1}`);
    ok((await circulo(secretaria).innerText()).includes('🚨'), 'el círculo lleva el emoji 🚨');
    await foto(secretaria, circulo(secretaria), 3);
    await admin.waitForTimeout(500);
    const alAbrir = [await pitidos(secretaria), await pitidos(admin)];
    await secretaria.waitForTimeout(13000);
    ok((await pitidos(secretaria)) === alAbrir[0] && (await pitidos(admin)) === alAbrir[1], 'criterio 5: ya abierta, no suena más en ninguna pantalla (13 s medidos) y el círculo no suena');
    await circulo(secretaria).click();
    ok(await ver(tarjeta(secretaria)), 'tocar el círculo vuelve a abrir la tarjeta');
    await foto(secretaria, tarjeta(secretaria), 4);
    await entenderTodas(secretaria);

    console.log('-- Criterios 3 y 4: varias fallas, falla nueva, y el círculo que persiste');
    await entendido(firmante).click();
    ok((await cantidad(firmante)) === 1, 'Firmante: «Entendido» deja el círculo con 1');
    await informar(MAQ2);
    ok((await ver(tarjeta(firmante))) && (await tarjeta(firmante).getByTestId('alerta-falla-pendientes').count()) === 0, 'una falla nueva vuelve a mostrar la tarjeta (sólo la nueva)');
    await informar(MAQ1);
    await firmante.getByTestId('alerta-falla-pendientes').waitFor();
    ok((await firmante.getByTestId('alerta-falla-pendientes').innerText()) === '1 de 2', 'con dos sin entender dice «1 de 2»');
    await foto(firmante, firmante.getByTestId('alerta-falla-pendientes'), 5);
    await entendido(firmante).click();
    ok((await tarjeta(firmante).count()) === 1 && (await firmante.getByTestId('alerta-falla-pendientes').count()) === 0, '«Entendido» pasa a la siguiente');
    await entendido(firmante).click();
    ok((await esperarCantidad(firmante, 3)) && (await tarjeta(firmante).count()) === 0, 'al confirmar la última queda el círculo con las 3 sin solucionar');
    await irA(firmante, 'tab-chat');
    ok((await cantidad(firmante)) === 3, 'sigue al cambiar de sección');
    await firmante.reload();
    ok((await cantidad(firmante)) === 3 && (await tarjeta(firmante).count()) === 0, 'sigue al recargar la página, sin volver a abrir la tarjeta');
    const otroDispositivo = await ingresar(navegador, FIRMANTE);
    ok((await cantidad(otroDispositivo)) === 3 && (await tarjeta(otroDispositivo).count()) === 0, 'sigue al volver a entrar con la misma cuenta desde otro navegador');
    await otroDispositivo.context().close();

    console.log('-- Criterio 6: marcar como solucionada');
    await circulo(firmante).click();
    ok((await ver(tarjeta(firmante))) && (await firmante.getByTestId('alerta-falla-solucionar').count()) === 0, 'el Firmante no tiene el botón «Marcar como solucionada»');
    await entenderTodas(firmante);
    await irA(secretaria, 'tab-secretaria');
    const total = base + 3;
    await secretaria.waitForTimeout(1000);
    await entenderTodas(secretaria);
    ok(await esperarCantidad(secretaria, total), `Secretaría: círculo con ${total}`);
    await circulo(secretaria).click();
    for (let i = 0; i < 50 && !(await tarjeta(secretaria).innerText()).includes(EDIFICIO); i += 1) await entendido(secretaria).click();
    const solucionar = secretaria.getByTestId('alerta-falla-solucionar');
    await foto(secretaria, solucionar, 6);
    await solucionar.click();
    await secretaria.getByRole('button', { name: 'Cancelar' }).click();
    ok((await solucionar.count()) === 1, '«Cancelar» no la marca');
    await solucionar.click();
    const confirmar = secretaria.getByTestId('alerta-falla-confirmar-solucion');
    await foto(secretaria, confirmar, 7);
    const listaAntes = await (await api(SECRETARIA, '/api/fallas-criticas/informes')).json();
    await confirmar.click();
    await secretaria.waitForTimeout(1000);
    const listaDespues = await (await api(SECRETARIA, '/api/fallas-criticas/informes')).json();
    const solucionada = listaAntes.find((a) => !listaDespues.some((d) => d.informeId === a.informeId));
    ok(listaDespues.length === total - 1 && !!solucionada, 'la API deja de listarla');
    ok(await esperarCantidad(firmante, 2), 'en la pantalla del Firmante el círculo baja a 2 sin recargar');
    await entenderTodas(secretaria);
    ok(await esperarCantidad(secretaria, total - 1), `en la Secretaría quedan ${total - 1}`);
    await entenderTodas(admin);
    ok(await esperarCantidad(admin, total - 1), `en la pantalla del Administrador quedan ${total - 1} sin recargar`);
    await foto(secretaria, circulo(secretaria), 8);
    const informe = await (await fetch(`${API}/api/fallas-criticas/informes/${solucionada?.informeId}`)).text();
    ok(informe.includes(`<dt>Solucionada por</dt><dd>${SECRETARIA}</dd>`) && informe.includes('<dt>Solucionada el</dt>'), 'el informe dice quién la solucionó y cuándo');
    if (CAPTURAS) {
      const pagina = await secretaria.context().newPage();
      await pagina.goto(`${WEB}/api/fallas-criticas/informes/${solucionada?.informeId}`);
      await foto(pagina, pagina.locator('dl'), 9);
      await pagina.close();
    }
    ok((await api(FIRMANTE, `/api/fallas-criticas/informes/${listaDespues[listaDespues.length - 1].informeId}/solucionar`, {})).status === 403, 'el Firmante recibe 403 si lo intenta por la API');
    await secretaria.reload();
    ok((await cantidad(secretaria)) === total - 1, 'al recargar, la solucionada no vuelve');

    console.log('-- Criterio 7: nada queda tapado');
    for (const pantalla of PANTALLAS) {
      for (const usuario of [ADMIN, FIRMANTE]) {
        const p = await ingresar(navegador, usuario, pantalla);
        await p.waitForTimeout(1500);
        await entenderTodas(p);
        await revisarSecciones(p, pantalla, `${usuario} con el círculo`);
        if (usuario === ADMIN && pantalla.width === 390) await foto(p, circulo(p), 10);
        await circulo(p).click();
        await revisarSecciones(p, pantalla, `${usuario} con la tarjeta`);
        await p.context().close();
      }
    }
    // En el Portal Firmante, la ventana de auditoría queda por encima del aviso.
    await irA(firmante, 'tab-firmante');
    await firmante.getByRole('button', { name: 'Auditar Informe y Fotos' }).first().click();
    await firmante.getByRole('dialog').first().waitFor();
    const enModal = await firmante.evaluate(() => {
      const botones = [...document.querySelectorAll('.modal-overlay button')];
      return botones.filter((b) => {
        const r = b.getBoundingClientRect();
        return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.falla-toast, .falla-circulo');
      }).length;
    });
    ok(enModal === 0, 'con la ventana «Auditar Informe y Fotos» abierta, ningún botón de la ventana queda tapado');
  } finally {
    await navegador.close();
  }
  console.log(fallas === 0 ? 'Navegador: todas las verificaciones pasaron.' : `Navegador: ${fallas} verificaciones fallaron.`);
  process.exit(fallas === 0 ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
