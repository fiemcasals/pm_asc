import { INestApplication } from '@nestjs/common';
import { AvisosService } from '../src/avisos/avisos.service';
import { WhatsAppConnectorService } from '../src/whatsapp/whatsapp-connector.service';

/**
 * Deja el aviso de una alerta como lo dejaba «aprobar» ANTES de HU-11 RF-16, cuando el aviso salía por WhatsApp: un envío a la ECA y otro al
 * Firmante, cada uno aceptado por el proveedor y con su id de mensaje, y el aviso «Enviado». Desde RF-16 aprobar ya no manda WhatsApp, pero los
 * avisos que se aprobaron antes siguen en la base y la bandeja tiene que seguir leyéndolos y reflejando lo que el proveedor informe después
 * (HU-11 RF-14); estas pruebas los arman con el conector de WhatsApp, que todavía existe, en vez de depender de aprobar().
 */
export async function aprobarComoAntesDeRf16(app: INestApplication, alertaId: string): Promise<void> {
  const servicio = app.get(AvisosService) as unknown as {
    avisos: Map<string, { eca: string; consorcio: string; direccion: string; equipo: string; detalle: string; maquinaId: string; creadoEn: string; estado: string; aprobadoPor: string | null; aprobadoEn: string | null; envios: unknown[] }>;
    guardar(id: string): void;
    esperarGuardados(): Promise<void>;
  };
  const aviso = servicio.avisos.get(alertaId);
  if (!aviso) throw new Error(`No hay aviso de la alerta ${alertaId}`);
  const whatsapp = app.get(WhatsAppConnectorService);
  const ahora = new Date().toISOString();
  Object.assign(aviso, { aprobadoPor: 'secretaria', aprobadoEn: ahora });
  const contexto = { origen: 'manual' as const, alertaId, maquinaId: aviso.maquinaId, enlaceDirecto: 'http://localhost/viejo', aprobadoPor: 'secretaria', aprobadoEn: ahora };
  const destinos: [string, string, string][] = [['whatsapp_eca', '+5491100000001', aviso.eca], ['whatsapp_firmante', '+5491100000002', 'Firmante']];
  for (const [canal, telefono, nombre] of destinos) {
    const r = await whatsapp.enviarMensajeAlerta(
      { telefonoDestino: telefono, nombreEca: nombre, consorcio: `${aviso.direccion} (${aviso.consorcio})`, equipo: aviso.equipo, estado: 'Falla crítica', detalle: aviso.detalle, remitoUrl: 'http://localhost/viejo', fechaDeteccion: aviso.creadoEn },
      3,
      50,
      contexto,
    );
    aviso.envios.push({ canal, destino: r.telefonoDestino, ok: r.ok, estado: r.estadoEntrega, ...(r.idMensaje ? { idMensaje: r.idMensaje } : {}), fecha: r.timestampEnvio });
  }
  aviso.estado = 'Enviado';
  servicio.guardar(alertaId);
  await servicio.esperarGuardados();
}
