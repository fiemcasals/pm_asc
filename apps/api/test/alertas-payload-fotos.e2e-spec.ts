import { INestApplication } from '@nestjs/common';
import bcryptjs from 'bcryptjs';
import request from 'supertest';
import { Rol } from '../src/auth/auth.types';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { ParadasService } from '../src/paradas/paradas.service';
import { AvisosService } from '../src/avisos/avisos.service';
import { FirmanteService } from '../src/firmante/firmante.service';
import { createTestApp } from './create-test-app';

// HU-10 RF-09 por HTTP (REQ-1795876195799):
// 1. Las alertas dejan de llevar la foto adentro (GET /api/eca/alertas, GET /api/eca/maquinas, GET /api/firmante/maquinas < 10 KB con 5 fotos de 500 KB)
// 2. Portal ECA: la cabina trabada se pide por ruta con sesión
// 3. Remito de una alerta (JSON y HTML): muestra la foto como siempre
// 4. Aviso de falla aprobado por Secretaría: el enlace público sin sesión muestra la foto por GET /api/informe-aviso/:token/foto (vence a 7 días: 410; inexistente: 404)
// 5. Backoffice visit detail: muestra la cabina trabada por ruta con sesión

jest.setTimeout(60_000);

const PASSWORD = 'Clave-Segura-2026';
const BYTES_500K = Buffer.alloc(500 * 1024, 75); // 500 KB
const FOTO_500K = `data:image/jpeg;base64,${BYTES_500K.toString('base64')}`;
const DIA_MS = 24 * 60 * 60 * 1000;

describe('HU-10 RF-09: Optimización de payload de alertas y fotos por ruta', () => {
  let app: INestApplication;
  let tokens: Record<string, string>;
  let paradasService: ParadasService;
  let avisosService: AvisosService;
  let firmanteService: FirmanteService;

  beforeAll(async () => {
    const usuarios = new InMemoryUsuariosRepository();
    const hash = await bcryptjs.hash(PASSWORD, 4);

    const cuentas: [string, Rol, string | null][] = [
      ['rt1', 'rt_calle', null],
      ['secretaria', 'secretaria', null],
      ['gonza', 'firmante', null],
      ['eca_porteña', 'eca', 'Conservación Porteña S.R.L.'],
      ['eca_maicon', 'eca', 'MAICON Mantenimiento'],
    ];
    for (const [usuario, rol, eca] of cuentas) {
      await usuarios.crear({ usuario, nombre: usuario, rol, passwordHash: hash, eca });
    }

    ({ app } = await createTestApp({ NODE_ENV: 'development' }, undefined, undefined, undefined, { usuarios }));
    paradasService = app.get(ParadasService);
    avisosService = app.get(AvisosService);
    firmanteService = app.get(FirmanteService);

    tokens = {};
    for (const [u] of cuentas) {
      const res = await request(app.getHttpServer()).post('/api/auth/login').send({ usuario: u, password: PASSWORD });
      tokens[u] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    jest.useRealTimers();
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = (u: string) => ({ Authorization: `Bearer ${tokens[u]}` });

  it('Criterio 1: Con 5 alertas con foto de 500 KB cada una, GET /api/eca/alertas, /api/eca/maquinas y /api/firmante/maquinas devuelven fotoRuta, ninguna imagen adentro y pesan menos de 10 KB', async () => {
    const maquinas = firmanteService.getMaquinas().slice(0, 5);
    expect(maquinas.length).toBeGreaterThanOrEqual(5);

    // Cargar 5 paradas con foto de 500 KB cada una
    for (const m of maquinas) {
      await http()
        .post('/api/paradas')
        .set(auth('rt1'))
        .send({
          maquinaId: m.id,
          estado: 'Fuera de Servicio',
          causa: `Falla crítica en equipo ${m.codigoAGC}`,
          fotos: [FOTO_500K],
        })
        .expect(201);
    }

    // 1. GET /api/eca/alertas
    const resAlertas = await http()
      .get('/api/eca/alertas')
      .set(auth('eca_porteña'))
      .expect(200);

    const payloadAlertasSize = Buffer.byteLength(resAlertas.text, 'utf8');
    expect(payloadAlertasSize).toBeLessThan(10 * 1024); // Menos de 10 KB
    expect(resAlertas.text).not.toContain('base64');
    expect(resAlertas.body.alertas.length).toBeGreaterThanOrEqual(1);
    for (const a of resAlertas.body.alertas) {
      if (a.alerta.fotoRuta) {
        expect(a.alerta.fotografiaCabinaTrabada).toBeNull();
        expect(a.alerta.fotoRuta).toMatch(/^\/api\/paradas\/PAR-[A-Za-z0-9_-]+\/foto$/);
      }
    }

    // 2. GET /api/eca/maquinas
    const resMaquinasEca = await http()
      .get('/api/eca/maquinas')
      .set(auth('eca_porteña'))
      .expect(200);

    const payloadMaquinasEcaSize = Buffer.byteLength(resMaquinasEca.text, 'utf8');
    expect(payloadMaquinasEcaSize).toBeLessThan(10 * 1024); // Menos de 10 KB
    expect(JSON.stringify(resMaquinasEca.body.map((m: any) => m.alertaCritica))).not.toContain('base64');

    // 3. GET /api/firmante/maquinas
    const resMaquinasFirmante = await http()
      .get('/api/firmante/maquinas')
      .set(auth('gonza'))
      .expect(200);

    const payloadFirmanteSize = Buffer.byteLength(resMaquinasFirmante.text, 'utf8');
    expect(payloadFirmanteSize).toBeLessThan(10 * 1024); // Menos de 10 KB
    expect(JSON.stringify(resMaquinasFirmante.body.map((m: any) => m.alertaCritica))).not.toContain('base64');
  });

  it('Criterio 2: En Portal ECA la foto de la cabina se pide por ruta con sesión', async () => {
    const alertas = (await http().get('/api/eca/alertas').set(auth('eca_porteña')).expect(200)).body.alertas;
    const conRuta = alertas.find((a: { alerta: { fotoRuta?: string } }) => a.alerta.fotoRuta);
    expect(conRuta).toBeDefined();

    const ruta = conRuta.alerta.fotoRuta;
    const resFoto = await http().get(ruta).set(auth('eca_porteña')).expect(200);
    expect(resFoto.headers['content-type']).toBe('image/jpeg');
    expect(Buffer.compare(resFoto.body as Buffer, BYTES_500K)).toBe(0);

    // Sin sesión da 401
    await http().get(ruta).expect(401);
  });

  it('Criterio 3: Remito de una alerta (JSON y HTML): muestra la foto de la falla como siempre', async () => {
    const alertas = (await http().get('/api/eca/alertas').set(auth('eca_porteña')).expect(200)).body.alertas;
    const alerta = alertas[0].alerta;

    // Remito JSON
    const resJson = await http()
      .get(`/api/eca/remito/${alerta.id}`)
      .set(auth('eca_porteña'))
      .expect(200);

    expect(resJson.body.alertaId).toBe(alerta.id);
    expect(resJson.body.fotografiaCabinaTrabada).toBe(FOTO_500K);

    // Remito HTML
    const resHtml = await http()
      .get(`/api/eca/remito/${alerta.id}/informe`)
      .expect(200);

    expect(resHtml.headers['content-type']).toMatch(/text\/html/);
    expect(resHtml.text).toContain('<img src="data:image/jpeg;base64,');
    expect(resHtml.text).toContain('Registro fotográfico de inspección técnica');
  });

  it('Criterio 4: Aviso de falla crítica aprobado por Secretaría sirve la foto por /api/informe-aviso/:token/foto sin sesión mientras sea válido (410 a los 7 días, 404 inexistente)', async () => {
    const maquina = firmanteService.getMaquinas().find((m) => m.alertaCritica && m.alertaCritica.fotoRuta)!;
    expect(maquina).toBeDefined();

    // Crear aviso para la alerta
    const aviso = avisosService.paraAlertaDeMaquina(maquina);

    // Aprobar aviso como Secretaría
    const resAprobar = await http()
      .post(`/api/avisos/${aviso.id}/aprobar`)
      .set(auth('secretaria'))
      .send({ emailEca: 'contacto@portena.com.ar' })
      .expect(201);

    const enlace = resAprobar.body.enlace as string;
    expect(enlace).toBeDefined();
    const token = enlace.split('/').pop()!;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    // 1. Abrir informe sin sesión
    const resInforme = await http().get(`/api/informe-aviso/${token}`).expect(200);
    expect(resInforme.headers['content-type']).toMatch(/text\/html/);
    expect(resInforme.text).toContain(`<img src="/api/informe-aviso/${token}/foto" alt="Foto de la falla" />`);
    expect(resInforme.text).not.toContain('base64'); // El HTML no lleva la imagen pesada embebida

    // 2. Pedir la foto sin sesión mientras el token es válido
    const resFoto = await http().get(`/api/informe-aviso/${token}/foto`).expect(200);
    expect(resFoto.headers['content-type']).toBe('image/jpeg');
    expect(resFoto.headers['cache-control']).toBe('no-store');
    expect(Buffer.compare(resFoto.body as Buffer, BYTES_500K)).toBe(0);

    // 3. Token inexistente devuelve 404
    await http().get(`/api/informe-aviso/${'X'.repeat(43)}/foto`).expect(404);
    await http().get('/api/informe-aviso/invalido/foto').expect(404);

    // 4. Pasados 7 días, tanto el informe como la foto devuelven 410
    const antes = Date.now();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval'] });
    try {
      jest.setSystemTime(antes + 7 * DIA_MS + 2000);
      const resVencido = await http().get(`/api/informe-aviso/${token}`).expect(410);
      expect(resVencido.text).toContain('Este enlace venció');

      const resFotoVencida = await http().get(`/api/informe-aviso/${token}/foto`).expect(410);
      expect(resFotoVencida.text).toContain('Este enlace venció');
    } finally {
      jest.useRealTimers();
    }
  });

  it('Criterio 5: Detalle de visita en backoffice muestra la cabina trabada pidiendo la foto por la ruta', async () => {
    const maquina = firmanteService.getMaquinas().find((m) => m.alertaCritica && m.alertaCritica.fotoRuta)!;
    const resVisita = await http()
      .get(`/api/backoffice/visitas/${maquina.id}`)
      .set(auth('secretaria'))
      .expect(200);

    const fotoCabina = resVisita.body.fotos.find((f: { etiqueta: string }) => f.etiqueta === 'Cabina trabada');
    expect(fotoCabina).toBeDefined();
    expect(fotoCabina.url).toBe(maquina.alertaCritica!.fotoRuta);
  });
});
