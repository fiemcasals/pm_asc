import { INestApplication } from '@nestjs/common';
import bcryptjs from 'bcryptjs';
import request from 'supertest';
import { Rol } from '../src/auth/auth.types';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { ConsorcioInput } from '../src/consorcios/consorcio.types';
import { InMemoryFirmaRepository } from '../src/firmante/firma.repository';
import { FirmanteService } from '../src/firmante/firmante.service';
import { InMemoryInformesRepository } from '../src/informes/informes.repository';
import { InMemoryVisitasFallidasRepository } from '../src/visitas-fallidas/visitas-fallidas.repository';
import { InMemoryConsorciosRepository, createTestApp, fakeDatabase } from './create-test-app';
import { fotosObligatorias } from './fotos-obligatorias';

/**
 * HU-07 RF-08: una visita fallida deja las máquinas del edificio en «Advertencia» (backoffice, vista de firma y Portal ECA), con su visita,
 * y eso sobrevive a un reinicio. Los repositorios en memoria se conservan entre arranques, como la base.
 */
const PASSWORD = 'Clave-Segura-2026';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgGAWjgAIAAAUAAXlFbpoAAAAASUVORK5CYII=';
const TRAZO = Array.from({ length: 12 }, (_, i) => [10 + i * 5, 40 + (i % 3) * 8]);
const CAUSA = 'Encargado o responsable ausente';
// La hora de la visita fallida es la de ahora: las máquinas toman el mes actual, y una fecha fija de otro mes no se aplicaría al reiniciar.
const HORA = new Date().toISOString();
const ECA = 'ECA Advertencia';

const ficha: ConsorcioInput = {
  nombre: 'Consorcio Advertencia',
  direccion: 'Av. Advertencia 100, CABA',
  administracion: { nombre: 'Administración Advertencia', telefono: '11 4444-5555', email: 'admin@advertencia.com' },
  encargado: { nombre: 'Carlos Rodríguez', telefono: '11 9999-8888' },
  pisos: [],
  ubicacion: null,
  maquinas: [
    { referenciaAgc: 'M1', descripcion: 'Principal', tipo: 'traccion', salaCompartidaId: null },
    { referenciaAgc: 'M2', descripcion: 'Servicio', tipo: 'traccion', salaCompartidaId: null },
  ],
};

describe('Una visita fallida deja las máquinas en «Advertencia» (HU-07 RF-08)', () => {
  let app: INestApplication;
  let usuarios: InMemoryUsuariosRepository;
  let consorcios: InMemoryConsorciosRepository;
  let visitasFallidas: InMemoryVisitasFallidasRepository;
  let informes: InMemoryInformesRepository;
  let firma: InMemoryFirmaRepository;
  let consorcioId: string;
  const http = () => request(app.getHttpServer());

  async function arrancar() {
    ({ app } = await createTestApp(
      { NODE_ENV: 'test' },
      fakeDatabase(),
      consorcios,
      visitasFallidas,
      { usuarios, reloj: { ahora: () => Date.parse('2026-11-25T15:00:00Z') } },
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      informes,
      firma,
    ));
  }

  async function reiniciar() {
    await app.get(FirmanteService).esperarGuardados();
    await app.close();
    await arrancar();
  }

  const token = async (usuario: string) =>
    `Bearer ${(await http().post('/api/auth/login').send({ usuario, password: PASSWORD }).expect(200)).body.accessToken}`;

  const filas = async () => {
    const auth = await token('secretaria1');
    const res = await http().get('/api/backoffice/monitoreo?direccion=advertencia').set('Authorization', auth).expect(200);
    return res.body.items as { id: string; maquinaId: string; codigoAGC: string; estadoVisita: string; fecha: string | null; inspector: string }[];
  };

  const visitaFallida = async () => {
    const auth = await token('rt_calle1');
    return http()
      .post('/api/visitas-fallidas')
      .set('Authorization', auth)
      .send({ consorcioId, causa: CAUSA, horaDispositivo: HORA, fotoFrenteUrl: 'https://f/frente.jpg', gps: { latitud: -34.6, longitud: -58.4 } })
      .expect(201);
  };

  beforeEach(async () => {
    const hash = await bcryptjs.hash(PASSWORD, 4);
    usuarios = new InMemoryUsuariosRepository();
    const lista: [string, Rol, string | null][] = [
      ['secretaria1', 'secretaria', null],
      ['firmante1', 'firmante', null],
      ['rt_calle1', 'rt_calle', null],
      ['eca1', 'eca', ECA],
    ];
    for (const [usuario, rol, eca] of lista) await usuarios.crear({ usuario, nombre: usuario, rol, passwordHash: hash, eca } as never);
    consorcios = new InMemoryConsorciosRepository();
    visitasFallidas = new InMemoryVisitasFallidasRepository();
    informes = new InMemoryInformesRepository();
    firma = new InMemoryFirmaRepository();
    await arrancar();

    const authSec = await token('secretaria1');
    consorcioId = (await http().post('/api/consorcios').set('Authorization', authSec).send(ficha).expect(201)).body.id;
    informes.edificios.add(consorcioId);
    await http()
      .put(`/api/consorcios/${consorcioId}/roles`)
      .set('Authorization', authSec)
      .send({
        rtCalle: { nombre: 'rt_calle1', telefono: '11 1111-2222', email: 'rt@maicon.com' },
        firmante: { nombre: 'firmante1', telefono: '11 3333-4444', email: 'firmante@maicon.com' },
        eca: { nombre: ECA, email: 'guardia@eca.com' },
      })
      .expect(200);
  });

  afterEach(async () => {
    await app?.close();
  });

  it('criterio 1: las 2 máquinas quedan en «Advertencia» con la fecha de la visita fallida, el RT como inspector y la causa como motivo', async () => {
    expect((await filas()).map((f) => f.estadoVisita)).toEqual(['Pendiente de Visita', 'Pendiente de Visita']);

    await visitaFallida();

    const despues = await filas();
    expect(despues).toHaveLength(2);
    for (const f of despues) expect(f).toMatchObject({ estadoVisita: 'Advertencia', fecha: HORA, inspector: 'rt_calle1' });
    const authSec = await token('secretaria1');
    const detalle = await http().get(`/api/backoffice/visitas/${despues[0].maquinaId}`).set('Authorization', authSec).expect(200);
    expect(detalle.body).toMatchObject({ estadoVisita: 'Advertencia', motivoAdvertencia: CAUSA, inspector: 'rt_calle1' });
    const authFir = await token('firmante1');
    const firmante = await http().get('/api/firmante/maquinas').set('Authorization', authFir).expect(200);
    expect((firmante.body as { consorcioId?: string; estado: string }[]).filter((m) => m.consorcioId === consorcioId).map((m) => m.estado)).toEqual(['Advertencia', 'Advertencia']);
  });

  it('criterio 2: «Reclamar a Admin» de una máquina en «Advertencia» responde 201 con la administración, y el segundo reclamo 409', async () => {
    await visitaFallida();
    const [fila] = await filas();
    const authSec = await token('secretaria1');

    const r = await http().post('/api/backoffice/reclamo-admin').set('Authorization', authSec).send({ maquinaId: fila.maquinaId });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ administracion: 'Administración Advertencia', reclamadoPor: 'secretaria1' });
    expect((await http().post('/api/backoffice/reclamo-admin').set('Authorization', authSec).send({ maquinaId: fila.maquinaId })).status).toBe(409);
  });

  it('criterio 3: sigue en «Advertencia» con la misma visita después de reiniciar, y un informe con la máquina en uso la pasa a «Recorrida»', async () => {
    await visitaFallida();
    const antes = await filas();

    await reiniciar();

    const despues = await filas();
    expect(despues.map((f) => [f.maquinaId, f.id, f.estadoVisita, f.fecha])).toEqual(antes.map((f) => [f.maquinaId, f.id, 'Advertencia', HORA]));

    const m1 = despues.find((f) => f.codigoAGC === 'M1')!;
    const authRt = await token('rt_calle1');
    await http()
      .post('/api/informes-visita')
      .set('Authorization', authRt)
      .send({
        consorcioId,
        horaDispositivo: '2026-11-25T11:00:00.000Z',
        equipos: [{ maquinaId: m1.maquinaId.slice(-36), referenciaAgc: 'M1', tipo: 'traccion', estadoEquipo: 'en_uso', respuestas: { sala: { freno: 'ok' } }, observaciones: {}, fotos: fotosObligatorias('traccion') }],
        firma: { nombre: 'Carlos', apellido: 'Rodríguez', caracter: 'Encargado', dni: '20123456', imagen: PNG, trazos: [TRAZO] },
      })
      .expect(201);

    const final = await filas();
    expect(final.find((f) => f.codigoAGC === 'M1')!.estadoVisita).toBe('Recorrida');
    expect(final.find((f) => f.codigoAGC === 'M2')!.estadoVisita).toBe('Advertencia');
  });

  it('criterio 4: el Portal ECA de esa ECA cuenta las máquinas en advertencias', async () => {
    // La cobertura se pide para el mes de las máquinas (sin ?mes la API usa un mes fijo: lo corrige HU-09 RF-03).
    const authFir = await token('firmante1');
    const mes = ((await http().get('/api/firmante/maquinas').set('Authorization', authFir).expect(200)).body as { consorcioId?: string; mes: string }[]).find((m) => m.consorcioId === consorcioId)!.mes;
    const authEca = await token('eca1');
    const antes = (await http().get(`/api/eca/cobertura?mes=${mes}`).set('Authorization', authEca).expect(200)).body;
    await visitaFallida();
    const despues = (await http().get(`/api/eca/cobertura?mes=${mes}`).set('Authorization', authEca).expect(200)).body;
    expect(despues.totalMaquinas).toBe(2);
    expect(despues.advertencias).toBe(antes.advertencias + 2);
    expect(despues.totalMaquinas).toBe(antes.totalMaquinas);
  });
});
