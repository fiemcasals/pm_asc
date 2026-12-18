import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { UsuarioAutenticado } from '../auth/auth.types';
import { Roles, UsuarioActual } from '../auth/roles.guard';
import { mesEnZona } from '../semaforo/semaforo.logic';
import { EcaService } from './eca.service';
import { RemitoPdfService } from './remito-pdf.service';
import { CABECERAS_INFORME_REMITO, renderRemitoInforme } from './remito-informe';
import {
  AvisoSecretaria,
  AcuseReciboResponse,
  AlertasEcaResponse,
  CoberturaEcaResponse,
  MaquinaEca,
  RemitoTecnicoResponse,
} from './eca.types';

/**
 * Portal ECA (HU-15 RF-02). Las rutas piden sesión: un usuario ECA ve y descarga sólo lo de SU ECA (sale de la sesión: un header o
 * un parámetro con otra ECA se ignora); la Secretaría y el Administrador ven cualquier ECA, eligiéndola. El remito y el acuse
 * legal son de la ECA: los hace su usuario y queda a su nombre, no el que venga en la URL.
 */
@Controller('eca')
export class EcaController {
  constructor(
    private readonly ecaService: EcaService,
    private readonly remitoPdfService: RemitoPdfService,
  ) {}

  /** La ECA de un usuario con rol `eca` (de su sesión); `null` para la Secretaría y el Administrador, que eligen cuál mirar. */
  private ecaPropia(usuario: UsuarioAutenticado): string | null {
    if (usuario.rol !== 'eca') return null;
    if (!usuario.eca || usuario.eca.trim() === '') {
      throw new ForbiddenException('Tu usuario no tiene una ECA asignada: pedile al Administrador que la cargue.');
    }
    return usuario.eca;
  }

  @Get('cobertura')
  @Roles('eca', 'secretaria', 'administrador')
  async getCobertura(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Headers('x-eca-name') ecaHeaderName?: string,
    @Headers('x-eca-id') ecaHeaderId?: string,
    @Query('eca') ecaQuery?: string,
    @Query('mes') mesPedido?: string,
  ): Promise<CoberturaEcaResponse> {
    const mes = mesPedido || mesEnZona();
    const propia = this.ecaPropia(usuario);
    return this.ecaService.getCobertura(propia ?? (ecaHeaderName || ecaHeaderId || ecaQuery), mes, propia !== null);
  }

  @Get('maquinas')
  @Roles('eca', 'secretaria', 'administrador')
  async getMaquinas(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Headers('x-eca-name') ecaHeaderName?: string,
    @Headers('x-eca-id') ecaHeaderId?: string,
    @Query('eca') ecaQuery?: string,
    @Query('mes') mesPedido?: string,
  ): Promise<MaquinaEca[]> {
    const mes = mesPedido || mesEnZona();
    const propia = this.ecaPropia(usuario);
    return this.ecaService.getMaquinasFlota(propia ?? (ecaHeaderName || ecaHeaderId || ecaQuery), mes, propia !== null);
  }

  @Get('alertas')
  @Roles('eca', 'secretaria', 'administrador')
  async getAlertas(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Headers('x-eca-name') ecaHeaderName?: string,
    @Headers('x-eca-id') ecaHeaderId?: string,
    @Query('eca') ecaQuery?: string,
    @Query('mes') mesPedido?: string,
  ): Promise<AlertasEcaResponse> {
    const mes = mesPedido || mesEnZona();
    const propia = this.ecaPropia(usuario);
    const ecaCanonica = propia ?? this.ecaService.resolverEca(ecaHeaderName || ecaHeaderId || ecaQuery);
    const alertas = await this.ecaService.getAlertasCriticas(ecaCanonica, mes, propia !== null);
    return {
      eca: ecaCanonica,
      mes,
      totalAlertas: alertas.length,
      alertas,
    };
  }

  /** HU-10 RF-04: las alertas que la ECA no acusó en 48 horas (aviso a la Secretaría), con el edificio y la ECA. */
  @Get('avisos-secretaria')
  @Roles('secretaria', 'administrador')
  async getAvisosSecretaria(): Promise<AvisoSecretaria[]> {
    return this.ecaService.getAvisosSecretaria();
  }

  /** Sólo la ECA descarga su remito: la descarga registra el acuse de recibo legal a nombre de su usuario (el de la sesión). */
  @Get('remito/:alertaId')
  @Roles('eca')
  async descargarRemito(
    @Param('alertaId') alertaId: string,
    @UsuarioActual() sesion: UsuarioAutenticado,
    @Query('formato') queryFormato?: string,
    @Req() req?: Request,
    @Res() res?: Response,
  ): Promise<RemitoTecnicoResponse | void> {
    const remito = await this.ecaService.getRemitoTecnico(alertaId, sesion.usuario, { ecaPermitida: this.ecaPropia(sesion) ?? undefined });

    const accept = req?.headers['accept'];
    const esPdf =
      queryFormato === 'pdf' ||
      (typeof accept === 'string' && accept.includes('application/pdf'));

    if (esPdf) {
      const pdfBuffer = await this.remitoPdfService.generarPdf(remito);
      const filename = `remito-tecnico-${remito.codigoAGC || alertaId}-${alertaId}.pdf`;

      if (res) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${filename}"`,
        );
        res.setHeader('Content-Length', pdfBuffer.length);
        res.setHeader('x-acuse-fecha-hora', remito.acuseLegal.fechaHora);
        res.setHeader('x-acuse-usuario', encodeURIComponent(remito.acuseLegal.usuario));
        res.setHeader('x-codigo-agc', remito.codigoAGC);
        res.setHeader('x-alerta-id', remito.alertaId);
        res.end(pdfBuffer);
        return;
      }
      return;
    }

    // Por compatibilidad (APIs y pruebas existentes en formato JSON)
    if (res) {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="remito-tecnico-${alertaId}.json"`,
      );
      res.setHeader('Content-Type', 'application/json');
      res.json(remito);
      return;
    }

    return remito;
  }

  @Get('remito/:alertaId/informe')
  async verInformeMovil(
    @Param('alertaId') alertaId: string,
    @Res() res: Response,
  ): Promise<void> {
    // Sólo lectura: abrir este enlace no registra ningún acuse (HU-15 RF-02). El enlace con sesión o firmado llega con HU-11.
    const remito = await this.ecaService.getRemitoTecnico(alertaId, undefined, { registrarAcuse: false });

    for (const [nombre, valor] of Object.entries(CABECERAS_INFORME_REMITO)) res.setHeader(nombre, valor);
    res.send(renderRemitoInforme(remito));
  }

  /** Sólo la ECA acusa recibo, y queda a nombre del usuario de la sesión (un `usuario` en el cuerpo o en un header se ignora). */
  @Post('alertas/:alertaId/acuse')
  @Roles('eca')
  async registrarAcuse(
    @Param('alertaId') alertaId: string,
    @UsuarioActual() sesion: UsuarioAutenticado,
  ): Promise<AcuseReciboResponse> {
    return this.ecaService.registrarAcuseRecibo(alertaId, sesion.usuario, this.ecaPropia(sesion) ?? undefined);
  }
}
