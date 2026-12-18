import { escaparHtml, FOTO_VALIDA } from '../avisos/informe-publico';
import { RemitoTecnicoResponse } from './eca.types';

/**
 * El informe del remito que se abre desde el enlace (HU-15 RF-02), sin sesión. Casi todo lo que muestra lo escribe una persona
 * (la causa de una parada, las observaciones del checklist, los nombres del edificio y del equipo): por eso cada dato se escapa
 * antes de entrar al HTML, y la foto sólo se muestra si es una URL http(s), una ruta de la API o una imagen en data URL.
 */
export function renderRemitoInforme(remito: RemitoTecnicoResponse): string {
  const e = (texto: unknown): string => escaparHtml(String(texto ?? ''));

  const checklistHtml = remito.checklist
    ? `
      <div style="margin-top: 18px; border: 1px solid #fed7aa; border-radius: 8px; overflow: hidden;">
        <div style="background: #fff7ed; padding: 10px 14px; font-weight: bold; color: #9a3412;">
          📋 Checklist de Seguridad Inspeccionado
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 0.9rem;">
          ${remito.checklist
            .map(
              (item) => `
            <tr style="border-top: 1px solid #fed7aa;">
              <td style="padding: 8px 12px; font-weight: 600;">${e(item.item)}</td>
              <td style="padding: 8px 12px; color: #b91c1c; font-weight: bold;">⚠️ ${e(item.estado)}</td>
              <td style="padding: 8px 12px; color: #475569;">${e(item.observaciones)}</td>
            </tr>
          `,
            )
            .join('')}
        </table>
      </div>
      `
    : '';

  const foto = remito.fotografiaCabinaTrabada;
  const fotoHtml =
    foto && FOTO_VALIDA.test(foto)
      ? `
      <div style="margin: 18px 0; text-align: center;">
        <img src="${e(foto)}" alt="Foto de la falla" style="max-width: 100%; border-radius: 8px; border: 2px solid #b91c1c; max-height: 280px; object-fit: cover;" />
        <div style="font-size: 0.8rem; color: #64748b; margin-top: 4px;">📷 Registro fotográfico de inspección técnica</div>
      </div>
      `
      : '';

  const acuse = remito.acuseLegal.registrado
    ? `✓ <strong>Acuse legal:</strong> Registrado el ${e(new Date(remito.acuseLegal.fechaHora).toLocaleString('es-AR'))} por ${e(remito.acuseLegal.usuario)}`
    : '<strong>Acuse legal:</strong> pendiente: lo registra la ECA al descargar el remito';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Informe Técnico ${e(remito.codigoAGC)} - MAICON S.R.L.</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; margin: 0; padding: 16px; color: #1e293b; }
    .container { overflow-wrap: anywhere; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; padding: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
    .header { border-bottom: 2px solid #b91c1c; padding-bottom: 12px; margin-bottom: 16px; }
    .title { color: #991b1b; margin: 0 0 6px 0; font-size: 1.25rem; font-weight: 800; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 4px; font-weight: bold; font-size: 0.8rem; background: #fee2e2; color: #991b1b; border: 1px solid #f87171; }
    .card { background: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; padding: 14px; margin: 14px 0; }
    .footer { margin-top: 20px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 0.8rem; color: #64748b; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">MAICON S.R.L. — REPORTE OFICIAL AGC</div>
      <h1 class="title">${e(remito.titulo)}</h1>
      <div><strong>Equipo:</strong> ${e(remito.codigoAGC)} - ${e(remito.nombreMaquina)}</div>
      <div><strong>Edificio:</strong> ${e(remito.edificio.direccion)} (${e(remito.edificio.consorcio)})</div>
      <div><strong>Conservadora (ECA):</strong> ${e(remito.eca)}</div>
    </div>

    <div class="card">
      <div style="font-weight: bold; color: #9f1239; margin-bottom: 6px;">DIAGNÓSTICO DE LA FALLA:</div>
      <div>${e(remito.motivo)}</div>
    </div>

    ${fotoHtml}
    ${checklistHtml}

    <div class="footer">
      <div>${acuse}</div>
      <div style="margin-top: 4px;">Protocolo digital respaldado conforme ley de conservación y transporte vertical.</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Segunda defensa: aunque algún dato se escapara mal, el navegador no ejecuta nada en esta página. Sin scripts, sin formularios,
 * sin que otra página la incruste; sólo estilos propios e imágenes de la API, de https o en data URL.
 */
export const CABECERAS_INFORME_REMITO: Record<string, string> = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https: http: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
