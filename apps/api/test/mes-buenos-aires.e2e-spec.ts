import { INestApplication } from '@nestjs/common';
import bcryptjs from 'bcryptjs';
import request from 'supertest';
import { Rol } from '../src/auth/auth.types';
import { InMemoryUsuariosRepository } from '../src/auth/usuarios.repository';
import { ConsorcioInput } from '../src/consorcios/consorcio.types';
import { InMemoryFirmaRepository } from '../src/firmante/firma.repository';
import { FirmanteService } from '../src/firmante/firmante.service';
import { InMemoryInformesRepository } from '../src/informes/informes.repository';
import { mesEnZona } from '../src/semaforo/semaforo.logic';
import { InMemoryConsorciosRepository, createTestApp, fakeDatabase } from './create-test-app';
import { fotosObligatorias } from './fotos-obligatorias';
import { fijarReloj } from './reloj';

/**
 * HU-09 RF-03: el mes del Portal ECA, de las máquinas y de sus visitas se calcula en hora de Buenos Aires. Entre las 21 y las 24 del último
 * día del mes, en UTC ya es el mes siguiente: ahí es donde antes se rompía.
 */
const NOCHE_30_NOV = '2026-12-01T01:00:00.000Z'; // 30/11/2026 22:00 en Buenos Aires
const TARDE_30_NOV = '2026-12-01T02:00:00.000Z'; // 30/11/2026 23:00
const MADRUGADA_1_DIC = '2026-12-01T03:30:00.000Z'; // 01/12/2026 00:30
const PASSWORD = 'Clave-Segura-2026';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgGAWjgAIAAAUAAXlFbpoAAAAASUVORK5CYII=';
const TRAZO = Array.from({ length: 12 }, (_, i) => [10 + i * 5, 40 + (i % 3) * 8]);
const ECA = 'ECA Fin de Mes';

describe('mesEnZona (HU-09 RF-03)', () => {
  it('el último día del mes a la noche sigue siendo ese mes; pasada la medianoche de Buenos Aires, es el siguiente', () => {
    expect(mesEnZona(Date.parse(NOCHE_30_NOV))).toBe('2026-11');
    expect(mesEnZona(Date.parse(TARDE_30_NOV))).toBe('2026-11');
    expect(mesEnZona(Date.parse('2026-12-01T02:59:59.000Z'))).toBe('2026-11');
    expect(mesEnZona(Date.parse('2026-12-01T03:00:00.000Z'))).toBe('2026-12');
    expect(mesEnZona(Date.parse(MADRUGADA_1_DIC))).toBe('2026-12');
    expect(mesEnZona(Date.parse('2026-12-31T23:30:00.000Z'))).toBe('2026-12'); // 31/12 20:30
    expect(mesEnZona(Date.parse('2027-01-01T03:00:00.000Z'))).toBe('2027-01');
  });
});

describe('El Portal ECA y la vista de firma en el borde del mes (HU-09 RF-03)', () => {
  let app: INestApplication;
  let usuarios: InMemoryUsuariosRepository;
  let consorcios: InMemoryConsorciosRepository;
  let informes: InMemoryInformesRepository;
  let firma: InMemoryFirmaRepository;
  let consorcioId: string;
  const http = () => request(app.getHttpServer());

  async function arrancar() {
    ({ app } = await createTestApp(
      { NODE_ENV: 'test' },
      fakeDatabase(),
      consorcios,
      undefined,
      { usuarios },
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      informes,
      firma,
    ));
  }
  const token = async (usuario: string) =>
    `Bearer ${(await http().post('/api/auth/login').send({ usuario, password: PASSWORD }).expect(200)).body.accessToken}`;
  const misMaquinas = async () => {
    const auth = await token('firmante1');
    return ((await http().get('/api/firmante/maquinas').set('Authorization', auth).expect(200)).body as { consorcioId?: string; mes: string; estado: string }[])
      .filter((m) => m.consorcioId === consorcioId);
  };

  beforeEach(async () => {
    fijarReloj(NOCHE_30_NOV);
    const hash = await bcryptjs.hash(PASSWORD, 4);
    usuarios = new InMemoryUsuariosRepository();
    const lista: [string, Rol, string | null][] = [['secretaria1', 'secretaria', null], ['firmante1', 'firmante', null], ['rt_calle1', 'rt_calle', null], ['eca1', 'eca', ECA]];
    for (const [usuario, rol, eca] of lista) await usuarios.crear({ usuario, nombre: usuario, rol, passwordHash: hash, eca } as never);
    consorcios = new InMemoryConsorciosRepository();
    informes = new InMemoryInformesRepository();
    firma = new InMemoryFirmaRepository();
    await arrancar();
    const authSec = await token('secretaria1');
    consorcioId = (
      await http()
        .post('/api/consorcios')
        .set('Authorization', authSec)
        .send({
          nombre: 'Consorcio Fin de Mes',
          direccion: 'Av. Fin de Mes 30, CABA',
          administracion: { nombre: 'Admin', telefono: '11 4444-5555', email: 'a@a.com' },
          encargado: { nombre: 'Carlos', telefono: '11 9999-8888' },
          pisos: [],
          ubicacion: null,
          maquinas: [{ referenciaAgc: 'M1', descripcion: 'Principal', tipo: 'traccion', salaCompartidaId: null }],
        } satisfies ConsorcioInput)
        .expect(201)
    ).body.id;
    informes.edificios.add(consorcioId);
    await http()
      .put(`/api/consorcios/${consorcioId}/roles`)
      .set('Authorization', authSec)
      .send({ rtCalle: { nombre: 'rt_calle1', telefono: '11 1', email: 'rt@x.com' }, firmante: { nombre: 'firmante1', telefono: '11 2', email: 'f@x.com' }, eca: { nombre: ECA, email: 'e@x.com' } })
      .expect(200);
  });

  afterEach(async () => {
    await app?.close();
  });

  it('criterio 1: sin ?mes, el Portal ECA consulta el mes actual en Buenos Aires (30/11 22:00 → 2026-11; 01/12 00:30 → 2026-12)', async () => {
    const authEca = await token('eca1');
    for (const ruta of ['/api/eca/cobertura', '/api/eca/alertas']) {
      const res = await http().get(ruta).set('Authorization', authEca).expect(200);
      expect({ ruta, mes: res.body.mes }).toEqual({ ruta, mes: '2026-11' });
    }
    expect((await http().get('/api/eca/cobertura').set('Authorization', authEca).expect(200)).body.totalMaquinas).toBe(1);

    fijarReloj(MADRUGADA_1_DIC);
    const authEcaDespues = await token('eca1'); // pasaron dos horas y media: la sesión anterior ya venció
    for (const ruta of ['/api/eca/cobertura', '/api/eca/alertas']) {
      const res = await http().get(ruta).set('Authorization', authEcaDespues).expect(200);
      expect({ ruta, mes: res.body.mes }).toEqual({ ruta, mes: '2026-12' });
    }
  });

  it('criterio 2: una visita del 30/11 a las 22:00 se guarda en noviembre, igual que la máquina, y sigue ahí después de reiniciar ese mismo día', async () => {
    expect((await misMaquinas()).map((m) => m.mes)).toEqual(['2026-11']);
    const authRt = await token('rt_calle1');
    await http()
      .post('/api/informes-visita')
      .set('Authorization', authRt)
      .send({
        consorcioId,
        horaDispositivo: new Date().toISOString(),
        equipos: [{ maquinaId: 'M1', referenciaAgc: 'M1', tipo: 'traccion', estadoEquipo: 'en_uso', respuestas: { sala: { freno: 'ok' } }, observaciones: {}, fotos: fotosObligatorias('traccion') }],
        firma: { nombre: 'Carlos', apellido: 'Rodríguez', caracter: 'Encargado', dni: '20123456', imagen: PNG, trazos: [TRAZO] },
      })
      .expect(201);
    expect((await misMaquinas()).map((m) => [m.mes, m.estado])).toEqual([['2026-11', 'Recorrida']]);

    fijarReloj(TARDE_30_NOV);
    await app.get(FirmanteService).esperarGuardados();
    await app.close();
    await arrancar();

    expect((await misMaquinas()).map((m) => [m.mes, m.estado])).toEqual([['2026-11', 'Recorrida']]);
  });
});
