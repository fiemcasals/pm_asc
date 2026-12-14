import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AlertasCriticas } from '../eca/AlertasCriticas';
import type { MaquinaEca } from '../eca/eca';
import {
  confirmarParadaFirmante,
  fetchParadasFirmante,
  formatearTituloMaquina,
  rechazarParadaFirmante,
  type MaquinaAsignada,
  type ReporteParadaFirmante,
} from './firmante';
import { ModalAuditoria } from './ModalAuditoria';
import { TarjetaMaquina } from './PortalFirmante';

const maquinaBase: MaquinaAsignada = {
  id: 'MAQ-1',
  codigoAGC: 'M1',
  tipo: 'traccion',
  nombre: 'M1: Ascensor Principal Tracción',
  edificio: { id: 'EDF-1', direccion: 'Av. Callao 450, CABA', administracion: 'Admin', consorcio: 'Consorcio Callao' },
  eca: 'ECA Test S.R.L.',
  rtCalle: 'rt.beto',
  firmanteId: 'F-1',
  firmanteUsername: 'demo.firmante',
  mes: '2026-12',
  estado: 'Recorrida',
  visita: {
    id: 'VIS-1',
    fecha: '2026-12-14T10:00:00Z',
    inspector: 'rt.beto',
    estado: 'Recorrida',
    fotosObligatorias: { cables: 'data:image/png;base64,AAA', frente: 'data:image/png;base64,BBB' },
    firmaEncargado: 'data:image/png;base64,CCC',
    nombreEncargado: 'Jorge Encargado (Encargado)',
    autorizada: false,
  },
};

const paradaPendiente: ReporteParadaFirmante = {
  id: 'PAR-1',
  maquinaId: 'MAQ-1',
  codigoAGC: 'M1',
  edificio: 'Consorcio Callao',
  eca: 'ECA Test S.R.L.',
  estadoMarcado: 'Fuera de Servicio',
  causa: 'Fuga crítica en pistón hidráulico',
  confirmacion: 'Pendiente de confirmación',
  reportadoPor: 'rt.beto',
  fecha: '2026-12-14T10:00:00Z',
};

describe('HU-20 RF-05: paradas en Portal Firmante, ModalAuditoria y singular/plural ECA', () => {
  it('formatearTituloMaquina evita duplicar el prefijo M1: M1:', () => {
    expect(formatearTituloMaquina('M1', 'M1: Ascensor Principal')).toBe('M1: Ascensor Principal');
    expect(formatearTituloMaquina('M2', 'Ascensor Servicio')).toBe('M2: Ascensor Servicio');
    expect(formatearTituloMaquina('M1', 'M1')).toBe('M1');
  });

  it('TarjetaMaquina muestra alerta Fuera de Servicio y botones Confirmar/Rechazar para el Firmante', () => {
    const html = renderToString(
      React.createElement(TarjetaMaquina, {
        m: { ...maquinaBase, estadoOperativo: 'Fuera de Servicio', confirmacionEstado: 'Pendiente de confirmación' },
        puedeFirmar: true,
        onSeleccionar: () => undefined,
        paradaActiva: paradaPendiente,
        onConfirmarParada: async () => undefined,
        onRechazarParada: async () => undefined,
      }),
    );

    expect(html).toContain('data-testid="parada-card-MAQ-1"');
    expect(html).toContain('Fuera de Servicio');
    expect(html).toContain('Fuga crítica en pistón hidráulico');
    expect(html).toContain('Pendiente de confirmación');
    expect(html).toContain('data-testid="btn-confirmar-parada-MAQ-1"');
    expect(html).toContain('data-testid="btn-rechazar-parada-MAQ-1"');
  });

  it('TarjetaMaquina en modo lectura (Secretaría/Admin) muestra la parada pero oculta botones de confirmación', () => {
    const html = renderToString(
      React.createElement(TarjetaMaquina, {
        m: { ...maquinaBase, estadoOperativo: 'Fuera de Servicio', confirmacionEstado: 'Pendiente de confirmación' },
        puedeFirmar: false,
        onSeleccionar: () => undefined,
        paradaActiva: paradaPendiente,
        onConfirmarParada: async () => undefined,
        onRechazarParada: async () => undefined,
      }),
    );

    expect(html).toContain('data-testid="parada-card-MAQ-1"');
    expect(html).not.toContain('data-testid="btn-confirmar-parada-MAQ-1"');
    expect(html).not.toContain('data-testid="btn-rechazar-parada-MAQ-1"');
  });

  it('ModalAuditoria no duplica M1: M1: y muestra la firma sobre fondo blanco', () => {
    const html = renderToString(
      React.createElement(ModalAuditoria, {
        maquina: maquinaBase,
        onClose: () => undefined,
        onAutorizar: async () => undefined,
      }),
    );

    const texto = html.replace(/<!-- -->/g, '');
    expect(texto).toContain('Auditoría Técnica — M1: Ascensor Principal Tracción');
    expect(texto).not.toContain('M1: M1:');
    expect(html).toContain('data-testid="firma-preview-box"');
    expect(html).toContain('background:#ffffff');
  });

  it('AlertasCriticas usa singular para 1 equipo y plural para 2 o más', () => {
    const baseEca: MaquinaEca = {
      id: 'MAQ-A',
      codigoAGC: 'M1',
      nombre: 'M1: Ascensor A',
      edificio: { id: 'E1', direccion: 'Av. Callao 100', administracion: 'Adm', consorcio: 'C1' },
      eca: 'ECA Test',
      rtCalle: 'rt.beto',
      mes: '2026-12',
      estado: 'Pendiente de Visita',
      estadoOperativo: 'Fuera de Servicio',
      alertaCritica: {
        id: 'ALT-1',
        tipo: 'FUERA_DE_SERVICIO',
        titulo: 'FUERA DE SERVICIO',
        motivo: 'Parada',
        fechaDeteccion: '2026-12-14T10:00:00Z',
        remitoUrl: '/api/eca/remito/ALT-1',
        acuseRecibo: null,
      },
      visita: null,
    };

    const uno = renderToString(React.createElement(AlertasCriticas, { maquinas: [baseEca] }));
    expect(uno).toContain('1 equipo requiere intervención inmediata');
    expect(uno).not.toContain('1 equipos requieren');

    const dos = renderToString(
      React.createElement(AlertasCriticas, { maquinas: [baseEca, { ...baseEca, id: 'MAQ-B', codigoAGC: 'M2' }] }),
    );
    expect(dos).toContain('2 equipos requieren intervención inmediata');
  });

  it('clientes de paradas llaman a /api/paradas, /confirmar y /rechazar', async () => {
    const calls: { url: string; method?: string; body?: string }[] = [];
    const fakeFetch = async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method, body: typeof init?.body === 'string' ? init.body : undefined });
      return new Response(JSON.stringify(url === '/api/paradas' ? [paradaPendiente] : { ...paradaPendiente, confirmacion: 'Confirmado' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const lista = await fetchParadasFirmante(fakeFetch);
    expect(lista.ok).toBe(true);
    expect(lista.data).toHaveLength(1);

    const conf = await confirmarParadaFirmante('PAR-1', fakeFetch);
    expect(conf.ok).toBe(true);

    const rech = await rechazarParadaFirmante('PAR-1', 'Equipo ya reparado', fakeFetch);
    expect(rech.ok).toBe(true);

    expect(calls).toEqual([
      { url: '/api/paradas', method: undefined, body: undefined },
      { url: '/api/paradas/PAR-1/confirmar', method: 'POST', body: undefined },
      { url: '/api/paradas/PAR-1/rechazar', method: 'POST', body: JSON.stringify({ motivo: 'Equipo ya reparado' }) },
    ]);
  });
});
