import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Mailer } from '../src/auth/mailer';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { ChatRepository, InMemoryChatRepository } from '../src/chat/chat.repository';
import { prepararChatDeAvisos } from './avisos-chat-e2e';
import { createTestApp, InMemoryConsorciosRepository, MailerDePrueba } from './create-test-app';
import { bearer, crearSesiones } from './sesiones-e2e';

const FOTO_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC';

describe('HU-20 RF-06: Reportes de parada aparecen en Secretaría > Avisos a la ECA', () => {
  let app: INestApplication;
  let usuarios: InMemoryUsuariosRepository;
  let tokens: Awaited<ReturnType<typeof crearSesiones>>;
  let maquinaId: string;

  beforeAll(async () => {
    usuarios = new InMemoryUsuariosRepository();
    const repo = new InMemoryConsorciosRepository();
    ({ app } = await createTestApp({ NODE_ENV: 'test' }, undefined, repo, undefined, { usuarios }));
    const correo = app.get(Mailer) as unknown as MailerDePrueba;
    correo.habilitado = true;
    tokens = await crearSesiones(app, usuarios);
    await prepararChatDeAvisos(app);

    const resCons = await request(app.getHttpServer())
      .post('/api/consorcios')
      .set('Authorization', bearer(tokens.secretaria))
      .send({
        nombre: 'Consorcio Parada Aviso RF06',
        direccion: 'Av. Callao 600, CABA',
        administracion: { nombre: 'Adm RF06', telefono: '11 4000-0606', email: 'adm.rf06@test.local' },
        encargado: { nombre: 'Encargado', telefono: '11 5555-0606' },
        pisos: ['PB', '1'],
        maquinas: [{ referenciaAgc: 'M1', descripcion: 'Ascensor Hidráulico', tipo: 'hidraulico' }],
      })
      .expect(201);

    (app.get(ChatRepository) as InMemoryChatRepository).setConsorcios({
      [resCons.body.id]: 'Consorcio Parada Aviso RF06',
    });

    await request(app.getHttpServer())
      .put(`/api/consorcios/${resCons.body.id}/roles`)
      .set('Authorization', bearer(tokens.secretaria))
      .send({
        rtCalle: { nombre: 'rt.e2e', telefono: '11 5500-0601', email: 'rt.rf06@test.local' },
        firmante: { nombre: 'gonza', telefono: '11 5500-0602', email: 'firm.rf06@test.local' },
        eca: { nombre: 'Conservación Porteña S.R.L.', telefono: '11 5500-0603', email: 'eca.rf06@test.local' },
        actualizadoEn: null,
      })
      .expect(200);

    const resMaqs = await request(app.getHttpServer())
      .get('/api/firmante/maquinas')
      .set('Authorization', bearer(tokens.secretaria))
      .expect(200);
    const maq = resMaqs.body.find(
      (m: { edificio: { consorcio: string } }) => m.edificio.consorcio === 'Consorcio Parada Aviso RF06',
    );
    expect(maq).toBeDefined();
    maquinaId = maq.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('Criterios 1, 2 y 3: POST /api/paradas crea aviso pendiente idempotente con PDF Legal y aprobación/envío', async () => {
    const clientReportId = 'rf06-parada-idemp-1';

    // 1. RT reporta equipo Fuera de Servicio
    const resParada = await request(app.getHttpServer())
      .post('/api/paradas')
      .set('Authorization', bearer(tokens.rt_calle))
      .send({
        maquinaId,
        estado: 'Fuera de Servicio',
        causa: 'Pérdida de aceite en central hidráulica',
        fotos: [FOTO_PNG],
        clientReportId,
      })
      .expect(201);

    const alertaId = resParada.body.alertaId;
    expect(alertaId).toBeTruthy();

    // 3. Reintento con el mismo clientReportId es idempotente y no duplica el aviso
    await request(app.getHttpServer())
      .post('/api/paradas')
      .set('Authorization', bearer(tokens.rt_calle))
      .send({
        maquinaId,
        estado: 'Fuera de Servicio',
        causa: 'Pérdida de aceite en central hidráulica',
        fotos: [FOTO_PNG],
        clientReportId,
      })
      .expect(201);

    // 1. Aparece inmediatamente en GET /api/avisos como Pendiente de revisión y sin duplicarse
    const resAvisos = await request(app.getHttpServer())
      .get('/api/avisos')
      .set('Authorization', bearer(tokens.secretaria))
      .expect(200);

    const coincidentes = resAvisos.body.filter((a: { alertaId: string }) => a.alertaId === alertaId);
    expect(coincidentes).toHaveLength(1);
    const aviso = coincidentes[0];
    expect(aviso.estado).toBe('Pendiente de revisión');
    expect(aviso.consorcio).toBe('Consorcio Parada Aviso RF06');
    expect(aviso.detalle).toContain('Pérdida de aceite en central hidráulica');

    // 2. Secretaría descarga el PDF Legal (%PDF-)
    const resPdf = await request(app.getHttpServer())
      .get(`/api/avisos/${aviso.id}/pdf-legal`)
      .set('Authorization', bearer(tokens.secretaria))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(Buffer.from(c)));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((resPdf.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 2. Secretaría aprueba y envía el aviso a la ECA y al Firmante
    const resAprob = await request(app.getHttpServer())
      .post(`/api/avisos/${aviso.id}/aprobar`)
      .set('Authorization', bearer(tokens.secretaria))
      .expect(201);
    expect(resAprob.body.estado).toBe('Enviado');
    expect(resAprob.body.aprobadoPor).toBeTruthy();
  });
});
