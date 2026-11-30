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
  referencias: string[] = ['M1'],
): Promise<EdificioPrueba> {
  const http = () => request(app.getHttpServer());
  const auth = { Authorization: `Bearer ${tokenAdministrador}` };

  const alta = await http()
    .post('/api/consorcios')
    .set(auth)
    .send({
      nombre: `Int-test ${prefijo}`,
      direccion: `Calle ${prefijo} 1234, CABA`,
      administracion: { nombre: 'Admin Int', telefono: '11 0000-0000', email: 'int@test.com' },
      maquinas: referencias.map((r) => ({ referenciaAgc: r, descripcion: r })),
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
  const maquinas = (ficha.body as { maquinas?: { id: string }[] }).maquinas ?? [];
  if (maquinas.length !== referencias.length) throw new Error(`El edificio de prueba ${prefijo} no tiene sus ${referencias.length} máquinas`);
  const maquinaIds = maquinas.map((m) => `MAQ-${consorcioId}-${m.id}`);

  return { consorcioId, maquinaId: maquinaIds[0], maquinaIds };
}

/** Borra el edificio de prueba (la base borra en cascada su máquina y su terna). */
export async function borrarEdificioPrueba(pool: Pool, edificio: EdificioPrueba | undefined): Promise<void> {
  if (!edificio?.consorcioId) return;
  await pool.query('SELECT set_config($1, $2, false)', ['app.rol_actual', 'administrador']);
  await pool.query('DELETE FROM consorcios WHERE id = $1', [edificio.consorcioId]);
}
