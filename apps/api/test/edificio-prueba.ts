import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';

/**
 * Un edificio de prueba con una máquina y su terna, armado por la API como lo hace avisos-chat.int-spec.ts (HU-08 RF-10).
 *
 * Las pruebas contra PostgreSQL real no pueden usar las máquinas de ejemplo (MAQ-CORRIENTES-…, MAQ-SANTAFE-…, MAQ-CALLAO-…): HU-08
 * RF-06 las retira cuando la API corre con base. Cada prueba crea el suyo, con su prefijo en el nombre, y lo borra al terminar.
 */
export interface EdificioPrueba {
  consorcioId: string;
  /** El id con que la API nombra la (primera) máquina: `MAQ-<consorcio>-<máquina>`. */
  maquinaId: string;
  /** Todas las máquinas del edificio, en el orden de las referencias pedidas. */
  maquinaIds: string[];
  /** Las referencias AGC de esas máquinas (M1, M2…), en el mismo orden. */
  referencias: string[];
  /** El nombre con que se dio de alta (lo que la API muestra como edificio o consorcio). */
  nombre: string;
  /** La dirección con que se dio de alta. */
  direccion: string;
}

export interface TernaPrueba {
  /** Usuario del RT de Calle (el nombre de la terna es su usuario de login). */
  rt: string;
  /** Usuario del Firmante: ve y confirma lo de este edificio. */
  firmante: string;
  /** Nombre de la ECA del edificio. */
  eca: string;
}

export async function crearEdificioPrueba(
  app: INestApplication,
  tokenAdministrador: string,
  prefijo: string,
  terna: TernaPrueba,
  /** Cada máquina es <ref> o <ref>:<tipo> (tracción por defecto; p. ej. 'M2:hidraulico'). */
  maquinasPedidas: string[] = ['M1'],
): Promise<EdificioPrueba> {
  const referencias = maquinasPedidas.map((m) => m.split(':')[0]);
  const tipos = maquinasPedidas.map((m) => m.split(':')[1]);
  const http = () => request(app.getHttpServer());
  const auth = { Authorization: `Bearer ${tokenAdministrador}` };

  const alta = await http()
    .post('/api/consorcios')
    .set(auth)
    .send({
      nombre: `Int-test ${prefijo}`,
      direccion: `Calle ${prefijo} 1234, CABA`,
      administracion: { nombre: 'Admin Int', telefono: '11 0000-0000', email: 'int@test.com' },
      maquinas: referencias.map((r, i) => ({ referenciaAgc: r, descripcion: r, ...(tipos[i] ? { tipo: tipos[i] } : {}) })),
    });
  if (alta.status !== 201) throw new Error(`No se pudo crear el edificio de prueba ${prefijo}: ${alta.status} ${JSON.stringify(alta.body)}`);
  const consorcioId = alta.body.id as string;

  const roles = await http()
    .put(`/api/consorcios/${consorcioId}/roles`)
    .set(auth)
    .send({
      rtCalle: { nombre: terna.rt, telefono: '11 0000-0000', email: 'rt@int.test' },
      firmante: { nombre: terna.firmante, telefono: '11 0000-0001', email: 'f@int.test' },
      eca: { nombre: terna.eca, telefono: '11 0000-0002', email: 'e@int.test' },
    });
  if (roles.status !== 200) throw new Error(`No se pudo asignar la terna del edificio de prueba ${prefijo}: ${roles.status} ${JSON.stringify(roles.body)}`);

  const ficha = await http().get(`/api/consorcios/${consorcioId}`).set(auth);
  const maquinas = (ficha.body as { maquinas?: { id: string; referenciaAgc: string }[] }).maquinas ?? [];
  if (maquinas.length !== referencias.length) throw new Error(`El edificio de prueba ${prefijo} no tiene sus ${referencias.length} máquinas`);
  const ordenadas = referencias.map((r) => maquinas.find((m) => m.referenciaAgc === r)!);
  const maquinaIds = ordenadas.map((m) => `MAQ-${consorcioId}-${m.id}`);

  return { consorcioId, maquinaId: maquinaIds[0], maquinaIds, referencias, nombre: `Int-test ${prefijo}`, direccion: `Calle ${prefijo} 1234, CABA` };
}

/** Borra el edificio de prueba (la base borra en cascada su máquina y su terna). */
export async function borrarEdificioPrueba(pool: Pool, edificio: EdificioPrueba | undefined): Promise<void> {
  if (!edificio?.consorcioId) return;
  await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
  await pool.query('DELETE FROM consorcios WHERE id = $1', [edificio.consorcioId]);
}

/** Una foto JPEG mínima para los reportes de parada de prueba. */
export const FOTO_PRUEBA = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD';

/**
 * HU-08 RF-11: una alerta crítica real, con el id que pide la prueba: el RT del edificio carga un reporte de parada de la máquina. Reemplaza
 * a las alertas de ejemplo (ALT-CP-001, ALT-MAICON-001/002), que no existen cuando la API corre con base.
 */
export async function crearAlertaPrueba(
  app: INestApplication,
  tokenRt: string,
  maquinaId: string,
  alertaId: string,
  estado: 'Fuera de Servicio' | 'Reparación Urgente' = 'Fuera de Servicio',
): Promise<void> {
  const res = await request(app.getHttpServer())
    .post('/api/paradas')
    .set({ Authorization: `Bearer ${tokenRt}` })
    .send({ maquinaId, alertaId, estado, causa: `Prueba ${alertaId}`, fotos: [FOTO_PRUEBA] });
  if (res.status !== 201) throw new Error(`No se pudo crear la alerta de prueba ${alertaId}: ${res.status} ${JSON.stringify(res.body)}`);
}

/** Borra lo que cuelga de las alertas y de las máquinas de prueba: acuses, avisos, recordatorios y reportes de parada. */
export async function limpiarAlertasPrueba(pool: Pool, alertaIds: string[], maquinaIds: string[]): Promise<void> {
  await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
  await pool.query('DELETE FROM acuses_recibo_legal WHERE alerta_id = ANY($1) OR maquina_id = ANY($2)', [alertaIds, maquinaIds]);
  await pool.query('DELETE FROM alertas_avisos WHERE alerta_id = ANY($1)', [alertaIds]);
  await pool.query('DELETE FROM avisos_falla WHERE alerta_id = ANY($1)', [alertaIds]);
  await pool.query('DELETE FROM reportes_parada WHERE maquina_id = ANY($1)', [maquinaIds]);
}

/**
 * HU-08 RF-11: le pone a la alerta de una máquina la fecha de detección pedida (la de su reporte de parada), para las pruebas que necesitan
 * una alerta vieja (por ejemplo, sin acuse hace más de 48 h). La API la toma de la base al arrancar: hay que arrancar una instancia nueva.
 */
export async function fecharAlertaPrueba(pool: Pool, maquinaId: string, fechaIso: string): Promise<void> {
  await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
  await pool.query(
    `UPDATE reportes_parada SET fecha = $2::timestamptz, reporte = jsonb_set(reporte::jsonb, '{fecha}', to_jsonb($3::text)) WHERE maquina_id = $1`,
    [maquinaId, fechaIso, fechaIso],
  );
}

const PNG_FIRMA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgGAWjgAIAAAUAAXlFbpoAAAAASUVORK5CYII=';

/**
 * HU-08 RF-11: el RT del edificio cierra el informe de la visita, firmado por el encargado, con las máquinas pedidas en uso y sus fotos de
 * frente y de cables: quedan «Recorrida» con el RT como inspector.
 */
export async function informeVisitaPrueba(app: INestApplication, tokenRt: string, edificio: EdificioPrueba, referencias: string[], horaDispositivo = new Date().toISOString()): Promise<void> {
  const equipos = referencias.map((ref) => ({
    maquinaId: edificio.maquinaIds[edificio.referencias.indexOf(ref)].slice(-36),
    referenciaAgc: ref,
    tipo: 'traccion',
    estadoEquipo: 'en_uso',
    respuestas: { sala: { freno: 'ok' } },
    observaciones: {},
    fotos: { 'obligatoria:frente': { dataUrl: FOTO_PRUEBA }, 'obligatoria:cables': { dataUrl: FOTO_PRUEBA } },
  }));
  const trazo = Array.from({ length: 12 }, (_, i) => [10 + i * 5, 40 + (i % 3) * 8]);
  const res = await request(app.getHttpServer())
    .post('/api/informes-visita')
    .set({ Authorization: `Bearer ${tokenRt}` })
    .send({ consorcioId: edificio.consorcioId, horaDispositivo, equipos, firma: { nombre: 'Carlos', apellido: 'Rodríguez', caracter: 'Encargado', dni: '20123456', imagen: PNG_FIRMA, trazos: [trazo] } });
  if (res.status !== 201) throw new Error(`No se pudo cargar el informe de visita: ${res.status} ${JSON.stringify(res.body)}`);
}

/** HU-08 RF-11: el RT registra una visita fallida en el edificio: sus máquinas quedan en «Advertencia» (HU-07 RF-08). */
export async function visitaFallidaPrueba(app: INestApplication, tokenRt: string, edificio: EdificioPrueba): Promise<void> {
  const res = await request(app.getHttpServer())
    .post('/api/visitas-fallidas')
    .set({ Authorization: `Bearer ${tokenRt}` })
    .send({ consorcioId: edificio.consorcioId, causa: 'Encargado o responsable ausente', horaDispositivo: new Date().toISOString(), fotoFrenteUrl: 'https://prueba.test/frente.jpg', gps: { latitud: -34.6, longitud: -58.4 } });
  if (res.status !== 201) throw new Error(`No se pudo registrar la visita fallida: ${res.status} ${JSON.stringify(res.body)}`);
}

/** Borra las visitas que dejaron las pruebas en las máquinas del edificio (informes, firmas, visitas fallidas, remitos y reclamos). */
export async function limpiarVisitasPrueba(pool: Pool, edificio: EdificioPrueba | undefined): Promise<void> {
  if (!edificio) return;
  await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
  await pool.query('DELETE FROM remitos_eca WHERE maquina_id = ANY($1)', [edificio.maquinaIds]);
  await pool.query('DELETE FROM reclamos_admin WHERE maquina_id = ANY($1)', [edificio.maquinaIds]);
  await pool.query('DELETE FROM firma_visitas WHERE maquina_id = ANY($1)', [edificio.maquinaIds]);
  await pool.query('DELETE FROM firma_avisos_plazo WHERE maquina_id = ANY($1)', [edificio.maquinaIds]);
  await pool.query('DELETE FROM visitas_fallidas WHERE consorcio_id = $1', [edificio.consorcioId]);
}
