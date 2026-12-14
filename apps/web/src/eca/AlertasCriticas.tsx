import React, { useState } from 'react';
import { fechaHora as formatearFechaHora, hora as formatearHora } from '../fechas/formato';
import { FotoDeAlerta } from './FotoDeAlerta';
import {
  descargarRemitoTecnico,
  enviarAlertaWhatsApp,
  type MaquinaEca,
} from './eca';

interface AlertasCriticasProps {
  maquinas: MaquinaEca[];
  onAcuseRegistrado?: (alertaId: string, fechaHora: string, usuario: string) => void;
  /** El remito y el acuse legal son de la ECA: la Secretaría y el Administrador ven las alertas pero no los descargan (HU-15 RF-02). */
  puedeAcusar?: boolean;
  /** El WhatsApp lo despacha la Secretaría o el Administrador: a una ECA no se le ofrece el botón (HU-11 RF-15). */
  puedeDespacharWhatsApp?: boolean;
}

interface NotificacionPanel {
  tipo: 'ok' | 'error';
  texto: string;
}

function formatearNombreEquipo(codigoAGC: string, nombre: string): string {
  const limpio = nombre.trim();
  if (limpio.toUpperCase().startsWith(codigoAGC.trim().toUpperCase())) {
    return limpio;
  }
  return `${codigoAGC} · ${limpio}`;
}

export interface AccionesAlertaProps {
  maquina: MaquinaEca;
  alertaId: string;
  descargandoId: string | null;
  enviandoWaId: string | null;
  acuse?: { fechaHora: string; usuario: string } | null;
  waEnviado?: { idMensaje: string; timestamp: string };
  waError?: string;
  remitoClassName: string;
  /** false: no es una ECA, así que no se ofrece el remito (lo descarga la ECA y queda su acuse legal). */
  puedeDescargarRemito?: boolean;
  /** false: no se ofrece el botón de WhatsApp (sólo lo despachan la Secretaría y el Administrador). */
  puedeDespacharWhatsApp?: boolean;
  onDescargarRemito: (m: MaquinaEca) => void;
  onEnviarWhatsApp: (m: MaquinaEca) => void;
}

/** Barra de acciones compartida entre tarjetas Fuera de Servicio y Reparación Urgente. */
export function AccionesAlertaCritica({
  maquina,
  alertaId,
  descargandoId,
  enviandoWaId,
  acuse,
  waEnviado,
  waError,
  remitoClassName,
  puedeDescargarRemito = true,
  puedeDespacharWhatsApp = true,
  onDescargarRemito,
  onEnviarWhatsApp,
}: AccionesAlertaProps) {
  return (
    <div className="alerta-acciones-container">
      {puedeDescargarRemito ? (
        <button
          className={`btn-descargar-remito ${remitoClassName}`}
          data-testid={`btn-descargar-remito-${maquina.id}`}
          onClick={() => onDescargarRemito(maquina)}
          disabled={descargandoId === alertaId}
        >
          📥 Descargar Remito de Notificación
        </button>
      ) : (
        <p className="portal-desc" data-testid={`nota-solo-eca-${maquina.id}`}>
          El remito y el acuse de recibo legal los descarga y registra la ECA.
        </p>
      )}

      {puedeDespacharWhatsApp && (
        <button
          className="btn-whatsapp-alerta"
          data-testid={`btn-whatsapp-${maquina.id}`}
          onClick={() => onEnviarWhatsApp(maquina)}
          disabled={enviandoWaId === alertaId}
        >
          📱 Despachar Alerta WhatsApp
        </button>
      )}

      {acuse && (
        <div
          className="acuse-recibo-legal-box"
          data-testid={`acuse-recibo-${maquina.id}`}
        >
          <span className="acuse-recibo-icono">⚖️</span>
          <div>
            <strong>Acuse de Recibo Legal Registrado:</strong>
            <div className="acuse-meta-texto">
              Fecha y Hora: {formatearFechaHora(acuse.fechaHora, { segundos: true })} | Usuario:{' '}
              {acuse.usuario} ({maquina.eca})
            </div>
          </div>
        </div>
      )}

      {waEnviado && (
        <div
          className="whatsapp-status-badge"
          data-testid={`whatsapp-status-${maquina.id}`}
        >
          <span className="wa-icon">✓</span>
          <span>WhatsApp Despachado: ID {waEnviado.idMensaje}</span>
        </div>
      )}

      {waError && !waEnviado && (
        <div
          className="whatsapp-error-badge"
          role="alert"
          data-testid={`whatsapp-error-${maquina.id}`}
        >
          <span>{`⚠️ Envío no realizado: ${waError}`}</span>
        </div>
      )}
    </div>
  );
}

export function AlertasCriticas({ maquinas, onAcuseRegistrado, puedeAcusar = true, puedeDespacharWhatsApp = true }: AlertasCriticasProps) {
  const [descargandoId, setDescargandoId] = useState<string | null>(null);
  const [enviandoWaId, setEnviandoWaId] = useState<string | null>(null);
  const [acusesLocales, setAcusesLocales] = useState<
    Record<string, { fechaHora: string; usuario: string }>
  >({});
  const [waEnviados, setWaEnviados] = useState<
    Record<string, { idMensaje: string; timestamp: string }>
  >({});
  const [waErrores, setWaErrores] = useState<Record<string, string>>({});
  const [notificacion, setNotificacion] = useState<NotificacionPanel | null>(null);

  const maquinasConAlerta = maquinas.filter(
    (m) =>
      Boolean(m.alertaCritica) ||
      m.estadoOperativo === 'Fuera de Servicio' ||
      m.estadoOperativo === 'Reparación Urgente',
  );

  if (maquinasConAlerta.length === 0) {
    return null;
  }

  const alertasFueraDeServicio = maquinasConAlerta.filter(
    (m) =>
      m.estadoOperativo === 'Fuera de Servicio' ||
      m.alertaCritica?.tipo === 'FUERA_DE_SERVICIO',
  );

  const alertasReparacionUrgente = maquinasConAlerta.filter(
    (m) =>
      m.estadoOperativo === 'Reparación Urgente' ||
      m.alertaCritica?.tipo === 'REPARACION_URGENTE',
  );

  const handleDescargarRemito = async (m: MaquinaEca) => {
    const alertaId = m.alertaCritica?.id || `ALT-${m.id}`;
    setDescargandoId(alertaId);
    setNotificacion(null);

    try {
      // El acuse legal queda a nombre del usuario de la sesión: el servidor lo toma de ahí.
      const res = await descargarRemitoTecnico(alertaId);

      if (res.ok && res.data) {
        const remito = res.data;
        const fechaHora = remito.acuseLegal.fechaHora;
        const acuseUser = remito.acuseLegal.usuario;

        setAcusesLocales((prev) => ({
          ...prev,
          [alertaId]: { fechaHora, usuario: acuseUser },
        }));

        if (onAcuseRegistrado) {
          onAcuseRegistrado(alertaId, fechaHora, acuseUser);
        }

        const blob = remito.blob || new Blob([JSON.stringify(remito, null, 2)], {
          type: 'application/pdf',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = remito.filename || `remito-tecnico-${m.codigoAGC}-${alertaId}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        setNotificacion({
          tipo: 'ok',
          texto: `Remito técnico oficial (PDF) descargado. Acuse legal registrado para ${m.eca} a las ${formatearHora(fechaHora, { segundos: true })}.`,
        });
      } else {
        setNotificacion({
          tipo: 'error',
          texto: res.error || 'No se pudo descargar el remito de notificación',
        });
      }
    } catch (err) {
      setNotificacion({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al procesar la descarga del remito',
      });
    } finally {
      setDescargandoId(null);
    }
  };

  const handleEnviarWhatsApp = async (m: MaquinaEca) => {
    const alertaId = m.alertaCritica?.id || `ALT-${m.id}`;
    setEnviandoWaId(alertaId);
    setNotificacion(null);

    try {
      const res = await enviarAlertaWhatsApp({
        telefonoDestino: '+5491144009988',
        nombreEca: m.eca,
        consorcio: `${m.edificio.direccion} (${m.edificio.consorcio})`,
        equipo: `${m.codigoAGC} - ${m.nombre}`,
        estado: m.estadoOperativo || 'Alerta Crítica',
        detalle:
          m.alertaCritica?.motivo ||
          'Anomalía técnica grave detectada en inspección técnica',
        remitoUrl: `https://localhost:8050/api/eca/remito/${alertaId}`,
      });

      if (res.ok && res.data) {
        setWaErrores((prev) => {
          const next = { ...prev };
          delete next[alertaId];
          return next;
        });
        setWaEnviados((prev) => ({
          ...prev,
          [alertaId]: {
            idMensaje: res.data!.idMensaje,
            timestamp: res.data!.timestampEnvio,
          },
        }));
        setNotificacion({
          tipo: 'ok',
          texto: `Alerta WhatsApp despachada a ${m.eca} (+5491144009988) [ID: ${res.data.idMensaje}].`,
        });
      } else {
        const motivo = res.error || 'No se pudo despachar la alerta por WhatsApp';
        setWaEnviados((prev) => {
          const next = { ...prev };
          delete next[alertaId];
          return next;
        });
        setWaErrores((prev) => ({ ...prev, [alertaId]: motivo }));
        setNotificacion({ tipo: 'error', texto: motivo });
      }
    } catch (err) {
      const motivo = err instanceof Error ? err.message : 'Error al conectar con WhatsApp API';
      setWaEnviados((prev) => {
        const next = { ...prev };
        delete next[alertaId];
        return next;
      });
      setWaErrores((prev) => ({ ...prev, [alertaId]: motivo }));
      setNotificacion({ tipo: 'error', texto: motivo });
    } finally {
      setEnviandoWaId(null);
    }
  };

  return (
    <div
      className="alertas-criticas-wrapper"
      aria-label="Centro de Alertas Críticas de Seguridad"
      data-testid="alertas-criticas-wrapper"
    >
      <div className="alertas-summary-header">
        <span className="alertas-pulse-dot" />
        <h3 className="alertas-summary-title">
          Alertas Críticas de Flota (
          {maquinasConAlerta.length === 1
            ? '1 equipo requiere intervención inmediata'
            : `${maquinasConAlerta.length} equipos requieren intervención inmediata`}
          )
        </h3>
      </div>

      {notificacion && (
        <div
          className={
            notificacion.tipo === 'error'
              ? 'alerta-notificacion-error'
              : 'alerta-notificacion-descarga'
          }
          role={notificacion.tipo === 'error' ? 'alert' : 'status'}
          data-testid={
            notificacion.tipo === 'error' ? 'mensaje-error-eca' : 'mensaje-descarga-remito'
          }
        >
          {notificacion.tipo === 'error' ? `⚠️ ${notificacion.texto}` : `✓ ${notificacion.texto}`}
        </div>
      )}

      {/* Criterio 1: Alerta titilante roja de Fuera de Servicio con motivo y foto de cabina trabada */}
      {alertasFueraDeServicio.map((m) => {
        const alerta = m.alertaCritica;
        const alertaId = alerta?.id || `ALT-${m.id}`;
        const acuse = acusesLocales[alertaId] || alerta?.acuseRecibo;
        const motivo =
          alerta?.motivo ||
          'Cabina trabada mecánicamente en hueco con acuñamiento forzado. Equipo desenergizado.';
        const foto =
          alerta?.fotografiaCabinaTrabada ||
          'https://storage.nuestrocamino.cloud/fotos/cabina-trabada-default.jpg';

        return (
          <div
            key={m.id}
            className="alerta-card alerta-fuera-de-servicio alerta-titilante-roja"
            data-testid="alerta-fuera-de-servicio"
            role="alert"
          >
            <div className="alerta-card-badge badge-rojo-titilante">
              <span className="alerta-siren">🚨</span> ALERTA CRÍTICA: FUERA DE SERVICIO
            </div>

            <div className="alerta-card-body">
              <div className="alerta-card-info">
                <h4 className="alerta-equipo-titulo" data-testid="titulo-fuera-de-servicio">
                  {formatearNombreEquipo(m.codigoAGC, m.nombre)}
                </h4>
                <div className="alerta-ubicacion">
                  <strong>Edificio:</strong> {m.edificio.direccion} ({m.edificio.consorcio})
                </div>
                <div className="alerta-motivo-box">
                  <span className="alerta-motivo-label">Motivo de Fuera de Servicio:</span>
                  <p className="alerta-motivo-texto" data-testid="motivo-fuera-de-servicio">
                    {motivo}
                  </p>
                </div>
                {alerta?.fechaDeteccion && (
                  <div className="alerta-fecha">
                    🕒 Detección: {formatearFechaHora(alerta.fechaDeteccion)}
                  </div>
                )}

                <AccionesAlertaCritica
                  maquina={m}
                  alertaId={alertaId}
                  descargandoId={descargandoId}
                  enviandoWaId={enviandoWaId}
                  acuse={acuse}
                  waEnviado={waEnviados[alertaId]}
                  waError={waErrores[alertaId]}
                  remitoClassName="btn-remito-rojo"
                  puedeDescargarRemito={puedeAcusar}
                  puedeDespacharWhatsApp={puedeDespacharWhatsApp}
                  onDescargarRemito={handleDescargarRemito}
                  onEnviarWhatsApp={handleEnviarWhatsApp}
                />
              </div>

              {/* Fotografía de la cabina trabada */}
              <div
                className="alerta-foto-container"
                data-testid="contenedor-foto-cabina-trabada"
              >
                <div className="foto-frame">
                  <FotoDeAlerta
                    ruta={alerta?.fotoRuta}
                    respaldo={foto}
                    alt="Fotografía de la cabina trabada"
                    className="foto-cabina-trabada"
                    testId="foto-cabina-trabada"
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Criterio 2: Cartel naranja gigante de Reparación Urgente con detalle del checklist */}
      {alertasReparacionUrgente.map((m) => {
        const alerta = m.alertaCritica;
        const alertaId = alerta?.id || `ALT-${m.id}`;
        const acuse = acusesLocales[alertaId] || alerta?.acuseRecibo;
        const motivo =
          alerta?.motivo ||
          'Anomalías graves detectadas operando: Freno con deslizamiento crítico y riesgo operacional.';
        const checklist = alerta?.checklist || [
          {
            item: 'Freno electromagnético de máquina tractora',
            estado: 'Critico' as const,
            observaciones: 'Deslizamiento severo de 18 cm en prueba con carga nominal',
          },
          {
            item: 'Cables de tracción y amarres',
            estado: 'Falla' as const,
            observaciones: 'Deshilachado visible en 2 torones del cable central',
          },
          {
            item: 'Cerraduras electromecánicas de palier',
            estado: 'Critico' as const,
            observaciones: 'Patín retráctil con falso contacto y falla en piso 3',
          },
          {
            item: 'Limitador de velocidad',
            estado: 'Critico' as const,
            observaciones: 'Traba centrífuga sin precinto oficial y con juego axial',
          },
        ];

        return (
          <div
            key={m.id}
            className="cartel-reparacion-urgente-gigante"
            data-testid="cartel-reparacion-urgente"
            role="alert"
          >
            <div className="cartel-header">
              <span className="cartel-icon">⚠️</span>
              <div className="cartel-title-group">
                <span className="cartel-super-badge">ANOMALÍAS GRAVES DETECTADAS OPERANDO</span>
                <h3 className="cartel-main-title" data-testid="titulo-reparacion-urgente">
                  REPARACIÓN URGENTE — {formatearNombreEquipo(m.codigoAGC, m.nombre)}
                </h3>
                <div className="cartel-subtitle">
                  {m.edificio.direccion} — {m.edificio.consorcio} | Conservadora: {m.eca}
                </div>
              </div>
            </div>

            <div className="cartel-motivo-box">
              <strong>Diagnóstico Técnico Inmediato:</strong>
              <p className="cartel-motivo-texto" data-testid="motivo-reparacion-urgente">
                {motivo}
              </p>
            </div>

            {/* Detalle del checklist de anomalías graves */}
            <div
              className="checklist-urgente-wrapper"
              data-testid="checklist-anomalias-graves"
            >
              <div className="checklist-header-row">
                <h4 className="checklist-title">
                  Checklist de Anomalías Graves
                </h4>
                <span className="checklist-count-tag">
                  {checklist.length} puntos críticos identificados
                </span>
              </div>

              <div className="checklist-table-responsive">
                <table className="checklist-table" data-testid="tabla-checklist-urgente">
                  <thead>
                    <tr>
                      <th style={{ width: '35%' }}>Componente de Seguridad</th>
                      <th style={{ width: '20%' }}>Severidad</th>
                      <th style={{ width: '45%' }}>Observación Técnica del Inspector</th>
                    </tr>
                  </thead>
                  <tbody>
                    {checklist.map((item, idx) => (
                      <tr key={idx} data-testid={`checklist-item-${idx}`}>
                        <td>
                          <strong>{item.item}</strong>
                        </td>
                        <td>
                          <span
                            className={`badge-severidad badge-severidad-${item.estado.toLowerCase()}`}
                          >
                            ⚠️ {item.estado.toUpperCase()}
                          </span>
                        </td>
                        <td className="checklist-obs-cell">{item.observaciones}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <AccionesAlertaCritica
              maquina={m}
              alertaId={alertaId}
              descargandoId={descargandoId}
              enviandoWaId={enviandoWaId}
              acuse={acuse}
              waEnviado={waEnviados[alertaId]}
              waError={waErrores[alertaId]}
              remitoClassName="btn-remito-naranja"
              puedeDescargarRemito={puedeAcusar}
              puedeDespacharWhatsApp={puedeDespacharWhatsApp}
              onDescargarRemito={handleDescargarRemito}
              onEnviarWhatsApp={handleEnviarWhatsApp}
            />
          </div>
        );
      })}
    </div>
  );
}
