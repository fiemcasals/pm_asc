import React, { useEffect, useRef, useState } from 'react';
import { fechaHora } from '../fechas/formato';
import { fetchConSesion } from '../auth/sesion';
import {
  REPETICION_ALARMA_MS,
  abrirAlerta,
  agruparFallasPorZona,
  alertasDelFirmante,
  debeSonarAlarma,
  entenderAlerta,
  EventoFallaCritica,
  fusionarPendientes,
  quitarSolucionadas,
  solucionarAlerta,
  reproducirAvisoSonoro,
  suscribirFallasCriticas,
  tarjetasPorMostrar,
} from './fallas';

/**
 * Aviso de falla crítica para la Secretaría, el Administrador y el Firmante, visible en todas las secciones: carga las fallas sin solucionar
 * y escucha en tiempo real (SSE) las nuevas, con enlace al informe. El Firmante ve sólo las de los edificios que tiene asignados (HU-06 RF-04).
 *
 * Cada falla aparece como tarjeta. «Entendido» la minimiza a un círculo que queda hasta que alguien la marca como solucionada; tocarlo vuelve
 * a abrir la tarjeta (HU-20 RF-07).
 *
 * En la Secretaría la alarma sonora se repite hasta que un usuario abre la alerta; al abrirla (en esta pantalla o en otra) deja de
 * sonar en todas las de la Secretaría, y la API registra quién la abrió primero y cuándo.
 */
export function AlertaFallaCritica({ rol = 'secretaria', usuario }: { rol?: 'secretaria' | 'firmante'; usuario?: string }) {
  // Todas las fallas sin solucionar que ve este usuario, estén como tarjeta o minimizadas.
  const [pendientes, setPendientes] = useState<readonly EventoFallaCritica[]>([]);
  // Alertas que se abrieron (acá o en otra pantalla) desde que se cargó esta.
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set());
  // Las que se dieron por entendidas acá, y las que se volvieron a abrir tocando el círculo.
  const [entendidas, setEntendidas] = useState<ReadonlySet<string>>(new Set());
  const [reabiertas, setReabiertas] = useState<ReadonlySet<string>>(new Set());
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendientesAhora = useRef<readonly EventoFallaCritica[]>([]);
  pendientesAhora.current = pendientes;
  const solucionadas = useRef(new Set<string>());

  const quitar = (informeId: string) => {
    solucionadas.current.add(informeId);
    setPendientes((actuales) => actuales.filter((e) => e.informeId !== informeId));
  };

  useEffect(() => {
    let activo = true;
    /** Pide la lista de alertas y la junta con lo que se muestra. Al volver el canal tras un corte, avisa si hay alguna nueva. */
    const cargarLista = (trasReconexion: boolean) => {
      const estabanAlPedir = new Set(pendientesAhora.current.map((e) => e.informeId));
      return fetchConSesion('/api/fallas-criticas/informes')
        .then((res) => (res.ok ? (res.json() as Promise<EventoFallaCritica[]>) : null))
        .then((lista) => {
          // Si el pedido falló no se toca nada: no quiere decir que las fallas se hayan solucionado.
          if (!activo || !Array.isArray(lista)) return;
          const propias = rol === 'firmante' ? alertasDelFirmante(lista, usuario) : lista;
          const { agregadas } = fusionarPendientes(pendientesAhora.current, propias, solucionadas.current);
          setPendientes((actuales) =>
            fusionarPendientes(quitarSolucionadas(actuales, estabanAlPedir, propias), propias, solucionadas.current).pendientes,
          );
          if (trasReconexion && agregadas > 0) reproducirAvisoSonoro();
        })
        .catch(() => {
          // Sin conexión o endpoint no disponible aún
        });
    };
    void cargarLista(false);

    const unsub = suscribirFallasCriticas(
      (evento) => {
        if (rol === 'firmante' && alertasDelFirmante([evento], usuario).length === 0) return;
        if (solucionadas.current.has(evento.informeId)) return;
        setPendientes((actuales) =>
          actuales.some((e) => e.informeId === evento.informeId) ? actuales : [...actuales, evento],
        );
        reproducirAvisoSonoro();
      },
      undefined,
      // Alguien abrió la alerta (en esta pantalla o en otra): la alarma deja de sonar.
      (apertura) => setAbiertas((previas) => new Set(previas).add(apertura.informeId)),
      // El canal volvió tras un corte (o tras el cierre periódico del servidor): lo que pasó en el medio hay que pedirlo.
      () => void cargarLista(true),
      // Alguien la marcó como solucionada: desaparece.
      (solucion) => quitar(solucion.informeId),
    );

    return () => {
      activo = false;
      unsub();
    };
  }, [rol, usuario]);

  // La alarma se repite mientras haya una alerta sin abrir (sólo en la Secretaría).
  const suena = rol === 'secretaria' && debeSonarAlarma(pendientes, abiertas);
  useEffect(() => {
    if (!suena) return undefined;
    const t = setInterval(() => reproducirAvisoSonoro(), REPETICION_ALARMA_MS);
    return () => clearInterval(t);
  }, [suena]);

  if (pendientes.length === 0) return null;
  const cola = tarjetasPorMostrar(pendientes, entendidas, reabiertas);
  const actual = cola[0];

  // Minimizado: sólo el círculo, con la cantidad de fallas sin solucionar. No suena.
  if (!actual) {
    const texto = `Ver fallas críticas sin solucionar (${pendientes.length})`;
    return (
      <button
        type="button"
        className="falla-circulo"
        onClick={() => setReabiertas(new Set(pendientes.map((e) => e.informeId)))}
        aria-label={texto}
        title={texto}
        data-testid="alerta-falla-circulo"
      >
        <span aria-hidden="true">🚨</span>
        <span className="falla-circulo-cantidad" aria-hidden="true" data-testid="alerta-falla-circulo-cantidad">
          {pendientes.length}
        </span>
      </button>
    );
  }

  /** El usuario abrió la alerta: se lo informa a la API (queda registrado el primero) y la alarma se detiene. */
  const abrir = () => {
    setAbiertas((previas) => new Set(previas).add(actual.informeId));
    void abrirAlerta(actual.informeId, fetchConSesion);
  };
  const entendido = () => {
    abrir();
    setError(null);
    setEntendidas((previas) => new Set(previas).add(actual.informeId));
    setReabiertas((previas) => new Set([...previas].filter((id) => id !== actual.informeId)));
    void entenderAlerta(actual.informeId, fetchConSesion);
  };
  const solucionar = async () => {
    setError(null);
    const ok = await solucionarAlerta(actual.informeId, fetchConSesion);
    setConfirmando(null);
    if (ok) quitar(actual.informeId);
    else setError('No se pudo marcar como solucionada. Revisá la conexión y probá de nuevo.');
  };

  return (
    <div
      className="falla-toast"
      role="alertdialog"
      aria-live="assertive"
      aria-labelledby="falla-toast-titulo"
      data-testid="alerta-falla-critica"
    >
      <div className="falla-toast-header">
        <h3 id="falla-toast-titulo">🚨 Falla crítica reportada</h3>
        {cola.length > 1 && (
          <span className="falla-toast-contador" data-testid="alerta-falla-pendientes">
            1 de {cola.length}
          </span>
        )}
      </div>
      <p className="falla-toast-maquina">
        {actual.codigoAGC} — {actual.nombreMaquina}
        <br />
        {actual.direccion} ({actual.consorcio})
      </p>
      {agruparFallasPorZona(actual.fallas).map((grupo) => (
        <div key={grupo.zona} className="falla-toast-zona" data-testid="alerta-falla-zona">
          <strong>{grupo.zona}</strong>
          <ul className="falla-toast-fallas">
            {grupo.fallas.map((f) => (
              <li key={f.codigo}>{f.nombre}</li>
            ))}
          </ul>
        </div>
      ))}
      <p className="falla-toast-meta">
        Informó: {actual.inspector} · ECA: {actual.eca} ·{' '}
        {fechaHora(actual.registradoEn)}
      </p>
      {(actual.abiertaPor || abiertas.has(actual.informeId)) && (
        <p className="falla-toast-meta" data-testid="alerta-falla-abierta-por">
          {actual.abiertaPor ? `Abierta por ${actual.abiertaPor}` : 'Alerta abierta'}
          {actual.abiertaEn ? ` el ${fechaHora(actual.abiertaEn)}` : ''}
        </p>
      )}
      {error && (
        <p className="falla-toast-error" role="alert">
          {error}
        </p>
      )}
      <div className="falla-toast-acciones">
        {confirmando === actual.informeId ? (
          <>
            <p className="falla-toast-pregunta">¿La falla quedó solucionada? El aviso deja de verse en todas las pantallas.</p>
            <button type="button" className="btn btn-danger" onClick={() => void solucionar()} data-testid="alerta-falla-confirmar-solucion">
              Sí, está solucionada
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmando(null)}>
              Cancelar
            </button>
          </>
        ) : (
          <>
            <a
              className="btn btn-danger"
              href={actual.enlaceInforme}
              target="_blank"
              rel="noopener noreferrer"
              onClick={abrir}
              data-testid="alerta-falla-ver-informe"
            >
              Ver informe técnico
            </a>
            <button type="button" className="btn btn-secondary" onClick={entendido} data-testid="alerta-falla-entendido">
              Entendido
            </button>
            {rol === 'secretaria' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmando(actual.informeId)}
                data-testid="alerta-falla-solucionar"
              >
                Marcar como solucionada
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
