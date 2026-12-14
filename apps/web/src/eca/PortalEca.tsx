import React, { useEffect, useState } from 'react';
import { fetchCatalogoResponsables } from '../consorcios/roles';
import { AlertasCriticas } from './AlertasCriticas';
import {
  alcanceEca,
  type CoberturaEca,
  fetchCoberturaEca,
  fetchMaquinasEca,
  type MaquinaEca,
  puedeAcusarRemito,
  puedeDespacharWhatsApp,
} from './eca';
import { MedidorCobertura } from './MedidorCobertura';

const EMPRESAS_INICIALES = [
  'Conservación Porteña S.R.L.',
  'Elevadores San Martín',
  'MAICON Mantenimiento',
];

const NOMBRES_MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function mesActualBuenosAires(): string {
  try {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const anio = partes.find((p) => p.type === 'year')?.value;
    const mes = partes.find((p) => p.type === 'month')?.value;
    if (anio && mes) return `${anio}-${mes}`;
  } catch {
    // Fallback si Intl no soporta timeZone
  }
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function etiquetaMes(ym: string): string {
  const [anioStr, mesStr] = ym.split('-');
  const idx = Number(mesStr) - 1;
  if (!anioStr || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${NOMBRES_MESES[idx]} ${anioStr}`;
}

function opcionesDeMes(mesActual: string): { valor: string; etiqueta: string }[] {
  const [anioStr, mesStr] = mesActual.split('-');
  const anio = Number(anioStr) || 2026;
  const mes = Number(mesStr) || 12;
  const valores = new Set<string>();
  // Últimos 3 meses hasta el mes actual (más el siguiente para planificación)
  for (let offset = -2; offset <= 1; offset++) {
    const d = new Date(Date.UTC(anio, mes - 1 + offset, 1));
    valores.add(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return [...valores]
    .sort()
    .map((valor) => ({ valor, etiqueta: etiquetaMes(valor) }));
}

interface PortalEcaProps {
  /** Quién ingresó: un usuario ECA ve siempre su ECA; la Secretaría y el Administrador eligen cuál mirar (HU-15 RF-02). */
  usuario: { rol: string; eca?: string | null };
}

export function PortalEca({ usuario }: PortalEcaProps) {
  const alcance = alcanceEca(usuario);
  const [empresasDisponibles, setEmpresasDisponibles] = useState<string[]>(EMPRESAS_INICIALES);
  const [ecaElegida, setEcaSeleccionada] = useState<string>(EMPRESAS_INICIALES[0]);
  // Un usuario ECA no elige: la ECA es la de su sesión (el servidor además ignora cualquier otra).
  const ecaSeleccionada = alcance.modo === 'propia' ? alcance.eca : ecaElegida;
  const [mesInicial] = useState<string>(() => mesActualBuenosAires());
  const [mesSeleccionado, setMesSeleccionado] = useState<string>(mesInicial);
  const meses = opcionesDeMes(mesInicial);
  const [cobertura, setCobertura] = useState<CoberturaEca | null>(null);
  const [maquinas, setMaquinas] = useState<MaquinaEca[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Cuando Secretaría o Admin abren Portal ECA, incorporamos también todas las ECAs reales creadas en «Usuarios y permisos».
  useEffect(() => {
    if (alcance.modo !== 'elegir') return;
    let activo = true;
    void fetchCatalogoResponsables().then((res) => {
      if (!activo || !res.ok || !res.data) return;
      const reales = res.data.eca.map((e) => e.nombre).filter(Boolean);
      if (reales.length === 0) return;
      const vistas = new Set<string>();
      const combinadas: string[] = [];
      for (const nombre of [...reales, ...EMPRESAS_INICIALES]) {
        const clave = nombre.trim().toLowerCase();
        if (!clave || vistas.has(clave)) continue;
        vistas.add(clave);
        combinadas.push(nombre.trim());
      }
      setEmpresasDisponibles(combinadas);
    });
    return () => {
      activo = false;
    };
  }, [alcance.modo]);

  const cargarDatos = async () => {
    if (alcance.modo === 'sin-eca') return;
    setCargando(true);
    setError(null);
    try {
      const [resCob, resMaq] = await Promise.all([
        fetchCoberturaEca(ecaSeleccionada, mesSeleccionado),
        fetchMaquinasEca(ecaSeleccionada, mesSeleccionado),
      ]);

      if (resCob.ok && resCob.data) {
        setCobertura(resCob.data);
      } else {
        setError(resCob.error || 'Error al obtener métricas de cobertura');
      }

      if (resMaq.ok && resMaq.data) {
        setMaquinas(resMaq.data);
      } else {
        setError(resMaq.error || 'Error al obtener máquinas de la ECA');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de comunicación');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarDatos();
  }, [ecaSeleccionada, mesSeleccionado]);

  if (alcance.modo === 'sin-eca') {
    return (
      <section className="portal-eca" aria-labelledby="portal-eca-titulo">
        <h2 id="portal-eca-titulo" className="portal-title">
          Portal de Cobertura y Monitoreo ECA
        </h2>
        <div className="alert alert-error" role="alert" data-testid="eca-sin-asignar">
          Tu usuario no tiene una ECA asignada: pedile al Administrador que la cargue.
        </div>
      </section>
    );
  }

  return (
    <section className="portal-eca" aria-labelledby="portal-eca-titulo">
      {/* Cabecera del Portal ECA */}
      <div className="portal-header">
        <div>
          <h2 id="portal-eca-titulo" className="portal-title">
            Portal de Cobertura y Monitoreo ECA
          </h2>
          <p className="portal-desc">
            Vista exclusiva para la Empresa Conservadora Aliada. Monitoreo en tiempo real de inspecciones y firmas AGC.
          </p>
        </div>

        <div className="read-only-badge" data-testid="badge-solo-lectura">
          Solo lectura
        </div>
      </div>

      {/* Selector de Empresa y Mes */}
      <div className="filter-card">
        <div className="filter-group">
          <label htmlFor="select-eca" className="filter-label">
            Empresa Conservadora (ECA):
          </label>
          {alcance.modo === 'propia' ? (
            <strong id="select-eca" data-testid="eca-propia">
              {alcance.eca}
            </strong>
          ) : (
            <select
              id="select-eca"
              className="filter-select"
              value={ecaSeleccionada}
              onChange={(e) => setEcaSeleccionada(e.target.value)}
              data-testid="select-eca"
            >
              {empresasDisponibles.map((eca) => (
                <option key={eca} value={eca}>
                  {eca}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="filter-group">
          <label htmlFor="select-mes" className="filter-label">
            Período / Mes:
          </label>
          <select
            id="select-mes"
            className="filter-select"
            value={mesSeleccionado}
            onChange={(e) => setMesSeleccionado(e.target.value)}
            data-testid="select-mes"
          >
            {meses.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.etiqueta}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
          <button className="btn-link" onClick={cargarDatos} style={{ marginLeft: '12px' }}>
            Reintentar
          </button>
        </div>
      )}

      {cargando ? (
        <div className="loading-box">Cargando métricas de cobertura y catálogo de flota…</div>
      ) : (
        <>
          {/* Alertas Críticas (Fuera de Servicio y Reparación Urgente) */}
          <AlertasCriticas maquinas={maquinas} puedeAcusar={puedeAcusarRemito(usuario)} puedeDespacharWhatsApp={puedeDespacharWhatsApp(usuario)} />

          {/* Criterio 1: Gráfico/Medidor de Cobertura */}
          {cobertura && <MedidorCobertura cobertura={cobertura} />}

          {/* Criterio 2: Listado de flota en MODO SOLO LECTURA sin opciones de edición */}
          <div className="catalogo-flota-section" data-testid="listado-solo-lectura">
            <div className="section-header-row">
              <h3 className="section-title">
                Flota Asignada a {ecaSeleccionada} ({maquinas.length} máquinas)
              </h3>
            </div>

            {maquinas.length === 0 ? (
              <div className="empty-box">
                No se registraron máquinas asociadas a esta conservadora en el período seleccionado.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="flota-table" data-testid="tabla-flota-eca">
                  <thead>
                    <tr>
                      <th>Código AGC</th>
                      <th>Ascensor</th>
                      <th>Edificio / Consorcio</th>
                      <th>RT Calle</th>
                      <th>Estado de Inspección</th>
                      <th>Certificación Legal AGC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {maquinas.map((m) => (
                      <tr key={m.id} data-testid={`fila-maquina-${m.id}`}>
                        <td>
                          <span className="agc-code">{m.codigoAGC}</span>
                        </td>
                        <td>
                          <strong>{m.nombre}</strong>
                          {m.estadoOperativo === 'Fuera de Servicio' && (
                            <span
                              className="badge badge-alerta-roja"
                              data-testid={`badge-alerta-${m.id}`}
                              style={{ display: 'inline-block', marginLeft: '6px' }}
                            >
                              🚨 Fuera de Servicio
                            </span>
                          )}
                          {m.confirmacionEstado === 'Pendiente de confirmación' && (
                            <span className="badge" data-testid={`badge-confirmacion-${m.id}`} style={{ display: 'inline-block', marginLeft: '6px' }}>
                              Pendiente de confirmación
                            </span>
                          )}
                          {m.estadoOperativo === 'Reparación Urgente' && (
                            <span
                              className="badge badge-alerta-naranja"
                              data-testid={`badge-alerta-${m.id}`}
                              style={{ display: 'inline-block', marginLeft: '6px' }}
                            >
                              ⚠️ Rep. Urgente
                            </span>
                          )}
                        </td>
                        <td>
                          <div>{m.edificio.direccion}</div>
                          <small className="text-muted">{m.edificio.consorcio}</small>
                        </td>
                        <td>{m.rtCalle}</td>
                        <td>
                          <span
                            className={`badge badge-${m.estado.toLowerCase().replace(/\s+/g, '-')}`}
                          >
                            {m.estado}
                          </span>
                        </td>
                        <td>
                          {m.visita?.autorizada ? (
                            <div className="autorizada-cell">
                              <span className="badge badge-autorizada">✓ Firmada AGC</span>
                              {m.visita.protocoloAGC && (
                                <small className="protocolo-code">
                                  {m.visita.protocoloAGC}
                                </small>
                              )}
                            </div>
                          ) : (
                            <span className="badge badge-pendiente-de-visita">
                              Pendiente de Firma
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
