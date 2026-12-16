import React from 'react';
import { MapaBase } from './MapaBase';
import './mapa.css';

/**
 * El mapa para usar sin conexión, en la pestaña «Mapa sin conexión»: muestra el mapa base y deja bajarlo al celular con wifi para
 * usarlo después sin señal. Los mapas de las demás pantallas se apoyan en este mismo archivo.
 */
export function PanelMapaSinConexion(): React.JSX.Element {
  return (
    <section className="card panel-mapa" aria-labelledby="panel-mapa-titulo" data-testid="panel-mapa-sin-conexion">
      <div>
        <span className="neo-bento-kicker">MAPA · SIN CONEXIÓN</span>
        <h3 id="panel-mapa-titulo" className="portal-title">
          Mapa de la provincia para usar sin señal
        </h3>
        <p className="panel-mapa__nota">
          Bajalo una vez con wifi: aunque no tengas señal vas a ver todas las calles de CABA, el conurbano y La Plata, y las rutas, las localidades
          y la costa del resto de la provincia. Con conexión, lo que no está guardado se completa solo.
        </p>
      </div>
      <MapaBase testId="mapa-sistema" alto={380} ariaLabel="Mapa base de la provincia de Buenos Aires" gestosCooperativos />
    </section>
  );
}
