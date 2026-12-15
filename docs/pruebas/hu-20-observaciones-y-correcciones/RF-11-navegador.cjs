// HU-20 / RF-11 — Prueba con Playwright: en el celular el campo para escribir del Chat queda visible por encima de la barra inferior sin desplazar.
//
// Se puede correr desde RF-11-entrega.sh (con datos propios) o directo con:
//   node docs/pruebas/hu-20-observaciones-y-correcciones/RF-11-navegador.cjs
// Variables: WEB_URL (https://localhost:8050), BASE_URL (http://127.0.0.1:3050),
//   RT, FIRMANTE, SECRETARIA, ADMIN, ECA, CLAVE, MAQ1, CAPTURAS=1.
const path = require('path');
const fs = require('fs');
const RAIZ = path.resolve(__dirname, '../../..');
const { chromium } = require(require.resolve('playwright', { paths: [RAIZ] }));

const WEB = process.env.WEB_URL || 'https://localhost:8050';
const API = process.env.BASE_URL || 'http://127.0.0.1:3050';
const CSS = path.join(RAIZ, 'scrumDocs/resaltado-de-capturas.css');
const SALIDA = path.join(__dirname, 'imagenes');
const CAPTURAS = process.env.CAPTURAS === '1';

const RT = process.env.RT || 'demo.rt';
const FIRMANTE = process.env.FIRMANTE || 'demo.firmante';
const SECRETARIA = process.env.SECRETARIA || 'demo.secretaria';
const ADMIN = process.env.ADMIN || 'demo.admin';
const ECA = process.env.ECA || '';
const CLAVE = process.env.CLAVE || 'Demo1234!';
const MAQ1 = process.env.MAQ1 || '';

let fallas = 0;
const ok = (condicion, mensaje) => {
  console.log(`${condicion ? '   OK   ' : '   FALLA'} ${mensaje}`);
  if (!condicion) fallas += 1;
};

async function api(usuario, ruta, cuerpo) {
  const login = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, password: CLAVE }),
  });
  const { accessToken } = await login.json();
  return fetch(`${API}${ruta}`, {
    method: cuerpo ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
}

async function foto(pagina, locator, n) {
  if (!CAPTURAS) return;
  fs.mkdirSync(SALIDA, { recursive: true });
  if (fs.existsSync(CSS)) await pagina.addStyleTag({ path: CSS });
  if (locator) await locator.evaluate((el) => el.classList.add('scrum-qa-foco'));
  await pagina.waitForTimeout(300);
  await pagina.screenshot({ path: path.join(SALIDA, `RF-11-paso-${n}.png`) });
  if (locator) await locator.evaluate((el) => el.classList.remove('scrum-qa-foco'));
}

async function ingresar(navegador, usuario, viewport) {
  const contexto = await navegador.newContext({
    ignoreHTTPSErrors: true,
    viewport,
    serviceWorkers: 'block',
  });
  const p = await contexto.newPage();
  await p.goto(WEB);
  await p.getByTestId('login-usuario').fill(usuario);
  await p.getByTestId('login-password').fill(CLAVE);
  await p.getByTestId('login-ingresar').click();
  // Un RT de Calle recién creado ve primero el aviso de ubicación (Ley 25.326).
  await Promise.race([
    p.getByTestId('btn-cerrar-sesion').first().waitFor({ state: 'attached', timeout: 10000 }),
    p.getByTestId('consentimiento-aceptar').waitFor({ state: 'visible', timeout: 10000 }),
  ]);
  if (await p.getByTestId('consentimiento-aceptar').isVisible().catch(() => false)) {
    await p.getByTestId('consentimiento-aceptar').click();
    await p.getByTestId('btn-cerrar-sesion').first().waitFor({ state: 'attached', timeout: 10000 });
  }
  return p;
}

async function entenderTodas(p) {
  const btn = p.getByTestId('alerta-falla-entendido');
  for (let i = 0; i < 40 && (await btn.count()); i += 1) {
    await btn.click();
    await p.waitForTimeout(200);
  }
}

async function abrirChatYConversacion(p, viewport) {
  const tabChat = viewport.width <= 840 ? p.getByTestId('mob-tab-chat') : p.getByTestId('tab-chat');
  await tabChat.click();
  await p.waitForSelector('.chat-contenedor', { timeout: 8000 });
  await p.waitForTimeout(600);
  if (viewport.width <= 720 || (await p.locator('.chat-text-input').count()) === 0) {
    const primera = p.locator('.chat-canal-card').first();
    await primera.waitFor({ timeout: 8000 });
    await primera.click();
    await p.waitForSelector('.chat-text-input', { timeout: 8000 });
  } else {
    await p.waitForSelector('.chat-text-input', { timeout: 8000 });
  }
  await p.waitForTimeout(400);
}

async function evaluarGeometriaChat(p) {
  return p.evaluate(() => {
    const input = document.querySelector('[data-testid="chat-input-texto"]');
    const clip = document.querySelector('[data-testid="chat-btn-clip"]');
    const enviar = document.querySelector('[data-testid="chat-btn-enviar"]');
    const nav = document.querySelector('.neo-mobile-nav');
    const circulo = document.querySelector('[data-testid="alerta-falla-circulo"]');
    const toast = document.querySelector('[data-testid="alerta-falla-critica"]');

    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const hitInfo = (el) => {
      if (!el) return { visible: false, tapadoPor: 'inexistente' };
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const enVentana = r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth;
      const hit = document.elementFromPoint(x, y);
      const mismo = !!hit && (hit === el || el.contains(hit));
      const tapadoPor = mismo
        ? null
        : hit?.closest('.neo-mobile-nav')
          ? 'neo-mobile-nav'
          : hit?.closest('.falla-circulo')
            ? 'falla-circulo'
            : hit?.closest('.falla-toast')
              ? 'falla-toast'
              : hit?.className || hit?.tagName || 'fuera-de-ventana';
      return { enVentana, mismo, tapadoPor, rect: rect(el) };
    };

    const navStyle = nav ? getComputedStyle(nav) : null;
    const navVisible = !!nav && navStyle && navStyle.display !== 'none';
    const navRect = navVisible ? rect(nav) : null;
    const circuloRect = circulo ? rect(circulo) : null;

    return {
      scrollY: window.scrollY,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      navVisible,
      navRect,
      circuloRect,
      tieneToast: !!toast,
      input: hitInfo(input),
      clip: hitInfo(clip),
      enviar: hitInfo(enviar),
    };
  });
}

(async () => {
  const navegador = await chromium.launch({
    headless: true,
    channel: process.env.PW_CHANNEL || undefined,
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });

  try {
    console.log('-- Criterio 1 y 2: móvil 390x844 y 360x640, barras de 2 filas y 1 fila, sin desplazar');
    const casosMoviles = [
      { etiqueta: 'Secretaría (2 filas) 390x844', usuario: SECRETARIA, viewport: { width: 390, height: 844 }, fotoPaso: 1 },
      { etiqueta: 'Secretaría (2 filas) 360x640', usuario: SECRETARIA, viewport: { width: 360, height: 640 }, fotoPaso: null },
      { etiqueta: 'RT de calle (1 fila) 390x844', usuario: RT, viewport: { width: 390, height: 844 }, fotoPaso: null },
      { etiqueta: 'RT de calle (1 fila) 360x640', usuario: RT, viewport: { width: 360, height: 640 }, fotoPaso: 2 },
      { etiqueta: 'Firmante (1 fila) 390x844', usuario: FIRMANTE, viewport: { width: 390, height: 844 }, fotoPaso: null },
      { etiqueta: 'Tablet/ventana angosta (2 filas) 760x700', usuario: ADMIN, viewport: { width: 760, height: 700 }, fotoPaso: null },
    ];
    if (ECA) {
      casosMoviles.push({ etiqueta: 'ECA (1 fila) 390x844', usuario: ECA, viewport: { width: 390, height: 844 }, fotoPaso: null });
    }

    for (const caso of casosMoviles) {
      const p = await ingresar(navegador, caso.usuario, caso.viewport);
      await p.waitForTimeout(800);
      await entenderTodas(p);
      await abrirChatYConversacion(p, caso.viewport);
      const g = await evaluarGeometriaChat(p);

      const sobreBarra = !g.navVisible || (g.input.rect.bottom <= g.navRect.top + 1 && g.enviar.rect.bottom <= g.navRect.top + 1);
      ok(
        g.scrollY === 0 && g.input.enVentana && g.input.mismo && g.clip.mismo && g.enviar.mismo && sobreBarra,
        `${caso.etiqueta}: input/clip/Enviar visibles y clickeables encima de la barra sin desplazar (scrollY=${g.scrollY}, inputBottom=${Math.round(g.input.rect?.bottom ?? -1)}, navTop=${Math.round(g.navRect?.top ?? -1)}, tapado=${g.input.tapadoPor || g.enviar.tapadoPor || 'ninguno'})`,
      );

      if (caso.fotoPaso) {
        await foto(p, p.locator('.chat-input-seccion'), caso.fotoPaso);
      }
      await p.context().close();
    }

    console.log('-- Criterio 3: enviar un mensaje real en móvil sin desplazar y verificar scroll interno');
    {
      const vp = { width: 390, height: 844 };
      const p = await ingresar(navegador, RT, vp);
      await abrirChatYConversacion(p, vp);
      const textoPrueba = `Prueba móvil RF-11 ${Date.now()}`;
      await p.getByTestId('chat-input-texto').fill(textoPrueba);
      await p.getByTestId('chat-btn-enviar').click();
      await p.waitForTimeout(700);
      const presente = await p.locator('.chat-mensajes-area').innerText();
      const g = await evaluarGeometriaChat(p);
      ok(presente.includes(textoPrueba) && g.scrollY === 0 && g.input.mismo, 'envío real de mensaje en 390x844 sin desplazar la página');
      await p.context().close();
    }

    console.log('-- Criterio 4: con el círculo flotante de falla crítica (RF-07) y la tarjeta expandida en móvil');
    let informeCreado = null;
    if (MAQ1) {
      const r = await api(RT, '/api/fallas-criticas/informes', {
        maquinaId: MAQ1,
        inspector: RT,
        cablesDesgastados: true,
        limitadorAnulado: false,
      });
      if (r.status === 201) informeCreado = (await r.json()).informe.id;
    }

    for (const usuario of [ADMIN, FIRMANTE]) {
      const vp = { width: 390, height: 844 };
      const p = await ingresar(navegador, usuario, vp);
      await p.waitForTimeout(1200);
      await entenderTodas(p);
      await abrirChatYConversacion(p, vp);
      const gCirculo = await evaluarGeometriaChat(p);
      const tieneCirculo = !!gCirculo.circuloRect;
      if (tieneCirculo) {
        const sobreCirculo = gCirculo.enviar.rect.bottom <= gCirculo.circuloRect.top + 1;
        ok(
          gCirculo.scrollY === 0 && gCirculo.input.mismo && gCirculo.enviar.mismo && sobreCirculo,
          `${usuario} con círculo 🚨 (390x844): Enviar e input encima del círculo sin desplazar (enviarBottom=${Math.round(gCirculo.enviar.rect.bottom)}, circuloTop=${Math.round(gCirculo.circuloRect.top)})`,
        );
        if (usuario === ADMIN) {
          await foto(p, p.locator('.chat-input-seccion'), 3);
        }
        // Abrir la tarjeta expandida y verificar que ningún control queda permanentemente tapado (mismo criterio que RF-07).
        await p.getByTestId('alerta-falla-circulo').click();
        await p.waitForTimeout(400);
        const tapados = await p.evaluate(() => {
          const lista = [];
          for (const el of document.querySelectorAll('.chat-input-seccion button, .chat-input-seccion input, .neo-mobile-nav button')) {
            if (el.disabled) continue;
            const siempre = ['center', 'start', 'end'].every((block) => {
              el.scrollIntoView({ block, inline: 'center' });
              const r = el.getBoundingClientRect();
              const x = r.left + r.width / 2;
              const y = r.top + r.height / 2;
              if (!r.width || !r.height || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
              return !!document.elementFromPoint(x, y)?.closest('.falla-toast, .falla-circulo');
            });
            if (siempre) lista.push(el.getAttribute('data-testid') || el.tagName);
          }
          return lista;
        });
        ok(tapados.length === 0, `${usuario} con tarjeta expandida (390x844): ningún control del Chat ni de la barra inferior queda bloqueado (${tapados.join(', ') || '0 tapados'})`);
      } else {
        ok(gCirculo.scrollY === 0 && gCirculo.input.mismo && gCirculo.enviar.mismo, `${usuario} (sin fallas activas, 390x844): Chat visible sin desplazar`);
      }
      await p.context().close();
    }

    if (informeCreado) {
      await api(SECRETARIA, `/api/fallas-criticas/informes/${informeCreado}/solucionar`, {});
    }

    console.log('-- Criterio 5: escritorio 1366x768 sin regresiones');
    {
      const vp = { width: 1366, height: 768 };
      const p = await ingresar(navegador, SECRETARIA, vp);
      await p.waitForTimeout(800);
      await entenderTodas(p);
      await abrirChatYConversacion(p, vp);
      const g = await evaluarGeometriaChat(p);
      const paneles = await p.evaluate(() => {
        const c = document.querySelector('.chat-canales-panel')?.getBoundingClientRect();
        const v = document.querySelector('.chat-conversacion-panel')?.getBoundingClientRect();
        return { canalesVisible: !!c && c.width > 200, convVisible: !!v && v.width > 400 };
      });
      ok(
        !g.navVisible && paneles.canalesVisible && paneles.convVisible && g.input.enVentana && g.input.mismo && g.enviar.mismo,
        'escritorio 1366x768: barra móvil oculta, ambos paneles visibles, input y Enviar accesibles',
      );
      await foto(p, p.locator('.chat-input-seccion'), 4);
      await p.context().close();
    }
  } finally {
    await navegador.close();
  }

  console.log(fallas === 0 ? 'Navegador RF-11: todas las verificaciones pasaron.' : `Navegador RF-11: ${fallas} verificaciones fallaron.`);
  process.exit(fallas === 0 ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
