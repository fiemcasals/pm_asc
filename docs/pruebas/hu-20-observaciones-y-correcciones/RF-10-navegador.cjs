// HU-20 / RF-10 — Prueba con Playwright: en «Avisos a la ECA» se señalan las fallas ya solucionadas y se puede cerrar su aviso sin enviarlo.
//
// No se corre solo: lo llama RF-10-entrega.sh, que crea las cuentas y el edificio que usa y los borra.
// Variables: WEB_URL (https://localhost:8050), BASE_URL (http://127.0.0.1:3050), RT, SECRETARIA, ADMIN, FIRMANTE, ECA (usuarios), CLAVE,
// MAQ1 y MAQ2 (máquinas del edificio de prueba), DIRECCION (la del edificio); CAPTURAS=1 rehace las imágenes; PW_CHANNEL o CHROMIUM_PATH eligen el navegador.
const fs = require('fs');
const os = require('os');
const path = require('path');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));

const WEB = process.env.WEB_URL || 'https://localhost:8050';
const API = process.env.BASE_URL || 'http://127.0.0.1:3050';
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = path.join(__dirname, 'imagenes');
const CAPTURAS = process.env.CAPTURAS === '1';
const { RT, SECRETARIA, ADMIN, FIRMANTE, ECA, CLAVE, MAQ1, MAQ2 } = process.env;
const PANTALLA = { width: 1366, height: 768 };
const T = (id) => `[data-testid="${id}"]`;

let fallas = 0;
const ok = (condicion, mensaje) => {
  console.log(`${condicion ? '   OK   ' : '   FALLA'} ${mensaje}`);
  if (!condicion) fallas += 1;
};

/** La hora de Buenos Aires de un instante en UTC, calculada a mano (Argentina está en UTC-3 todo el año), aparte del código que se prueba. */
const esperada = (iso) => {
  const [d, h] = new Date(Date.parse(iso) - 3 * 3600 * 1000).toISOString().slice(0, 16).split('T');
  const [a, m, dia] = d.split('-');
  return `${dia}/${m}/${a} ${h}`;
};

const tokens = {};
async function api(usuario, metodo, ruta, cuerpo) {
  if (!tokens[usuario]) {
    const login = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: CLAVE }) });
    tokens[usuario] = (await login.json()).accessToken;
  }
  const res = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${tokens[usuario]}`, ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  });
  let json = null;
  try { json = await res.clone().json(); } catch { /* sin cuerpo JSON */ }
  return { status: res.status, json, res };
}

/** `n` es el número del Paso de la guía en el que se muestra la imagen (RF-10-paso-<n>.png). */
async function foto(pagina, locator, n) {
  if (!CAPTURAS) return;
  await pagina.addStyleTag({ path: CSS });
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await locator.evaluate((el) => el.classList.add('scrum-qa-foco'));
  await pagina.waitForTimeout(400);
  await pagina.screenshot({ path: path.join(SALIDA, `RF-10-paso-${n}.png`) });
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

(async () => {
  const navegador = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: process.env.PW_CHANNEL || 'chrome' },
  );
  try {
    // Cinco fallas del edificio de prueba, cada una con su aviso:
    //   sinSolucion  → sigue sin solucionar (control: no se señala y no se puede cerrar)
    //   tardia       → se soluciona con la bandeja abierta, para «Actualizar estados»
    //   enviada      → se aprueba y se envía, y después se soluciona
    //   cerrada      → solucionada y sin enviar: la que se cierra desde la pantalla
    //   cerradaApi   → solucionada y sin enviar: la que se cierra por la API para probar los roles
    const informar = async (maquina) => {
      const r = await api(RT, 'POST', '/api/fallas-criticas/informes', { maquinaId: maquina, inspector: RT, cablesDesgastados: true, limitadorAnulado: false });
      if (r.status !== 201) throw new Error(`no se pudo informar la falla (${r.status})`);
      return r.json.informe.id;
    };
    const f = {
      sinSolucion: await informar(MAQ1),
      tardia: await informar(MAQ2),
      enviada: await informar(MAQ1),
      cerrada: await informar(MAQ2),
      cerradaApi: await informar(MAQ1),
    };
    const avisos = async () => (await api(SECRETARIA, 'GET', '/api/avisos')).json;
    const avisoDe = async (informeId) => (await avisos()).find((a) => a.alertaId === informeId);

    console.log('Preparación: las fallas y sus avisos');
    const antes = await avisos();
    ok(Object.values(f).every((id) => antes.some((a) => a.alertaId === id && a.estado === 'Pendiente de revisión')), 'cada falla informada tiene su aviso «Pendiente de revisión»');
    const aprobacion = await api(SECRETARIA, 'POST', `/api/avisos/${(await avisoDe(f.enviada)).id}/aprobar`, {});
    ok(aprobacion.status === 201 && aprobacion.json.estado === 'Enviado', `una de ellas se aprueba y queda «Enviado» (${aprobacion.json && aprobacion.json.estado})`);
    const soluciones = {};
    for (const clave of ['enviada', 'cerrada', 'cerradaApi']) {
      const r = await api(SECRETARIA, 'POST', `/api/fallas-criticas/informes/${f[clave]}/solucionar`, {});
      soluciones[clave] = r.json;
    }
    // Las fallas sin solucionar (incluidas las que ya estaban en la base) se dan por abiertas y entendidas: así la tarjeta no tapa la bandeja.
    for (const a of await (await api(SECRETARIA, 'GET', '/api/fallas-criticas/informes')).json) {
      await api(SECRETARIA, 'POST', `/api/fallas-criticas/informes/${a.informeId}/abrir`, {});
      await api(SECRETARIA, 'POST', `/api/fallas-criticas/informes/${a.informeId}/entendido`, {});
    }

    const contexto = await navegador.newContext({ ignoreHTTPSErrors: true, viewport: PANTALLA, serviceWorkers: 'block', acceptDownloads: true });
    const p = await ingresar(contexto, SECRETARIA);
    await p.locator(T('pestana-avisos')).click();
    await p.locator(T('bandeja-avisos')).waitFor();
    const fila = (informeId) => p.locator(T('aviso'), { has: p.locator(`a[href$="/api/fallas-criticas/informes/${informeId}"]`) });
    await fila(f.cerrada).waitFor();

    console.log('Criterio 1: «Falla solucionada por <usuario> el <fecha>» en el aviso de una falla solucionada');
    const textoCerrada = (await fila(f.cerrada).locator(T('aviso-solucion')).innerText()).trim();
    const esperadaCerrada = `Falla solucionada por ${SECRETARIA} el ${esperada(soluciones.cerrada.solucionadaEn)}`;
    ok(textoCerrada === esperadaCerrada, `el aviso dice «${textoCerrada}» (esperado «${esperadaCerrada}»: hora de Buenos Aires, 24 horas)`);
    await foto(p, fila(f.cerrada).locator(T('aviso-solucion')), 2);
    ok((await fila(f.sinSolucion).locator(T('aviso-solucion')).count()) === 0, 'el aviso de una falla sin solucionar no muestra nada de eso');
    ok(!(await fila(f.sinSolucion).innerText()).includes('Falla solucionada'), 'tampoco aparece el texto «Falla solucionada» en ningún lugar de ese aviso');

    ok((await fila(f.tardia).locator(T('aviso-solucion')).count()) === 0, 'la falla que se solucionará con la bandeja abierta todavía no muestra nada');
    const tarde = await api(SECRETARIA, 'POST', `/api/fallas-criticas/informes/${f.tardia}/solucionar`, {});
    ok((await fila(f.tardia).locator(T('aviso-solucion')).count()) === 0, 'sin tocar nada la pantalla no cambia (se actualiza al abrir la pestaña o al tocar «Actualizar estados»)');
    await p.locator(T('avisos-actualizar')).click();
    await fila(f.tardia).locator(T('aviso-solucion')).waitFor({ timeout: 10000 });
    ok((await fila(f.tardia).locator(T('aviso-solucion')).innerText()).trim() === `Falla solucionada por ${SECRETARIA} el ${esperada(tarde.json.solucionadaEn)}`, '«Actualizar estados» la señala');

    console.log('Criterio 2: solucionar la falla no envía ni cierra el aviso');
    ok((await fila(f.cerrada).getAttribute('data-estado')) === 'Pendiente de revisión', 'el aviso de la falla solucionada sigue «Pendiente de revisión»');
    ok((await fila(f.cerrada).locator(T('aviso-aprobar')).innerText()).trim() === 'Aprobar y enviar', '«Aprobar y enviar» sigue disponible');
    ok((await fila(f.cerrada).locator(T('aviso-envios')).count()) === 0 && (await avisoDe(f.cerrada)).envios.length === 0, 'no salió ningún envío');

    console.log('Criterio 3: «Cerrar sin enviar» sólo en un aviso no enviado de una falla solucionada, con confirmación');
    ok((await fila(f.cerrada).locator(T('aviso-cerrar')).innerText()).trim() === 'Cerrar sin enviar', 'el aviso de la falla solucionada tiene «Cerrar sin enviar»');
    ok((await fila(f.sinSolucion).locator(T('aviso-cerrar')).count()) === 0, 'no aparece en el aviso de una falla sin solucionar');
    ok((await fila(f.enviada).getAttribute('data-estado')) === 'Enviado' && (await fila(f.enviada).locator(T('aviso-cerrar')).count()) === 0, 'no aparece en un aviso ya enviado');
    ok((await fila(f.enviada).locator(T('aviso-solucion')).count()) === 1, 'el aviso enviado sí dice que la falla se solucionó');
    await foto(p, fila(f.cerrada).locator(T('aviso-cerrar')), 4);
    await fila(f.cerrada).locator(T('aviso-cerrar')).click();
    const confirmacion = fila(f.cerrada).locator(T('aviso-cerrar-confirmacion'));
    await confirmacion.waitFor();
    const pregunta = (await confirmacion.innerText()).replace(/\s+/g, ' ');
    ok(pregunta.includes('¿Cerrar este aviso sin enviarlo? No le va a llegar a la ECA ni al Firmante y no se puede deshacer.'), 'pide confirmación: «¿Cerrar este aviso sin enviarlo? No le va a llegar a la ECA ni al Firmante…»');
    ok((await confirmacion.locator(T('aviso-cerrar-confirmar')).innerText()).trim() === 'Sí, cerrar sin enviar', 'ofrece «Sí, cerrar sin enviar»');
    await foto(p, confirmacion, 5);
    await confirmacion.locator(T('aviso-cerrar-cancelar')).click();
    ok((await confirmacion.count()) === 0, '«Cancelar» cierra la pregunta');
    ok((await fila(f.cerrada).getAttribute('data-estado')) === 'Pendiente de revisión' && (await avisoDe(f.cerrada)).estado === 'Pendiente de revisión', 'al cancelar no cambia nada: el aviso sigue pendiente, también en la API');
    ok((await fila(f.cerrada).locator(T('aviso-cerrar')).count()) === 1, 'y «Cerrar sin enviar» sigue disponible');

    console.log('Criterio 4: «Cerrado sin enviar», con quién y cuándo, ordenado después de los pendientes y de los fallidos');
    await fila(f.cerrada).locator(T('aviso-cerrar')).click();
    await fila(f.cerrada).locator(T('aviso-cerrar-confirmar')).click();
    await p.locator(`${T('aviso')}[data-estado="Cerrado sin enviar"]`, { has: p.locator(`a[href$="/api/fallas-criticas/informes/${f.cerrada}"]`) }).waitFor({ timeout: 10000 });
    const cerrado = await avisoDe(f.cerrada);
    ok(cerrado.estado === 'Cerrado sin enviar' && cerrado.cerradoPor === SECRETARIA && !!cerrado.cerradoEn, `la API lo guarda cerrado por ${cerrado.cerradoPor}`);
    const textoCierre = (await fila(f.cerrada).locator(T('aviso-cierre')).innerText()).trim();
    ok(textoCierre === `Cerrado sin enviar por ${SECRETARIA} el ${esperada(cerrado.cerradoEn)}`, `la pantalla dice «${textoCierre}» (quién y cuándo, hora de Buenos Aires)`);
    ok((await fila(f.cerrada).locator(T('aviso-estado')).innerText()).trim() === 'Cerrado sin enviar', 'el estado del aviso es «Cerrado sin enviar»');
    await foto(p, fila(f.cerrada).locator(T('aviso-cierre')), 6);
    const estados = await p.locator(T('aviso')).evaluateAll((lis) => lis.map((li) => li.getAttribute('data-estado')));
    const peso = { 'Pendiente de revisión': 0, 'Falló el envío': 1, Enviado: 2, 'Cerrado sin enviar': 3 };
    ok(estados.every((e, i) => i === 0 || peso[estados[i - 1]] <= peso[e]), `la lista queda ordenada: pendientes, fallidos, enviados y cerrados (${[...new Set(estados)].join(' → ')})`);
    ok(estados.lastIndexOf('Cerrado sin enviar') === estados.length - 1, 'el aviso cerrado queda al final de la lista');
    await p.reload();
    await p.locator(T('pestana-avisos')).click();
    await fila(f.cerrada).waitFor();
    ok((await fila(f.cerrada).getAttribute('data-estado')) === 'Cerrado sin enviar' && (await fila(f.cerrada).locator(T('aviso-cierre')).innerText()).trim() === textoCierre, 'después de recargar la página sigue cerrado, con el mismo quién y cuándo');

    console.log('Criterio 5: un aviso cerrado no ofrece enviar ni reintentar, la API lo rechaza y no sale nada');
    ok((await fila(f.cerrada).locator(T('aviso-aprobar')).count()) === 0, 'no hay «Aprobar y enviar» ni «Reintentar envío»');
    ok((await fila(f.cerrada).locator(T('aviso-reintentar-email')).count()) === 0 && (await fila(f.cerrada).locator(T('aviso-cerrar')).count()) === 0, 'no hay «Reintentar email PDF» ni «Cerrar sin enviar»');
    const aprobar = await api(SECRETARIA, 'POST', `/api/avisos/${cerrado.id}/aprobar`, {});
    ok(aprobar.status === 409, `la API rechaza aprobarlo (${aprobar.status}: ${aprobar.json && aprobar.json.message})`);
    const reintento = await api(SECRETARIA, 'POST', `/api/avisos/${cerrado.id}/reintentar-email`, {});
    ok(reintento.status === 409, `y también reintentar el correo (${reintento.status})`);
    const despues = await avisoDe(f.cerrada);
    ok(despues.envios.length === 0 && despues.aprobadoPor === null && despues.enlace === null, 'el aviso no tiene envíos, ni aprobación, ni enlace: ni la ECA ni el Firmante recibieron nada');
    const boton = fila(f.cerrada).locator(T('aviso-descargar-pdf'));
    ok((await boton.innerText()).trim() === 'Descargar PDF Legal', '«Descargar PDF Legal» sigue disponible');
    await foto(p, boton, 7);
    const [descarga] = await Promise.all([p.waitForEvent('download'), boton.click()]);
    const destino = path.join(os.tmpdir(), `rf10-${Date.now()}.pdf`);
    await descarga.saveAs(destino);
    const bytes = fs.readFileSync(destino);
    fs.unlinkSync(destino);
    ok(bytes.subarray(0, 4).toString() === '%PDF', `el PDF legal se descarga (${descarga.suggestedFilename()}, ${bytes.length} bytes)`);

    console.log('Criterio 6: sólo Secretaría y Administrador cierran un aviso');
    const idApi = (await avisoDe(f.cerradaApi)).id;
    for (const [rol, usuario] of [['RT de Calle', RT], ['Firmante', FIRMANTE], ['ECA', ECA]]) {
      const r = await api(usuario, 'POST', `/api/avisos/${idApi}/cerrar`, {});
      ok(r.status === 403, `${rol}: 403 al intentar cerrarlo (${r.status})`);
    }
    const sinSesion = await fetch(`${API}/api/avisos/${idApi}/cerrar`, { method: 'POST' });
    ok(sinSesion.status === 401, `sin sesión: 401 (${sinSesion.status})`);
    ok((await avisoDe(f.cerradaApi)).estado === 'Pendiente de revisión', 'después de esos intentos el aviso sigue pendiente');
    const porAdmin = await api(ADMIN, 'POST', `/api/avisos/${idApi}/cerrar`, {});
    ok(porAdmin.status === 201 && porAdmin.json.estado === 'Cerrado sin enviar' && porAdmin.json.cerradoPor === ADMIN, `el Administrador sí: queda «Cerrado sin enviar» por ${ADMIN}`);
    const otraVez = await api(SECRETARIA, 'POST', `/api/avisos/${idApi}/cerrar`, {});
    ok(otraVez.status === 201 && otraVez.json.cerradoPor === ADMIN && otraVez.json.cerradoEn === porAdmin.json.cerradoEn, 'cerrarlo de nuevo devuelve el primer cierre, sin cambiar quién ni cuándo');
    const sinSolucionar = await api(SECRETARIA, 'POST', `/api/avisos/${(await avisoDe(f.sinSolucion)).id}/cerrar`, {});
    ok(sinSolucionar.status === 409, `cerrar el aviso de una falla sin solucionar da 409 (${sinSolucionar.status})`);
    const yaEnviado = await api(SECRETARIA, 'POST', `/api/avisos/${(await avisoDe(f.enviada)).id}/cerrar`, {});
    ok(yaEnviado.status === 409, `cerrar un aviso ya enviado da 409 (${yaEnviado.status})`);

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
