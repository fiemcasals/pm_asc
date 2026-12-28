import React from 'react';
import {
  ClaveRol,
  DatosResponsable,
  DirectorioRoles,
  FormularioRoles,
  ROLES_DE_TRABAJO,
  avisoDirectorioVacio,
  mismoNombre,
} from './roles';

interface CamposTernaProps {
  formulario: FormularioRoles;
  directorio: DirectorioRoles;
  onActualizar: (clave: ClaveRol, cambios: Partial<DatosResponsable>) => void;
  /** Prefijo para ids de inputs, evitando colisiones si se muestran dos formularios en la misma página. */
  prefijoId?: string;
  /** Por qué no se pudo leer el catálogo de usuarios, si falló: se avisa en el desplegable que quedó vacío. */
  errorCatalogo?: string | null;
}

/**
 * Selector reutilizable de la Terna (RT de Calle, Firmante AGC y ECA) conectado a los usuarios reales
 * de «Usuarios y permisos» (HU-20 RF-02 y RF-03). Se usa en «Asignación de Roles de Trabajo» y en «Alta de Consorcio».
 */
export function CamposTerna({
  formulario,
  directorio,
  onActualizar,
  prefijoId = '',
  errorCatalogo = null,
}: CamposTernaProps) {
  const idDe = (base: string) => (prefijoId ? `${prefijoId}-${base}` : base);

  const seleccionar = (clave: ClaveRol, nombre: string) => {
    const elegido = directorio[clave].find((p) => p.nombre === nombre);
    if (elegido) {
      onActualizar(clave, {
        nombre: elegido.nombre,
        telefono: elegido.telefono,
        email: elegido.email,
      });
    } else {
      onActualizar(clave, { nombre: '', telefono: '', email: '' });
    }
  };

  return (
    <>
      {ROLES_DE_TRABAJO.map(({ clave, etiqueta }) => {
        const datos = formulario[clave];
        const opciones = directorio[clave];
        const usuariosReales = opciones.filter((o) => o.esUsuarioDelSistema);
        const historicos = opciones.filter((o) => !o.esUsuarioDelSistema);
        const enDirectorio = opciones.find((p) => mismoNombre(p.nombre, datos.nombre));
        const sinContacto = Boolean(datos.nombre.trim()) && !datos.telefono.trim() && !datos.email.trim();
        const avisoVacio = avisoDirectorioVacio(etiqueta, usuariosReales.length > 0, errorCatalogo);
        const textoSinVincular =
          Boolean(datos.nombre.trim()) &&
          usuariosReales.length > 0 &&
          (!enDirectorio || !enDirectorio.esUsuarioDelSistema);

        return (
          <fieldset key={clave} className="fieldset-section">
            <legend className="fieldset-legend">{etiqueta}</legend>

            <div className="form-field">
              <label htmlFor={idDe(`selector-${clave}`)} className="field-label">
                Responsable
              </label>
              <select
                id={idDe(`selector-${clave}`)}
                className="field-input"
                value={enDirectorio?.nombre ?? ''}
                onChange={(e) => seleccionar(clave, e.target.value)}
                data-testid={idDe(`selector-${clave}`)}
              >
                <option value="">+ Persona nueva (escribir a mano)</option>
                {usuariosReales.length > 0 && (
                  <optgroup label="Usuarios del sistema">
                    {usuariosReales.map((p) => (
                      <option key={`usr-${p.nombre}`} value={p.nombre}>
                        {p.etiqueta}
                      </option>
                    ))}
                  </optgroup>
                )}
                {historicos.length > 0 && (
                  <optgroup label="Otros nombres ya usados">
                    {historicos.map((p) => (
                      <option key={`hist-${p.nombre}`} value={p.nombre}>
                        {p.etiqueta}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {avisoVacio && (
              <p
                className="field-help"
                style={{ color: '#f59e0b', marginTop: '4px', marginBottom: '8px' }}
                data-testid={idDe(`aviso-directorio-vacio-${clave}`)}
                role="alert"
              >
                ⚠ {avisoVacio}
              </p>
            )}

            {enDirectorio?.esUsuarioDelSistema && (
              <p
                className="field-help"
                style={{ color: '#22c55e', marginTop: '4px', marginBottom: '8px' }}
                data-testid={idDe(`vinculo-ok-${clave}`)}
              >
                ✓ Vinculado a la cuenta del sistema: <strong>{enDirectorio.etiqueta}</strong> (verá este edificio en su portal).
              </p>
            )}

            {textoSinVincular && (
              <p
                className="field-help"
                style={{ color: '#f59e0b', marginTop: '4px', marginBottom: '8px' }}
                data-testid={idDe(`aviso-sin-vincular-${clave}`)}
              >
                ⚠ Este nombre no coincide con un usuario de «Usuarios y permisos»: elegilo de la lista de arriba para que vea este edificio en su portal.
              </p>
            )}

            {sinContacto && (
              <p
                className="field-help"
                style={{ color: '#f59e0b', marginTop: '0', marginBottom: '8px' }}
                data-testid={idDe(`aviso-sin-contacto-${clave}`)}
              >
                Completá al menos un teléfono o un email para poder guardar este responsable.
              </p>
            )}

            <div className="form-grid-3">
              <div className="form-field">
                <label htmlFor={idDe(`nombre-${clave}`)} className="field-label">
                  {clave === 'eca' ? 'Empresa ECA *' : 'Usuario / Nombre *'}
                </label>
                <input
                  id={idDe(`nombre-${clave}`)}
                  type="text"
                  className="field-input"
                  value={datos.nombre}
                  onChange={(e) => onActualizar(clave, { nombre: e.target.value })}
                  data-testid={idDe(`nombre-${clave}`)}
                />
              </div>
              <div className="form-field">
                <label htmlFor={idDe(`telefono-${clave}`)} className="field-label">
                  Teléfono
                </label>
                <input
                  id={idDe(`telefono-${clave}`)}
                  type="tel"
                  className="field-input"
                  value={datos.telefono}
                  onChange={(e) => onActualizar(clave, { telefono: e.target.value })}
                  data-testid={idDe(`telefono-${clave}`)}
                />
              </div>
              <div className="form-field">
                <label htmlFor={idDe(`email-${clave}`)} className="field-label">
                  Email
                </label>
                <input
                  id={idDe(`email-${clave}`)}
                  type="email"
                  className="field-input"
                  value={datos.email}
                  onChange={(e) => onActualizar(clave, { email: e.target.value })}
                  data-testid={idDe(`email-${clave}`)}
                />
              </div>
            </div>
          </fieldset>
        );
      })}
    </>
  );
}
