// HU-11 / RF-20 — Recorrido por la API real: el aviso aprobado también le llega a la ECA por un mensaje privado del chat.
//
//   node docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-20-recorrido.cjs
//
// Necesita la API levantada (API_URL, por defecto http://127.0.0.1:3050/api), `npm run db:up` y los datos de demo de HU-04 RF-02 (demo.admin, demo.secretaria,
// demo.firmante, demo.eca —la ECA «ECA Demo»— y rt.beto, clave Demo-Clave-2026). Arma dos edificios de prueba con su terna —uno de «ECA Demo» y otro de una
// ECA temporal que todavía no tiene usuarios— y una ECA temporal de otra empresa, informa una falla crítica en cada uno, aprueba los avisos y mira, con la
// sesión de cada uno, qué le llegó. Al terminar borra todo (edificios, informes, avisos, mensajes y usuarios temporales). Imprime una línea «OK» por cada
// comprobación y sale con error si alguna falla.
const { execFileSync } = require('child_process');
const API = process.env.API_URL || 'http://127.0.0.1:3050/api';
const CLAVE = 'Demo-Clave-2026';
const SUF = String(Date.now() % 1000000);
const MARCA = `Calle RF20 ${SUF}`;
const SIN_USUARIOS = `ECA RF20 sin usuarios ${SUF}`;
const OTRA = `rf20.otra-eca.${SUF}`;
const NUEVA = `rf20.eca-nueva.${SUF}`;
const psql = (sql) => execFileSync('docker', ['exec', 'mant-asc-db', 'psql', '-U', 'ascensores', '-d', 'ascensores', '-tAc', sql], { encoding: 'utf8' }).trim();

let fallas = 0;
const comprobar = (condicion, texto, detalle = '') => {
  if (condicion) return console.log(`OK  ${texto}`);
  fallas++;
  console.log(`MAL ${texto}${detalle ? ` — ${detalle}` : ''}`);
};

async function api(metodo, ruta, token, cuerpo) {
  const r = await fetch(API + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* sin cuerpo */ }
  return { status: r.status, json, texto };
}
const ingresar = async (usuario) => {
  const r = await api('POST', '/auth/login', null, { usuario, password: CLAVE });
  if (!r.json?.accessToken) throw new Error(`no se pudo ingresar como ${usuario}: ${r.status} ${r.texto}`);
  return { token: r.json.accessToken, id: r.json.usuario.id };
};

(async () => {
  const s = {};
  const edificios = [];
  const informes = [];
  const creados = [];
  try {
    for (const u of ['demo.admin', 'demo.secretaria', 'demo.firmante', 'demo.eca', 'rt.beto']) s[u] = await ingresar(u);
    const alta = async (usuario, nombre, eca) => {
      const r = await api('POST', '/usuarios', s['demo.admin'].token, { usuario, nombre, rol: 'eca', password: CLAVE, eca });
      if (r.status !== 201) throw new Error(`no se pudo crear ${usuario}: ${r.status} ${r.texto}`);
      creados.push(usuario);
    };
    await alta(OTRA, `Operador de otra ECA ${SUF}`, 'ECA Otra');
    s.otra = await ingresar(OTRA);

    // Un edificio de «ECA Demo» y otro de una ECA que todavía no tiene usuarios, cada uno con su terna (el Técnico rt.beto y el Firmante demo.firmante)
    const edificio = async (nombre, eca) => {
      const c = await api('POST', '/consorcios', s['demo.admin'].token, { nombre, direccion: `${nombre}, CABA`, maquinas: [{ referenciaAgc: 'M1' }] });
      if (c.status !== 201) throw new Error(`no se pudo crear el edificio ${nombre}: ${c.status} ${c.texto}`);
      edificios.push(c.json.id);
      await api('PUT', `/consorcios/${c.json.id}/roles`, s['demo.admin'].token, {
        rtCalle: { nombre: 'rt.beto', telefono: '11 0000-0000', email: 'rt@demo.com' },
        firmante: { nombre: 'demo.firmante', telefono: '11 0000-0001', email: 'f@demo.com' },
        eca: { nombre: eca, telefono: '11 0000-0002', email: 'e@demo.com' },
      });
      const maquina = (await api('GET', `/consorcios/${c.json.id}`, s['demo.admin'].token)).json.maquinas[0].id;
      return `MAQ-${c.json.id}-${maquina}`;
    };
    const maquinaDemo = await edificio(`${MARCA} A`, 'ECA Demo');
    const maquinaSin = await edificio(`${MARCA} B`, SIN_USUARIOS);
    const informar = async (maquinaId, texto) => {
      const r = await api('POST', '/fallas-criticas/informes', s['rt.beto'].token, { maquinaId, inspector: 'rt.beto', fallasCriticas: ['BOTON_PARE_FALLA'], observaciones: texto });
      if (r.status !== 201) throw new Error(`no se pudo informar la falla: ${r.status} ${r.texto}`);
      informes.push(r.json.informe.id);
      return r.json.informe.id;
    };
    const aviso = async (alertaId) => (await api('GET', '/avisos', s['demo.secretaria'].token)).json.find((a) => a.alertaId === alertaId);
    const aprobar = (alertaId, quien = 'demo.secretaria') => api('POST', `/avisos/${alertaId}/aprobar`, s[quien].token, {});
    const hiloDe = async (quien, con) => (await api('GET', `/chat/mensajes?sala=${con.id}`, quien.token)).json;
    const sinLeer = async (quien) => (await api('GET', '/chat/no-leidos', quien.token)).json.total;

    console.log('1. Criterio 1: la ECA del edificio recibe el aviso por el chat');
    const informe1 = await informar(maquinaDemo, `Pulsador trabado ${SUF}`);
    const ecaAntes = await sinLeer(s['demo.eca']);
    const firmanteAntes = await sinLeer(s['demo.firmante']);
    const ap1 = await aprobar(informe1);
    comprobar(ap1.status === 201 && ap1.json.estado === 'Enviado', 'la Secretaría aprueba el aviso → «Enviado»', ap1.texto.slice(0, 160));
    comprobar(JSON.stringify(ap1.json.envios.map((e) => e.canal)) === JSON.stringify(['chat_firmante', 'chat_eca', 'email_eca']), `envíos: ${ap1.json.envios.map((e) => `${e.canal}:${e.ok ? 'ok' : 'no'}`).join(', ')}`);
    const envioEca = ap1.json.envios.find((e) => e.canal === 'chat_eca');
    const mensaje = (await hiloDe(s['demo.eca'], s['demo.secretaria'])).find((m) => m.id === envioEca?.mensajeChatId);
    comprobar(!!mensaje && mensaje.emisorUsuario === 'demo.secretaria', 'demo.eca lo lee en su chat con su propia sesión, en un privado de la Secretaría (quien aprobó)');
    comprobar(!!mensaje && /M1/.test(mensaje.maquinaRef ?? '') && (mensaje.edificioNombre ?? '').includes(MARCA), `con la etiqueta del edificio y del equipo: «${mensaje?.edificioNombre} · ${mensaje?.maquinaRef}»`);
    comprobar(!!mensaje && /PARE|Pare/i.test(mensaje.contenido) && /api\/informe-aviso\/[A-Za-z0-9_-]{43}/.test(mensaje.contenido), 'con el detalle de la falla y el enlace al informe');
    comprobar((await sinLeer(s['demo.eca'])) === ecaAntes + 1, 'a demo.eca le suma un mensaje sin leer');
    comprobar((await sinLeer(s['demo.firmante'])) === firmanteAntes + 1, 'y el Firmante también recibió el suyo (RF-16 no cambia)');
    const enlace = mensaje?.contenido.match(/https?:\/\/\S+\/api\/informe-aviso\/[A-Za-z0-9_-]{43}/)?.[0];
    // el enlace apunta a la dirección pública de la aplicación (APP_URL): se abre la misma ruta en la API que se está probando
    const abierto = enlace ? await fetch(API + new URL(enlace).pathname.replace(/^\/api/, '')) : null;
    const textoInforme = abierto ? await abierto.text() : '';
    comprobar(abierto?.status === 200 && textoInforme.includes('Falla crítica reportada') && textoInforme.includes(`Pulsador trabado ${SUF}`), 'criterio 4: la ECA abre el enlace sin contraseña y ve el informe');
    comprobar(Math.abs(Date.parse(ap1.json.enlaceVenceEn) - Date.parse(ap1.json.aprobadoEn) - 7 * 24 * 3600 * 1000) < 5000, 'y el enlace vence a los 7 días del envío (el mismo que el del Firmante)');
    const deOtra = await hiloDe(s.otra, s['demo.secretaria']);
    comprobar(Array.isArray(deOtra) && !deOtra.some((m) => m.id === envioEca?.mensajeChatId) && (await sinLeer(s.otra)) === 0, 'otra ECA (de otra empresa) no recibe nada');
    const ap1b = await aprobar(informe1);
    comprobar(ap1b.status === 409, 'un aviso ya enviado no se aprueba de nuevo (409) y no se manda nada más');
    comprobar((await sinLeer(s['demo.eca'])) === ecaAntes + 1, 'y a la ECA no le llega un segundo mensaje');

    console.log('2. Criterio 2: la ECA no tiene usuario en el chat');
    const informe2 = await informar(maquinaSin, `Cabina trabada ${SUF}`);
    const firmanteAntes2 = await sinLeer(s['demo.firmante']);
    const falla = await aprobar(informe2);
    const envioFalla = falla.json.envios.find((e) => e.canal === 'chat_eca');
    comprobar(falla.json.estado === 'Falló el envío', 'el aviso queda «Falló el envío»');
    comprobar(envioFalla && envioFalla.ok === false && envioFalla.motivo === 'La ECA no tiene usuario en el chat.', `con el motivo escrito: «${envioFalla?.motivo}»`);
    comprobar(falla.json.envios.find((e) => e.canal === 'chat_firmante')?.ok === true && (await sinLeer(s['demo.firmante'])) === firmanteAntes2 + 1, 'el Firmante lo recibió igual');
    comprobar(!!falla.json.constanciaEmailLegal, 'el correo con el PDF legal salió igual (queda su constancia)');
    comprobar(falla.json.aprobadoPor === 'demo.secretaria' && (await aviso(informe2)).estado === 'Falló el envío', 'el aviso no se pierde: queda aprobado y «Falló el envío» en la bandeja');

    console.log('3. Criterio 3: al corregirlo, la Secretaría reintenta y sale solo lo que faltaba');
    await alta(NUEVA, `Operadora nueva ${SUF}`, SIN_USUARIOS);
    s.nueva = await ingresar(NUEVA);
    const reintento = await aprobar(informe2, 'demo.admin');
    comprobar(reintento.status === 201 && reintento.json.estado === 'Enviado', 'el Administrador reintenta → «Enviado»', reintento.texto.slice(0, 160));
    const mensajesNueva = (await hiloDe(s.nueva, s['demo.admin'])).filter((m) => m.contenido.includes(MARCA));
    comprobar(mensajesNueva.length === 1, 'la ECA nueva recibe un solo mensaje, a nombre de quien reintentó');
    comprobar((await sinLeer(s['demo.firmante'])) === firmanteAntes2 + 1, 'el Firmante no recibe otro (el suyo no se repitió)');
    // Sin SMTP configurado (el caso de la base de demo) el correo «no sale» y queda «no_configurado»: no es un envío que se repita, pero se vuelve a registrar
    comprobar(reintento.json.envios.filter((e) => e.canal === 'chat_firmante').length === 1 && reintento.json.envios.filter((e) => e.canal === 'email_eca' && e.ok).length <= 1, 'el mensaje al Firmante no se repite y ningún correo que ya salió se manda de nuevo');
    comprobar(reintento.json.aprobadoPor === 'demo.secretaria', 'la primera aprobación se conserva');
  } finally {
    try {
      if (informes.length) {
        const ids = informes.map((i) => `'${i}'`).join(',');
        psql(`select set_config('app.rol_actual','administrador',false); delete from avisos_falla where alerta_id in (${ids}); delete from whatsapp_envios where alerta_id in (${ids}); delete from informes_falla where id in (${ids})`);
      }
      const lista = creados.map((u) => `'${u}'`).join(',');
      psql(`select set_config('app.rol_actual','administrador',false); delete from chat_lecturas where leido_id in (select id from chat_mensajes where contenido like '%${MARCA}%'); delete from chat_mensajes where contenido like '%${MARCA}%'${lista ? `; delete from usuarios where usuario in (${lista})` : ''}`);
      for (const id of edificios) await api('DELETE', `/consorcios/${id}`, s['demo.admin']?.token);
    } catch (e) { console.error('No se pudo limpiar:', e.message); fallas++; }
    console.log(`\nResultado: ${fallas === 0 ? 'todas las comprobaciones bien' : fallas + ' comprobación(es) mal'}`);
    if (fallas) process.exitCode = 1;
  }
})().catch((e) => { console.error('ERROR', e.message); process.exitCode = 1; });
