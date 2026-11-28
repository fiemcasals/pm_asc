// HU-11 / RF-16 — Carga: aprueba N avisos de falla crítica seguidos y comprueba que cada uno le llegó una sola vez al Firmante por el chat.
//
//   node docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-16-carga.cjs 30
//
// Necesita la API con los datos de demo de HU-04 RF-02. Arma un edificio de prueba con su terna (rt.beto, demo.firmante, ECA Demo), informa N fallas
// críticas, las aprueba con demo.secretaria y mira, con la sesión de demo.firmante, que haya exactamente N mensajes nuevos de ese edificio, cada uno
// con su enlace. Al terminar borra el edificio por la API y lo que se guardó de los avisos, los informes y el chat. Sale con error si algún aviso
// no quedó «Enviado» o si algún mensaje falta o se repite.
const { execFileSync } = require('child_process');
const API = process.env.API_URL || 'http://127.0.0.1:3050/api';
const CLAVE = 'Demo-Clave-2026';
const N = Number(process.argv[2] || 30);
const CALLE = `Calle Carga RF16 (${Date.now() % 1000000})`;
const psql = (sql) => execFileSync('docker', ['exec', 'mant-asc-db', 'psql', '-U', 'ascensores', '-d', 'ascensores', '-tAc', sql], { encoding: 'utf8' }).trim();

async function api(metodo, ruta, token, cuerpo) {
  const r = await fetch(API + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* sin cuerpo */ }
  return { status: r.status, json, texto };
}
const ingresar = async (u) => (await api('POST', '/auth/login', null, { usuario: u, password: CLAVE })).json?.accessToken;

(async () => {
  const tk = {};
  for (const u of ['demo.admin', 'rt.beto', 'demo.secretaria', 'demo.firmante']) tk[u] = await ingresar(u);
  let edificio = null;
  const informes = [];
  let fallos = 0;
  const tiempos = [];
  try {
    const e = await api('POST', '/consorcios', tk['demo.admin'], { nombre: `DEMO ${CALLE}`, direccion: `${CALLE}, CABA`, maquinas: [{ referenciaAgc: 'M1' }] });
    edificio = e.json.id;
    await api('PUT', `/consorcios/${edificio}/roles`, tk['demo.admin'], {
      rtCalle: { nombre: 'rt.beto', telefono: '11 0000-0000', email: 'rt@demo.com' },
      firmante: { nombre: 'demo.firmante', telefono: '11 0000-0001', email: 'f@demo.com' },
      eca: { nombre: 'ECA Demo', telefono: '11 0000-0002', email: 'e@demo.com' },
    });
    const maquinaId = `MAQ-${edificio}-${(await api('GET', `/consorcios/${edificio}`, tk['demo.admin'])).json.maquinas[0].id}`;
    const secId = (await api('GET', '/chat/canales', tk['demo.firmante'])).json.find((c) => c.usuario === 'demo.secretaria').id;
    const antes = (await api('GET', `/chat/mensajes?sala=${secId}`, tk['demo.firmante'])).json.filter((m) => m.contenido.includes(CALLE)).length;

    for (let i = 0; i < N; i++) {
      const inf = await api('POST', '/fallas-criticas/informes', tk['rt.beto'], { maquinaId, inspector: 'rt.beto', fallasCriticas: ['BOTON_PARE_FALLA'], observaciones: `Carga ${i + 1}` });
      if (inf.status !== 201) { fallos++; continue; }
      informes.push(inf.json.informe.id);
    }
    const lista = (await api('GET', '/avisos', tk['demo.secretaria'])).json;
    for (const id of informes) {
      const aviso = lista.find((a) => a.alertaId === id);
      const t0 = Date.now();
      const r = await api('POST', `/avisos/${aviso.id}/aprobar`, tk['demo.secretaria'], {});
      tiempos.push(Date.now() - t0);
      const chat = r.json?.envios?.find((x) => x.canal === 'chat_firmante');
      if (r.status !== 201 || r.json.estado !== 'Enviado' || !chat?.ok) fallos++;
    }
    const hilo = (await api('GET', `/chat/mensajes?sala=${secId}&limite=200`, tk['demo.firmante'])).json.filter((m) => m.contenido.includes(CALLE));
    const nuevos = hilo.length - antes;
    const unicos = new Set(hilo.map((m) => m.contenido.match(/informe-aviso\/([A-Za-z0-9_-]{43})/)?.[1])).size;
    if (nuevos !== informes.length || unicos !== informes.length) fallos++;
    tiempos.sort((a, b) => a - b);
    const prom = Math.round(tiempos.reduce((s, v) => s + v, 0) / (tiempos.length || 1));
    console.log(`CARGA ${N}: ${informes.length} avisos aprobados → ${fallos} fallidos · ${nuevos} mensajes nuevos en el chat del Firmante (${unicos} enlaces distintos) · aprobar: promedio ${prom} ms · p95 ${tiempos[Math.ceil(tiempos.length * 0.95) - 1] ?? 0} ms · máx ${tiempos[tiempos.length - 1] ?? 0} ms`);
    if (fallos) process.exitCode = 1;
  } finally {
    // La API guarda los avisos en segundo plano: se espera a que termine para no borrar antes de que escriba
    await new Promise((r) => setTimeout(r, 2000));
    if (edificio) await api('DELETE', `/consorcios/${edificio}`, tk['demo.admin']);
    if (informes.length) {
      const ids = informes.map((i) => `'${i}'`).join(',');
      psql(`select set_config('app.rol_actual','administrador',false); delete from avisos_falla where alerta_id in (${ids}); delete from whatsapp_envios where alerta_id in (${ids}); delete from informes_falla where id in (${ids})`);
    }
    psql(`select set_config('app.rol_actual','administrador',false); delete from chat_mensajes where contenido like '%${CALLE}%'`);
  }
})().catch((e) => { console.error('ERROR', e.message); process.exitCode = 1; });
