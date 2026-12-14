// HU-20 / RF-09 — Prueba con Playwright: las fechas del informe de falla crítica, en 24 horas y hora de Buenos Aires, iguales a las de la tarjeta del aviso.
//
// No se corre solo: lo llama RF-09-entrega.sh, que crea las cuentas y el edificio que usa y los borra.
// Variables: WEB_URL (https://localhost:8050), BASE_URL (http://127.0.0.1:3050), RT, SECRETARIA (usuarios), CLAVE, MAQ1 (máquina del edificio de prueba);
// CAPTURAS=1 rehace las imágenes; PW_CHANNEL o CHROMIUM_PATH eligen el navegador.
const path = require('path');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));

const WEB = process.env.WEB_URL || 'https://localhost:8050';
const API = process.env.BASE_URL || 'http://127.0.0.1:3050';
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = path.join(__dirname, 'imagenes');
const CAPTURAS = process.env.CAPTURAS === '1';
const { RT, SECRETARIA, CLAVE, MAQ1 } = process.env;
const PANTALLA = { width: 1366, height: 768 };
const FORMATO = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/;
const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

let fallas = 0;
const ok = (condicion, mensaje) => {
  console.log(`${condicion ? '   OK   ' : '   FALLA'} ${mensaje}`);
  if (!condicion) fallas += 1;
};

/**
 * La hora de Buenos Aires de un instante guardado en UTC, calculada a mano: Argentina está en UTC-3 todo el año (no hay cambio de hora de verano).
 * Se escribe aparte de la que usa la API a propósito, para que el chequeo no repita el mismo código.
 */
const esperada = (iso) => {
  const [d, h] = new Date(Date.parse(iso) - 3 * 3600 * 1000).toISOString().slice(0, 16).split('T');
  const [a, m, dia] = d.split('-');
  return `${dia}/${m}/${a} ${h}`;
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

async function foto(pagina, locator, n) {
  if (!CAPTURAS) return;
  await pagina.addStyleTag({ path: CSS });
  // El resaltado pone position: relative y descoloca lo que es flotante: el aviso sigue fijo mientras dura la foto.
  await pagina.addStyleTag({ content: '.falla-toast.scrum-qa-foco, .falla-circulo.scrum-qa-foco { position: fixed !important; }' });
  await locator.evaluate((el) => el.classList.add('scrum-qa-foco'));
  await pagina.waitForTimeout(400);
  await pagina.screenshot({ path: path.join(SALIDA, `RF-09-paso-${n}.png`) });
  await locator.evaluate((el) => el.classList.remove('scrum-qa-foco'));
}

async function ingresar(contexto, usuario) {
  const p = await contexto.newPage();
  await p.goto(WEB);
  await p.getByTestId('login-usuario').fill(usuario);
  await p.getByTestId('login-password').fill(CLAVE);
  await p.getByTestId('login-ingresar').click();
  await p.getByTestId('btn-cerrar-sesion').first().waitFor({ state: 'attached' });
  return p;
}

const tarjeta = (p) => p.getByTestId('alerta-falla-critica');
const ver = (locator) => locator.waitFor({ timeout: 10000 }).then(() => true, () => false);
const dato = (informe, etiqueta) => informe.locator(`dt:text-is("${etiqueta}") + dd`);

(async () => {
  const navegador = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: process.env.PW_CHANNEL || 'chrome' },
  );
  try {
    // Las fallas que ya estaban en la base: la prueba las usa para el criterio 4 y las da por abiertas y entendidas para que no tapen la tarjeta nueva.
    const previas = await (await api(SECRETARIA, '/api/fallas-criticas/informes')).json();
    for (const f of previas) {
      await api(SECRETARIA, `/api/fallas-criticas/informes/${f.informeId}/abrir`, {});
      await api(SECRETARIA, `/api/fallas-criticas/informes/${f.informeId}/entendido`, {});
    }

    const contexto = await navegador.newContext({ ignoreHTTPSErrors: true, viewport: PANTALLA, serviceWorkers: 'block' });
    const p = await ingresar(contexto, SECRETARIA);

    console.log('Criterio 1: «Registrado» como día/mes/año hora:minutos, igual que la tarjeta');
    const alta = await api(RT, '/api/fallas-criticas/informes', { maquinaId: MAQ1, inspector: RT, cablesDesgastados: true, limitadorAnulado: false });
    ok(alta.status === 201, 'el RT informa una falla crítica (201)');
    const { informe } = await alta.json();
    const registrada = esperada(informe.registradoEn);
    ok(await ver(tarjeta(p)), 'la tarjeta del aviso aparece en la pantalla de Secretaría');
    const meta = tarjeta(p).locator('.falla-toast-meta').first();
    const enLaTarjeta = ((await meta.innerText()).match(/(\d{2}\/\d{2}\/\d{4} \d{2}:\d{2})\s*$/) || [])[1];
    ok(enLaTarjeta === registrada, `la tarjeta dice ${enLaTarjeta} y la hora de Buenos Aires de ${informe.registradoEn} es ${registrada}`);
    await foto(p, meta, 1);

    const [pagina] = await Promise.all([contexto.waitForEvent('page'), p.getByTestId('alerta-falla-ver-informe').click()]);
    await pagina.waitForLoadState();
    const enElInforme = (await dato(pagina, 'Registrado').innerText()).trim();
    ok(FORMATO.test(enElInforme), `«Registrado» del informe es día/mes/año hora:minutos (${enElInforme})`);
    ok(enElInforme === enLaTarjeta, `«Registrado» del informe (${enElInforme}) coincide con el de la tarjeta (${enLaTarjeta})`);
    ok(!ISO.test(await pagina.locator('body').innerText()), 'el informe no muestra ninguna fecha en formato técnico (2026-12-14T16:36…)');
    const utc = informe.registradoEn.slice(11, 16);
    ok(enElInforme.slice(11) !== utc, `la hora mostrada (${enElInforme.slice(11)}) no es la UTC del servidor (${utc})`);
    await foto(pagina, dato(pagina, 'Registrado'), 2);

    console.log('Criterio 4: una falla sin solucionar no muestra «Solucionada por» ni «Solucionada el»');
    const texto = await pagina.locator('body').innerText();
    ok(!texto.includes('Solucionada por') && !texto.includes('Solucionada el'), 'el informe de una falla sin solucionar no los muestra');

    console.log('Criterio 2: «Solucionada el» con el mismo formato');
    await p.bringToFront();
    await foto(p, p.getByTestId('alerta-falla-solucionar'), 3);
    await p.getByTestId('alerta-falla-solucionar').click();
    await foto(p, p.getByTestId('alerta-falla-confirmar-solucion'), 4);
    await p.getByTestId('alerta-falla-confirmar-solucion').click();
    await tarjeta(p).waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    const solucion = await (await api(SECRETARIA, `/api/fallas-criticas/informes/${informe.id}/solucionar`, {})).json();
    ok(solucion.primera === false && !!solucion.solucionadaEn, 'la falla quedó marcada como solucionada desde la tarjeta');
    await pagina.bringToFront();
    await pagina.reload();
    ok((await dato(pagina, 'Solucionada por').innerText()).trim() === SECRETARIA, '«Solucionada por» dice quién fue');
    const solucionada = (await dato(pagina, 'Solucionada el').innerText()).trim();
    ok(FORMATO.test(solucionada), `«Solucionada el» es día/mes/año hora:minutos (${solucionada})`);
    ok(solucionada === esperada(solucion.solucionadaEn), `«Solucionada el» es la hora de Buenos Aires de ${solucion.solucionadaEn} (${esperada(solucion.solucionadaEn)})`);
    ok((await dato(pagina, 'Registrado').innerText()).trim() === enLaTarjeta, '«Registrado» sigue igual después de solucionarla');
    ok(!ISO.test(await pagina.locator('body').innerText()), 'el informe solucionado tampoco muestra fechas en formato técnico');
    await foto(pagina, dato(pagina, 'Solucionada el'), 5);

    console.log('Criterio 4: las fallas que ya estaban cargadas también se ven con el formato');
    ok(true, `fallas sin solucionar que ya estaban en la base: ${previas.length}`);
    for (const f of previas) {
      const html = await (await fetch(`${API}/api/fallas-criticas/informes/${f.informeId}`)).text();
      const mostrada = (html.match(/<dt>Registrado<\/dt><dd>([^<]*)<\/dd>/) || [])[1];
      ok(mostrada === esperada(f.registradoEn), `${f.informeId}: «Registrado» ${mostrada} = hora de Buenos Aires de ${f.registradoEn}`);
      ok(!ISO.test(html.replace(/data:image[^"']*/g, '')) && !html.includes('Solucionada por'), `${f.informeId}: sin fechas técnicas y sin «Solucionada por»`);
    }
    await contexto.close();
  } catch (e) {
    console.log(`   FALLA error inesperado: ${e.message}`);
    fallas += 1;
  } finally {
    await navegador.close();
  }
  console.log(fallas === 0 ? 'Navegador: todo bien.' : `Navegador: ${fallas} verificación(es) fallaron.`);
  process.exit(fallas === 0 ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
