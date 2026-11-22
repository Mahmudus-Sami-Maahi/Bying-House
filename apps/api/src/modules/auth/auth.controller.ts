import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { TooManyPasswordAttemptsError } from './auth.errors.js';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import { Authenticated, Client, type ClientInfo, CurrentAdmin, Public } from '../../common/auth/decorators.js';
import { NotFoundError } from '../../common/errors/app-error.js';
import { LoginThrottlerGuard } from './login-throttler.guard.js';
import {
  changePasswordSchema,
  type ChangePasswordBody,
  loginResponseSchema,
  loginSchema,
  type LoginBody,
  meResponseSchema,
  sessionsResponseSchema,
  uuidParam,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import { SessionsService } from './sessions.service.js';

@ApiTags('Admin: authentication')
@Controller('admin/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
  ) {}

  @Post('login')
  @Public()
  @UseGuards(LoginThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in with email and password',
    description:
      'Returns a session token. Called server-side by Next.js, which forwards the visitor IP in `X-Client-Ip` ' +
      'together with `X-Internal-Key`. Rate-limited per client IP; 5 wrong passwords in a row lock the account for 15 minutes.',
    operationId: 'adminLogin',
  })
  @ApiOkResponse({ standardSchema: loginResponseSchema })
  @ApiUnauthorizedResponse({
    description: 'INVALID_CREDENTIALS (same response for every failure reason)',
  })
  @ApiTooManyRequestsResponse({
    description: 'RATE_LIMITED: too many attempts from this IP',
  })
  login(@Body({ schema: loginSchema }) body: LoginBody, @Client() client: ClientInfo) {
    return this.auth.login(body.email, body.password, client);
  }

  @Post('logout')
  @Authenticated()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Sign out (ends the current session)',
    operationId: 'adminLogout',
  })
  @ApiNoContentResponse()
  async logout(@CurrentAdmin() admin: AuthenticatedAdmin): Promise<void> {
    await this.auth.logout(admin);
  }

  @Get('me')
  @Authenticated()
  @ApiOperation({
    summary: 'The signed-in admin and their permissions',
    operationId: 'adminMe',
  })
  @ApiOkResponse({ standardSchema: meResponseSchema })
  me(@CurrentAdmin() admin: AuthenticatedAdmin) {
    return this.auth.profile(admin);
  }

  @Post('change-password')
  @Authenticated()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Change your own password',
    description: 'Signs out all your other sessions; the current one stays signed in.',
    operationId: 'adminChangePassword',
  })
  @ApiNoContentResponse()
  @ApiUnprocessableEntityResponse({
    description: 'VALIDATION_FAILED, WRONG_CURRENT_PASSWORD or PASSWORD_TOO_WEAK',
  })
  @ApiTooManyRequestsResponse({ description: 'TOO_MANY_ATTEMPTS (5 wrong current passwords per 15 minutes); see Retry-After' })
  async changePassword(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body({ schema: changePasswordSchema }) body: ChangePasswordBody,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    try {
      await this.auth.changePassword(admin, body.currentPassword, body.newPassword);
    } catch (error) {
      if (error instanceof TooManyPasswordAttemptsError) res.setHeader('Retry-After', String(error.retryAfterSeconds));
      throw error;
    }
  }

  @Get('sessions')
  @Authenticated()
  @ApiOperation({
    summary: 'Your active sessions (devices)',
    operationId: 'adminListSessions',
  })
  @ApiOkResponse({ standardSchema: sessionsResponseSchema })
  async listSessions(@CurrentAdmin() admin: AuthenticatedAdmin) {
    const sessions = await this.sessions.listActive(admin.id);
    return sessions.map((s) => ({ ...s, current: s.id === admin.sessionId }));
  }

  @Delete('sessions/:id')
  @Authenticated()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Sign out one of your sessions',
    operationId: 'adminRevokeSession',
  })
  @ApiNoContentResponse()
  async revokeSession(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', { schema: uuidParam }) id: string,
  ): Promise<void> {
    const revoked = await this.sessions.revokeOwn(admin.id, id);
    if (!revoked) throw new NotFoundError('Session not found.');
  }
}
