import { Body, Controller, Get, HttpCode, Param, Post, Put, Req, Res } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AuthService, DURACION_REFRESCO_MS, LoginBloqueadoException, ResultadoSesion } from './auth.service';
import {
  UsuarioAutenticado,
  UsuarioConContacto,
  UsuarioListado,
  UsuarioSesion,
} from './auth.types';
import {
  validarContacto,
  validarZona,
  validarLogin,
  validarNuevoUsuario,
  validarPedidoRecupero,
  validarRestablecimiento,
  validarTelefono,
} from './auth.validation';
import { Roles, UsuarioActual } from './roles.guard';

/** Cookie del token de refresco: sólo la lee el servidor y sólo viaja a /api/auth. */
export const COOKIE_REFRESCO = 'mant_refresh';
const OPCIONES_COOKIE: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api/auth',
};

function leerCookie(req: Request, nombre: string): string | undefined {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [clave, ...valor] = parte.trim().split('=');
    if (clave === nombre) return decodeURIComponent(valor.join('='));
  }
  return undefined;
}

interface RespuestaSesion {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  usuario: UsuarioSesion;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<RespuestaSesion> {
    const { usuario, password } = validarLogin(body);
    try {
      return this.responder(await this.auth.login(usuario, password), res);
    } catch (err) {
      if (err instanceof LoginBloqueadoException) res.setHeader('Retry-After', String(err.segundosRestantes));
      throw err;
    }
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<RespuestaSesion> {
    try {
      return this.responder(await this.auth.refrescar(leerCookie(req, COOKIE_REFRESCO)), res);
    } catch (err) {
      res.clearCookie(COOKIE_REFRESCO, OPCIONES_COOKIE);
      throw err;
    }
  }

  /**
   * "Olvidé mi contraseña": manda el enlace por mail. Responde 204 siempre, exista o no la
   * cuenta, para no delatar qué usuarios están registrados.
   */
  @Post('recuperar')
  @HttpCode(204)
  async recuperar(@Body() body: unknown): Promise<void> {
    await this.auth.pedirRecupero(validarPedidoRecupero(body));
  }

  /** Elige la contraseña nueva con el token del mail. */
  @Post('restablecer')
  @HttpCode(204)
  async restablecer(@Body() body: unknown): Promise<void> {
    const { token, password } = validarRestablecimiento(body);
    await this.auth.restablecer(token, password);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.cerrarSesion(leerCookie(req, COOKIE_REFRESCO));
    res.clearCookie(COOKIE_REFRESCO, OPCIONES_COOKIE);
  }

  @Get('me')
  @Roles()
  perfil(@UsuarioActual() usuario: UsuarioAutenticado): Promise<UsuarioSesion> {
    return this.auth.perfil(usuario.id);
  }

  private responder(sesion: ResultadoSesion, res: Response): RespuestaSesion {
    res.cookie(COOKIE_REFRESCO, sesion.refreshToken, { ...OPCIONES_COOKIE, maxAge: DURACION_REFRESCO_MS });
    res.setHeader('Cache-Control', 'no-store');
    return { accessToken: sesion.accessToken, tokenType: 'Bearer', expiresIn: sesion.expiresIn, usuario: sesion.usuario };
  }
}

/** Alta de usuarios: sólo el Administrador. */
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  @Roles('administrador')
  listar(): Promise<UsuarioListado[]> {
    return this.auth.listarUsuarios();
  }

  @Post()
  @Roles('administrador')
  crear(@Body() body: unknown): Promise<UsuarioListado> {
    return this.auth.crearUsuario(validarNuevoUsuario(body));
  }

  /** El usuario con su teléfono y email de contacto. */
  @Get(':id')
  @Roles('administrador')
  uno(@Param('id') id: string): Promise<UsuarioConContacto> {
    return this.auth.usuarioConContacto(id);
  }

  /** Carga o edita el teléfono y el email de un RT de Calle (lo que se copia a la terna al reasignarle un edificio). */
  @Put(':id/contacto')
  @Roles('administrador')
  contacto(@Param('id') id: string, @Body() body: unknown): Promise<UsuarioConContacto> {
    return this.auth.guardarContacto(id, validarContacto(body));
  }

  /** Carga, edita o borra el teléfono de un usuario de cualquier rol, sin tocar su email (HU-20 RF-03). */
  @Put(':id/telefono')
  @Roles('administrador')
  telefono(@Param('id') id: string, @Body() body: unknown): Promise<UsuarioListado> {
    return this.auth.guardarTelefono(id, validarTelefono(body));
  }

  /** Carga o borra la zona de un RT de Calle (HU-16 RF-01). */
  @Put(':id/zona')
  @Roles('administrador')
  zona(@Param('id') id: string, @Body() body: unknown): Promise<UsuarioConContacto> {
    return this.auth.guardarZona(id, validarZona(body));
  }

  /** Corta todas las sesiones del usuario (celular perdido, RT que deja la empresa). */
  @Post(':id/revocar-sesiones')
  @HttpCode(204)
  @Roles('administrador')
  revocar(@Param('id') id: string): Promise<void> {
    return this.auth.revocarSesiones(id);
  }
}

/** Aviso de uso de ubicación (Ley 25.326): el texto vigente y su aceptación. */
@Controller('consentimientos/ubicacion')
export class ConsentimientoController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  texto(): { version: string; titulo: string; parrafos: string[] } {
    return this.auth.textoConsentimiento();
  }

  @Post()
  @Roles()
  aceptar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() body: { version?: unknown } | undefined,
  ): Promise<{ version: string; aceptadoEn: string }> {
    return this.auth.aceptarConsentimiento(usuario.id, body?.version);
  }
}
