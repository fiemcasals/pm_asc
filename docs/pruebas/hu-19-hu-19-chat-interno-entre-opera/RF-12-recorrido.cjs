// HU-19 / RF-12 — Recorrido por la API real: la ECA entra al chat solo en privado.
//
//   node docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-12-recorrido.cjs
//
// Necesita la API levantada (API_URL, por defecto http://127.0.0.1:3050/api), `npm run db:up` y los datos de demo de HU-04 RF-02: la ECA «ECA Demo»
// (demo.eca) tiene edificios con los Técnicos rt.ana y rt.beto y el Firmante demo.firmante; la «ECA Otra» tiene uno con rt.carla. Crea un usuario ECA
// temporal de la «ECA Otra» para ver el aislamiento entre dos empresas y lo borra al terminar, junto con los mensajes que se escribieron.
// Imprime una línea «OK» por cada comprobación y sale con error si alguna falla.
const { execFileSync } = require('child_process');
const API = process.env.API_URL || 'http://127.0.0.1:3050/api';
const CLAVE = 'Demo-Clave-2026';
const MARCA = `RF12-${Date.now() % 1000000}`;
const TEMPORAL = `rf12.otra-eca.${Date.now() % 1000000}`;
const FOTO = 'data:image/png;base64,iVBORw0KGgo=';
const psql = (sql) => execFileSync('docker', ['exec', 'mant-asc-db', 'psql', '-U', 'ascensores', '-d', 'ascensores', '-tAc', sql], { encoding: 'utf8' }).trim();

let fallas = 0;
const ok = (texto) => console.log(`OK  ${texto}`);
const comprobar = (condicion, texto, detalle = '') => {
  if (condicion) return ok(texto);
  fallas++;
  console.log(`MAL ${texto}${detalle ? ` — ${detalle}` : ''}`);
};

async function api(metodo, ruta, token, cuerpo, crudo = false) {
  const r = await fetch(API + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (crudo) return { status: r.status, tipo: r.headers.get('content-type'), bytes: Buffer.from(await r.arrayBuffer()).length };
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* sin cuerpo */ }
  return { status: r.status, json, texto };
}
const ingresar = async (usuario, password = CLAVE) => {
  const r = await api('POST', '/auth/login', null, { usuario, password });
  if (!r.json?.accessToken) throw new Error(`no se pudo ingresar como ${usuario}: ${r.status} ${r.texto}`);
  return { token: r.json.accessToken, id: r.json.usuario.id };
};
const usuariosDe = async (quien) => {
  const canales = (await api('GET', '/chat/canales', quien.token)).json;
  return { canales, usuarios: canales.filter((c) => c.tipo === 'directo').map((c) => c.usuario).sort() };
};

(async () => {
  const s = {};
  let temporalCreado = false;
  try {
    for (const u of ['demo.admin', 'demo.secretaria', 'demo.firmante', 'rt.ana', 'rt.beto', 'rt.carla', 'demo.eca']) s[u] = await ingresar(u);
    const alta = await api('POST', '/usuarios', s['demo.admin'].token, { usuario: TEMPORAL, nombre: 'ECA Otra (prueba RF-12)', rol: 'eca', password: CLAVE, eca: 'ECA Otra' });
    if (alta.status !== 201) throw new Error(`no se pudo crear la ECA temporal: ${alta.status} ${alta.texto}`);
    temporalCreado = true;
    s.otra = await ingresar(TEMPORAL);

    console.log('1. Con quién habla cada ECA (criterio 1)');
    const deDemo = await usuariosDe(s['demo.eca']);
    comprobar(['demo.admin', 'demo.firmante', 'demo.secretaria', 'rt.ana', 'rt.beto'].every((u) => deDemo.usuarios.includes(u)), 'demo.eca (ECA Demo) tiene a la Secretaría, al Administrador, al Firmante y a los Técnicos de sus edificios: ' + deDemo.usuarios.join(', '));
    comprobar(!deDemo.usuarios.some((u) => ['rt.carla', 'rt.diego', TEMPORAL].includes(u)), 'y a nadie más: ni rt.carla ni rt.diego (otros edificios o ninguno) ni la otra ECA');
    comprobar(!deDemo.canales.some((c) => c.tipo === 'global' || c.id === 'global'), 'su lista no trae el grupo general');
    const deOtra = await usuariosDe(s.otra);
    comprobar(deOtra.usuarios.includes('rt.carla') && !deOtra.usuarios.some((u) => ['rt.ana', 'rt.beto', 'demo.firmante', 'demo.eca'].includes(u)), 'la ECA Otra tiene al Técnico de su edificio (rt.carla) y a nadie de la ECA Demo: ' + deOtra.usuarios.join(', '));

    console.log('2. El grupo general no es de la ECA (criterio 2)');
    const antesGrupo = await api('POST', '/chat/mensajes', s['rt.ana'].token, { tipoSala: 'global', contenido: `${MARCA} solo para el equipo interno` });
    comprobar(antesGrupo.status === 201, 'el equipo interno escribe en el grupo (rt.ana)');
    comprobar((await api('GET', '/chat/mensajes?sala=global', s['demo.eca'].token)).status === 403, 'demo.eca pide el hilo del grupo → 403');
    comprobar((await api('GET', '/chat/mensajes', s['demo.eca'].token)).status === 403, 'demo.eca pide el hilo sin decir cuál → 403 (por defecto sería el grupo)');
    comprobar((await api('POST', '/chat/mensajes', s['demo.eca'].token, { tipoSala: 'global', contenido: `${MARCA} no debería entrar` })).status === 403, 'demo.eca escribe en el grupo → 403');
    const resumenEca = (await api('GET', '/chat/no-leidos', s['demo.eca'].token)).json;
    comprobar(!JSON.stringify(resumenEca).includes(MARCA), 'lo que se escribió en el grupo no le llega a demo.eca ni como aviso');
    comprobar((await api('GET', '/chat/mensajes?sala=global', s['demo.firmante'].token)).json.some((m) => m.contenido.includes(MARCA)), 'y el Firmante sí lo ve en el grupo');

    console.log('3. La conversación privada anda en los dos sentidos (criterio 3)');
    const firmanteAntes = (await api('GET', '/chat/no-leidos', s['demo.firmante'].token)).json.total;
    const ida = await api('POST', '/chat/mensajes', s['demo.eca'].token, { tipoSala: 'directo', destinatarioId: s['demo.firmante'].id, contenido: `${MARCA} Hay un ascensor parado: https://ejemplo.test/informe/12`, adjuntoUrl: FOTO });
    comprobar(ida.status === 201 && ida.json.adjuntoUrl === `/api/chat/mensajes/${ida.json.id}/foto`, 'demo.eca le escribe a demo.firmante con texto, enlace y foto → 201, la foto va por ruta aparte');
    comprobar((await api('GET', '/chat/no-leidos', s['demo.firmante'].token)).json.total === firmanteAntes + 1, 'al Firmante le suma un mensaje sin leer');
    const hiloFirmante = (await api('GET', `/chat/mensajes?sala=${s['demo.eca'].id}`, s['demo.firmante'].token)).json;
    comprobar(hiloFirmante.some((m) => m.id === ida.json.id), 'el Firmante lo lee en su conversación con la ECA');
    const vuelta = await api('POST', '/chat/mensajes', s['demo.firmante'].token, { tipoSala: 'directo', destinatarioId: s['demo.eca'].id, contenido: `${MARCA} Recibido, gracias` });
    comprobar(vuelta.status === 201, 'el Firmante le responde → 201');
    const hiloEca = (await api('GET', `/chat/mensajes?sala=${s['demo.firmante'].id}`, s['demo.eca'].token)).json;
    comprobar(hiloEca.some((m) => m.id === ida.json.id) && hiloEca.some((m) => m.id === vuelta.json.id), 'la ECA ve los dos mensajes de la conversación');
    const aviso = (await api('GET', '/chat/no-leidos', s['demo.eca'].token)).json;
    comprobar(aviso.conversaciones.some((c) => c.sala === s['demo.firmante'].id && c.ultimoMensaje.id === vuelta.json.id), 'a la ECA le llega el aviso de la respuesta, igual que a los demás');
    const lectura = await api('POST', '/chat/lecturas', s['demo.eca'].token, { sala: s['demo.firmante'].id, hasta: vuelta.json.id });
    comprobar(lectura.status === 200 && lectura.json.noLeidos === 0, 'la ECA marca la conversación como leída');

    const aOtraEca = await api('POST', '/chat/mensajes', s['demo.eca'].token, { tipoSala: 'directo', destinatarioId: s.otra.id, contenido: `${MARCA} hola` });
    const aTecnicoAjeno = await api('POST', '/chat/mensajes', s['demo.eca'].token, { tipoSala: 'directo', destinatarioId: s['rt.carla'].id, contenido: `${MARCA} hola` });
    comprobar(aOtraEca.status === 400 && /no es un contacto del chat/.test(aOtraEca.texto), 'escribirle a otra ECA → 400 «no es un contacto del chat»');
    comprobar(aTecnicoAjeno.status === 400, 'escribirle a un Técnico de un edificio que no es suyo (rt.carla) → 400');
    const filas = psql(`select count(*) from chat_mensajes where contenido like '%${MARCA} hola%'`);
    comprobar(filas === '0', 'y no se guardó nada de esos dos intentos');

    console.log('4. Los demás ven a la ECA de sus edificios (criterio 4)');
    const ana = await usuariosDe(s['rt.ana']);
    comprobar(ana.usuarios.includes('demo.eca') && !ana.usuarios.includes(TEMPORAL), 'rt.ana ve a demo.eca (su ECA) y no a la ECA Otra');
    const carla = await usuariosDe(s['rt.carla']);
    comprobar(carla.usuarios.includes(TEMPORAL) && !carla.usuarios.includes('demo.eca'), 'rt.carla ve a la ECA Otra (la de su edificio) y no a demo.eca');
    for (const u of ['demo.secretaria', 'demo.admin']) {
      const lista = (await usuariosDe(s[u])).usuarios;
      comprobar(lista.includes('demo.eca') && lista.includes(TEMPORAL), `${u} ve a las dos ECA`);
    }
    comprobar((await api('POST', '/chat/mensajes', s['rt.ana'].token, { tipoSala: 'directo', destinatarioId: s['demo.eca'].id, contenido: `${MARCA} ¿cuándo pasan?` })).status === 201, 'rt.ana le escribe a demo.eca → 201');
    comprobar((await api('POST', '/chat/mensajes', s['rt.ana'].token, { tipoSala: 'directo', destinatarioId: s.otra.id, contenido: `${MARCA} no es mi ECA` })).status === 400, 'rt.ana le escribe a la ECA Otra → 400');
    comprobar((await api('POST', '/chat/mensajes', s['demo.secretaria'].token, { tipoSala: 'directo', destinatarioId: s.otra.id, contenido: `${MARCA} un aviso` })).status === 201, 'la Secretaría le escribe a cualquier ECA → 201');

    console.log('5. La foto del privado (criterio 5)');
    for (const u of ['demo.eca', 'demo.firmante']) {
      const f = await api('GET', ida.json.adjuntoUrl.replace(/^\/api/, ''), s[u].token, null, true);
      comprobar(f.status === 200 && /image\/png/.test(f.tipo), `${u} (participante) recibe la imagen → 200 image/png`);
    }
    for (const u of ['otra', 'rt.beto', 'rt.carla', 'demo.secretaria']) {
      comprobar((await api('GET', ida.json.adjuntoUrl.replace(/^\/api/, ''), s[u].token, null, true)).status === 404, `${u} (tercero) pide la foto → 404`);
    }
    comprobar((await api('GET', ida.json.adjuntoUrl.replace(/^\/api/, ''), null, null, true)).status === 401, 'sin sesión → 401');
  } finally {
    const ids = Object.values(s).map((x) => `'${x.id}'`).join(',');
    if (ids) {
      psql(`select set_config('app.rol_actual','administrador',false); delete from chat_lecturas where leido_id in (select id from chat_mensajes where contenido like '%${MARCA}%'); delete from chat_mensajes where contenido like '%${MARCA}%'`);
    }
    if (temporalCreado) psql(`select set_config('app.rol_actual','administrador',false); delete from usuarios where usuario = '${TEMPORAL}'`);
    console.log(`\nResultado: ${fallas === 0 ? 'todas las comprobaciones bien' : fallas + ' comprobación(es) mal'}`);
    if (fallas) process.exitCode = 1;
  }
})().catch((e) => { console.error('ERROR', e.message); process.exitCode = 1; });
