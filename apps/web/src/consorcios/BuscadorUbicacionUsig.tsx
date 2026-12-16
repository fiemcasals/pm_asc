import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CoincidenciaGeocodificacion,
  esDireccionGeocodificable,
  geocodificarDireccion,
  PuntoGeografico,
} from './consorcios';

interface BuscadorUbicacionUsigProps {
  direccion: string;
  /** Si está en true, busca automáticamente tras una breve pausa al escribir la dirección (salvo si el usuario ajustó el pin a mano). */
  automatico?: boolean;
  /** Cuando el usuario movió el pin manualmente, evitamos pisárselo automáticamente hasta que cambie la dirección o apriete el botón. */
  ubicacionManual?: boolean;
  onUbicacionEncontrada: (punto: PuntoGeografico, direccionNormalizada: string) => void;
}

const DEBOUNCE_MS = 700;

/**
 * Control de ubicación automática en el mapa de CABA usando USIG (HU-01 RF-07).
 * - Si encuentra 1 coincidencia exacta, ubica el pin solo y centra el mapa.
 * - Si hay varias coincidencias, ofrece botones para elegir la correcta con un clic.
 * - Si USIG no responde o no reconoce la dirección, nunca bloquea el formulario y permite marcar el pin a mano.
 */
export function BuscadorUbicacionUsig({
  direccion,
  automatico = true,
  ubicacionManual = false,
  onUbicacionEncontrada,
}: BuscadorUbicacionUsigProps) {
  const [buscando, setBuscando] = useState(false);
  const [confirmada, setConfirmada] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [sugerencias, setSugerencias] = useState<CoincidenciaGeocodificacion[]>([]);

  const pedidoRef = useRef(0);
  const ultimaBuscadaRef = useRef('');
  const callbackRef = useRef(onUbicacionEncontrada);
  callbackRef.current = onUbicacionEncontrada;

  const ejecutarBusqueda = useCallback(async (texto: string) => {
    const limpia = texto.trim();
    if (limpia.length < 3) {
      setAviso('Escribí una calle y altura de CABA para ubicarla automáticamente.');
      setConfirmada(null);
      setSugerencias([]);
      return;
    }

    const idPedido = ++pedidoRef.current;
    ultimaBuscadaRef.current = limpia.toLowerCase();
    setBuscando(true);
    setAviso(null);
    setConfirmada(null);
    setSugerencias([]);

    const res = await geocodificarDireccion(limpia);
    if (idPedido !== pedidoRef.current) return;

    setBuscando(false);

    if (res.estado === 'ok' && res.resultados.length === 1) {
      const unica = res.resultados[0];
      setConfirmada(unica.direccionNormalizada);
      callbackRef.current(unica.ubicacion, unica.direccionNormalizada);
      return;
    }

    if (res.estado === 'ok' && res.resultados.length > 1) {
      setSugerencias(res.resultados);
      setAviso('Encontramos varias direcciones posibles en CABA. Elegí la correcta:');
      return;
    }

    setAviso(
      res.mensaje ||
        'No se pudo ubicar la dirección automáticamente. Podés marcar o arrastrar el pin a mano en el mapa.',
    );
  }, []);

  // Búsqueda automática con debounce al tipear la dirección en alta de consorcio.
  useEffect(() => {
    if (!automatico || ubicacionManual) return;
    const limpia = direccion.trim();
    if (!esDireccionGeocodificable(limpia)) return;
    if (limpia.toLowerCase() === ultimaBuscadaRef.current) return;

    const timer = window.setTimeout(() => {
      void ejecutarBusqueda(limpia);
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [direccion, automatico, ubicacionManual, ejecutarBusqueda]);

  const elegirSugerencia = (item: CoincidenciaGeocodificacion) => {
    setSugerencias([]);
    setAviso(null);
    setConfirmada(item.direccionNormalizada);
    callbackRef.current(item.ubicacion, item.direccionNormalizada);
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '8px' }}
      data-testid="buscador-ubicacion-usig"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={buscando || direccion.trim().length < 3}
          onClick={() => void ejecutarBusqueda(direccion)}
          data-testid="btn-ubicar-direccion"
        >
          {buscando ? 'Buscando en CABA…' : '📍 Ubicar dirección en el mapa'}
        </button>
        <span className="text-muted" style={{ fontSize: '12.5px' }}>
          La búsqueda automática es solo para direcciones de CABA. Fuera de la Capital, marcá el punto con un clic en el mapa.
        </span>
      </div>

      {confirmada && (
        <div
          className="alert alert-success"
          role="status"
          style={{ display: 'block', padding: '8px 12px', fontSize: '13px', margin: 0 }}
          data-testid="ubicacion-encontrada-usig"
        >
          ✓ Ubicación encontrada: <strong>{confirmada}</strong> (podés arrastrar el pin si querés ajustar la cuadra).
        </div>
      )}

      {aviso && (
        <div
          className="alert alert-warning"
          role="status"
          style={{ display: 'block', padding: '8px 12px', fontSize: '13px', margin: 0 }}
          data-testid="aviso-geocodificacion"
        >
          {aviso}
        </div>
      )}

      {sugerencias.length > 0 && (
        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}
          role="group"
          aria-label="Direcciones sugeridas en CABA"
          data-testid="lista-sugerencias-usig"
        >
          {sugerencias.map((item, idx) => (
            <button
              key={item.direccionNormalizada}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => elegirSugerencia(item)}
              data-testid={`sugerencia-usig-${idx}`}
            >
              📍 {item.direccionNormalizada}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
