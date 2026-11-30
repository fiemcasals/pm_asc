import { useEffect, useState } from 'react';
import { CONSULTA_CELULAR } from './movil';

const esCelular = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(CONSULTA_CELULAR).matches;

/** ¿La pantalla es de un celular (HU-19 RF-13)? Se actualiza sola si cambia el ancho (por ejemplo, al girar el aparato). */
export function useCelular(): boolean {
  const [celular, setCelular] = useState<boolean>(esCelular);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const consulta = window.matchMedia(CONSULTA_CELULAR);
    const alCambiar = () => setCelular(consulta.matches);
    alCambiar();
    consulta.addEventListener('change', alCambiar);
    return () => consulta.removeEventListener('change', alCambiar);
  }, []);

  return celular;
}
