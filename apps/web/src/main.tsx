import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './styles.css';
import './neo.css';

/** Cada media hora: un deploy tarda eso en salir y no hace falta golpear más seguido. */
const CADA = 30 * 60 * 1000;

// Service worker: guarda la app en el dispositivo para que abra sin conexión.
registerSW({
  immediate: true,
  // La versión nueva sólo se buscaba al abrir la app de cero. El celular del RT queda
  // instalado y nunca se cierra del todo, y la pestaña de la secretaría queda abierta todo
  // el día: así, un deploy no llegaba hasta que alguien cerraba la app o borraba los datos
  // del sitio (que en el RT se lleva puesta la cola sin enviar). Con esto la busca sola.
  onRegisteredSW(_url, registro) {
    if (!registro) return;
    const buscar = () => {
      // Sin señal el update falla y Workbox lo loguea como error: en el campo es lo normal.
      if (navigator.onLine) void registro.update();
    };
    setInterval(buscar, CADA);
    // Volver a la app es cuando conviene mirar: cubre al que la dejó abierta desde antes del
    // deploy sin esperar a que caiga el intervalo.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') buscar();
    });
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
