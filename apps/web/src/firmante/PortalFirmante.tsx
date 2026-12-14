import React, { useEffect, useState } from 'react';
import { AlertaFallaCritica } from '../fallas/AlertaFallaCritica';
import {
  autorizarFirmaMaquina,
  confirmarParadaFirmante,
  fetchMaquinasFirmante,
  fetchParadasFirmante,
  type MaquinaAsignada,
  obtenerMotivoBloqueo,
  puedeAutorizar,
  puedeFirmarComo,
  rechazarParadaFirmante,
  type ReporteParadaFirmante,
} from './firmante';
import { ModalAuditoria } from './ModalAuditoria';

interface PortalFirmanteProps {
  maquinaInicialId?: string | null;
  onConsumirMaquinaInicial?: () => void;
  /** El usuario de la sesión: el cartel de falla crítica muestra sólo las alertas de sus edificios (HU-06 RF-04). */
  usuario?: string;
  /** El rol de la sesión: un Firmante ve y firma lo suyo; la Secretaría y el Administrador ven todo en modo lectura (HU-08 RF-04). */
  rol?: string;
}

/** La tarjeta de una máquina del Firmante. Sólo el Firmante ve el botón de autorizar y confirmar/rechazar paradas (HU-08 RF-04 / HU-20 RF-05). */
export function TarjetaMaquina({
  m,
  puedeFirmar,
  onSeleccionar,
  paradaActiva,
  procesandoParada,
  onConfirmarParada,
  onRechazarParada,
}: {
  m: MaquinaAsignada;
  puedeFirmar: boolean;
  onSeleccionar: (m: MaquinaAsignada) => void;
  paradaActiva?: ReporteParadaFirmante | null;
  procesandoParada?: boolean;
  onConfirmarParada?: (parada: ReporteParadaFirmante) => Promise<void>;
  onRechazarParada?: (parada: ReporteParadaFirmante, motivo: string) => Promise<void>;
}) {
  const [mostrandoRechazo, setMostrandoRechazo] = useState(false);
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [errorRechazo, setErrorRechazo] = useState<string | null>(null);

  const habilitado = puedeAutorizar(m);
  const motivoBloqueo = obtenerMotivoBloqueo(m);
  const yaAutorizada = m.visita?.autorizada;

  const estadoParada =
    paradaActiva?.estadoMarcado ??
    (m.estadoOperativo === 'Fuera de Servicio' || m.estadoOperativo === 'Reparación Urgente' ? m.estadoOperativo : null);
  const confirmacionParada = paradaActiva?.confirmacion ?? m.confirmacionEstado ?? null;
  const causaParada = paradaActiva?.causa ?? m.alertaCritica?.motivo ?? null;
  const esFueraDeServicio = estadoParada === 'Fuera de Servicio';
  const puedeResolverParada = Boolean(
    puedeFirmar && paradaActiva && paradaActiva.confirmacion === 'Pendiente de confirmación' && onConfirmarParada && onRechazarParada,
  );

  const enviarRechazo = async () => {
    const limpio = motivoRechazo.trim();
    if (!limpio) {
      setErrorRechazo('Indicá el motivo por el cual rechazás el reporte de parada.');
      return;
    }
    if (!paradaActiva || !onRechazarParada) return;
    setErrorRechazo(null);
    await onRechazarParada(paradaActiva, limpio);
    setMostrandoRechazo(false);
    setMotivoRechazo('');
  };

  return (
    <article key={m.id} className="maquina-card" data-testid={`maquina-card-${m.id}`}>
    <div className="maquina-main">
      <div className="maquina-badge-col">
        <span className="agc-code">{m.codigoAGC}</span>
      </div>

      <div className="maquina-info">
        <h3 className="maquina-name">{m.nombre}</h3>
        <p className="maquina-address">
          📍 <strong>{m.edificio.direccion}</strong> · {m.edificio.consorcio}
        </p>
        <div className="maquina-meta">
          <span>ECA: {m.eca}</span>
          <span>•</span>
          <span>RT Calle (60%): {m.rtCalle}</span>
          <span>•</span>
          <span>Mes: {m.mes}</span>
        </div>
      </div>

      <div className="maquina-status-col">
        <span className={`badge badge-${m.estado.toLowerCase().replace(/\s+/g, '-')}`}>
          {m.estado}
        </span>
        {estadoParada && (
          <span
            className="badge"
            data-testid={`badge-parada-${m.id}`}
            style={{
              marginTop: '6px',
              background: esFueraDeServicio ? 'rgba(239, 68, 68, 0.2)' : 'rgba(245, 158, 11, 0.2)',
              color: esFueraDeServicio ? '#fca5a5' : '#fcd34d',
              border: `1px solid ${esFueraDeServicio ? 'rgba(239, 68, 68, 0.5)' : 'rgba(245, 158, 11, 0.5)'}`,
            }}
          >
            {esFueraDeServicio ? '🚨 Fuera de Servicio' : '⚠️ Reparación Urgente'}
          </span>
        )}
        {yaAutorizada && (
          <span className="badge badge-autorizada" style={{ marginTop: '6px' }}>
            ✓ Autorizada AGC
          </span>
        )}
      </div>
    </div>

    {estadoParada && (
      <div
        role="alert"
        data-testid={`parada-card-${m.id}`}
        style={{
          marginTop: '12px',
          padding: '12px 14px',
          borderRadius: '8px',
          border: `1px solid ${esFueraDeServicio ? 'rgba(239, 68, 68, 0.45)' : 'rgba(245, 158, 11, 0.45)'}`,
          background: esFueraDeServicio ? 'rgba(127, 29, 29, 0.25)' : 'rgba(120, 53, 15, 0.25)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <strong style={{ color: esFueraDeServicio ? '#fecaca' : '#fde68a' }}>
            {esFueraDeServicio ? '🚨 Equipo reportado Fuera de Servicio' : '⚠️ Equipo reportado para Reparación Urgente'}
          </strong>
          {confirmacionParada && (
            <span
              className="badge"
              data-testid={`parada-confirmacion-${m.id}`}
              style={{
                background: confirmacionParada === 'Confirmado' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                color: confirmacionParada === 'Confirmado' ? '#86efac' : '#fde68a',
              }}
            >
              {confirmacionParada}
            </span>
          )}
        </div>
        {causaParada && (
          <p style={{ margin: '6px 0 0', fontSize: '0.92rem' }} data-testid={`parada-causa-${m.id}`}>
            <strong>Motivo:</strong> {causaParada}
          </p>
        )}
        {puedeResolverParada && paradaActiva && (
          <div style={{ marginTop: '10px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={procesandoParada}
                onClick={() => void onConfirmarParada?.(paradaActiva)}
                data-testid={`btn-confirmar-parada-${m.id}`}
              >
                {procesandoParada ? 'Guardando…' : '✓ Confirmar parada'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={procesandoParada}
                onClick={() => {
                  setMostrandoRechazo((v) => !v);
                  setErrorRechazo(null);
                }}
                data-testid={`btn-rechazar-parada-${m.id}`}
              >
                ✕ Rechazar parada
              </button>
            </div>
            {mostrandoRechazo && (
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <input
                  type="text"
                  className="field-input"
                  placeholder="Motivo del rechazo (el equipo vuelve a estado Normal)…"
                  value={motivoRechazo}
                  onChange={(e) => setMotivoRechazo(e.target.value)}
                  data-testid={`input-motivo-rechazo-parada-${m.id}`}
                />
                {errorRechazo && (
                  <small style={{ color: '#fca5a5' }} role="alert">
                    {errorRechazo}
                  </small>
                )}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={procesandoParada}
                    onClick={() => void enviarRechazo()}
                    data-testid={`btn-enviar-rechazo-parada-${m.id}`}
                  >
                    Confirmar rechazo
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setMostrandoRechazo(false);
                      setErrorRechazo(null);
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    )}

    <div className="maquina-actions">
      <button
        className="btn btn-secondary btn-sm"
        onClick={() => onSeleccionar(m)}
        data-testid={`btn-auditar-${m.id}`}
      >
        Auditar Informe y Fotos
      </button>

      {puedeFirmar && (
        <button
          className="btn btn-primary btn-sm"
          disabled={!habilitado}
          title={motivoBloqueo || 'Autorizar firma digital ante AGC'}
          onClick={() => onSeleccionar(m)}
          data-testid={`btn-autorizar-${m.id}`}
        >
          {yaAutorizada ? '✓ Autorizada' : 'Autorizar Firma AGC'}
        </button>
      )}
    </div>

    {puedeFirmar && !habilitado && !yaAutorizada && (
      <div className="bloqueo-hint">
        🔒 <small>{motivoBloqueo}</small>
      </div>
    )}
  </article>
  );
}

export function PortalFirmante({
  maquinaInicialId,
  onConsumirMaquinaInicial,
  usuario,
  rol = 'firmante',
}: PortalFirmanteProps) {
  const puedeFirmar = puedeFirmarComo({ rol });
  const [maquinas, setMaquinas] = useState<MaquinaAsignada[]>([]);
  const [paradas, setParadas] = useState<ReporteParadaFirmante[]>([]);
  const [procesandoParadaId, setProcesandoParadaId] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [maquinaSeleccionada, setMaquinaSeleccionada] = useState<MaquinaAsignada | null>(null);

  const cargarDatos = async () => {
    setCargando(true);
    setError(null);
    const [res, resParadas] = await Promise.all([fetchMaquinasFirmante(), fetchParadasFirmante()]);
    if (res.ok) {
      setMaquinas(res.data);
    } else {
      setError(res.error || 'Error al cargar máquinas');
    }
    if (resParadas.ok) {
      setParadas(resParadas.data);
    }
    setCargando(false);
  };

  const paradaActivaDe = (maquinaId: string): ReporteParadaFirmante | null => {
    const activas = paradas.filter(
      (p) =>
        p.maquinaId === maquinaId &&
        (p.confirmacion === 'Pendiente de confirmación' || (p.confirmacion === 'Confirmado' && !p.normalizadoEn)),
    );
    return activas[0] ?? null;
  };

  const handleConfirmarParada = async (parada: ReporteParadaFirmante) => {
    setProcesandoParadaId(parada.id);
    setError(null);
    const res = await confirmarParadaFirmante(parada.id);
    setProcesandoParadaId(null);
    if (!res.ok) {
      setError(res.error || 'No se pudo confirmar la parada');
      return;
    }
    setMensajeExito(`✓ Reporte de ${parada.estadoMarcado} confirmado para ${parada.codigoAGC} (${parada.edificio}).`);
    await cargarDatos();
  };

  const handleRechazarParada = async (parada: ReporteParadaFirmante, motivo: string) => {
    setProcesandoParadaId(parada.id);
    setError(null);
    const res = await rechazarParadaFirmante(parada.id, motivo);
    setProcesandoParadaId(null);
    if (!res.ok) {
      setError(res.error || 'No se pudo rechazar la parada');
      return;
    }
    setMensajeExito(`✓ Reporte de ${parada.estadoMarcado} rechazado para ${parada.codigoAGC}. El equipo volvió a estado Normal.`);
    await cargarDatos();
  };

  useEffect(() => {
    void cargarDatos();
  }, []);

  useEffect(() => {
    if (!maquinaInicialId || maquinas.length === 0) return;
    const encontrada = maquinas.find((m) => m.id === maquinaInicialId);
    if (encontrada) {
      setMaquinaSeleccionada(encontrada);
      onConsumirMaquinaInicial?.();
    }
  }, [maquinaInicialId, maquinas, onConsumirMaquinaInicial]);

  const handleAutorizar = async (maquinaId: string) => {
    const res = await autorizarFirmaMaquina(maquinaId);
    if (!res.ok) {
      throw new Error(res.error || 'Error al autorizar firma');
    }

    setMensajeExito(
      `✓ Firma digital autorizada con respaldo legal ante AGC para ${maquinaId}. Protocolo: ${res.data?.autorizacion.protocoloAGC}`,
    );

    // Actualiza el estado local de la máquina
    setMaquinas((prev) =>
      prev.map((m) => {
        if (m.id === maquinaId && m.visita && res.data) {
          return {
            ...m,
            visita: {
              ...m.visita,
              autorizada: true,
              fechaAutorizacion: res.data.autorizacion.fechaAutorizacion,
              autorizadoPor: res.data.autorizacion.autorizadoPor,
              protocoloAGC: res.data.autorizacion.protocoloAGC,
            },
          };
        }
        return m;
      }),
    );

    // Cierra el modal
    setMaquinaSeleccionada(null);
  };

  const recorridasCount = maquinas.filter((m) => m.estado === 'Recorrida').length;
  const pendientesCount = maquinas.filter((m) => m.estado === 'Pendiente de Visita').length;
  const advertenciasCount = maquinas.filter((m) => m.estado === 'Advertencia').length;
  const autorizadasCount = maquinas.filter((m) => m.visita?.autorizada).length;

  return (
    <section className="portal-firmante" aria-labelledby="portal-firmante-titulo">
      <AlertaFallaCritica rol="firmante" usuario={usuario} />
      <div className="portal-header">
        <div>
          <h2 id="portal-firmante-titulo" className="portal-title">
            Panel de Liquidación y Firma AGC
          </h2>
          <p className="portal-desc">
            Revisión técnica de informes con fotos obligatorias y conformidad legal ante la Agencia Gubernamental de Control.
          </p>
        </div>
        <div className="firmante-badge">
          <span className="user-icon">👤</span>{' '}
          {puedeFirmar ? (
            <>
              RT Legal: <strong data-testid="firmante-usuario">{usuario}</strong>
            </>
          ) : (
            <>
              Vista de lectura: <strong data-testid="firmante-todos">todos los Firmantes</strong>
            </>
          )}
        </div>
      </div>

      {!puedeFirmar && (
        <p className="portal-desc" data-testid="nota-solo-firmante">
          Acá ves las máquinas de todos los Firmantes. La firma AGC la autoriza el Firmante: la Secretaría y el Administrador no la autorizan.
        </p>
      )}

      {mensajeExito && (
        <div className="alert alert-success" role="status">
          {mensajeExito}
          <button className="btn-link" onClick={() => setMensajeExito(null)} style={{ marginLeft: '12px' }}>
            Descartar
          </button>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
          <button className="btn-link" onClick={cargarDatos} style={{ marginLeft: '12px' }}>
            Reintentar
          </button>
        </div>
      )}

      {/* Métricas resumidas */}
      <div className="stats-row">
        <div className="stat-chip">
          Total Máquinas: <strong>{maquinas.length}</strong>
        </div>
        <div className="stat-chip stat-chip-success">
          Recorridas: <strong>{recorridasCount}</strong>
        </div>
        <div className="stat-chip stat-chip-warning">
          Pendientes: <strong>{pendientesCount}</strong>
        </div>
        <div className="stat-chip stat-chip-danger">
          Advertencias: <strong>{advertenciasCount}</strong>
        </div>
        <div className="stat-chip stat-chip-authorized">
          Autorizadas AGC: <strong>{autorizadasCount}</strong>
        </div>
      </div>

      {cargando ? (
        <div className="loading-box">Cargando flota asignada…</div>
      ) : maquinas.length === 0 ? (
        <div className="empty-box">No se encontraron máquinas asignadas para este mes.</div>
      ) : (
        <div className="maquinas-list" data-testid="maquinas-lista">
          {maquinas.map((m) => {
            const parada = paradaActivaDe(m.id);
            return (
              <TarjetaMaquina
                key={m.id}
                m={m}
                puedeFirmar={puedeFirmar}
                onSeleccionar={setMaquinaSeleccionada}
                paradaActiva={parada}
                procesandoParada={Boolean(parada && procesandoParadaId === parada.id)}
                onConfirmarParada={handleConfirmarParada}
                onRechazarParada={handleRechazarParada}
              />
            );
          })}
        </div>
      )}

      {maquinaSeleccionada && (
        <ModalAuditoria
          maquina={maquinaSeleccionada}
          onClose={() => setMaquinaSeleccionada(null)}
          onAutorizar={handleAutorizar}
          puedeFirmar={puedeFirmar}
        />
      )}
    </section>
  );
}
