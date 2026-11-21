import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccessGuard } from '../../common/auth/access.guard.js';
import type { Env } from '../../config/env.schema.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LOGIN_THROTTLER, LoginThrottlerGuard } from './login-throttler.guard.js';
import { SessionsService } from './sessions.service.js';

/**
 * Sign-in, sessions and the global AccessGuard. Global so other modules can
 * use SessionsService (e.g. to sign a user out when they are deactivated).
 */
@Global()
@Module({
  imports: [
    // In-memory counters: correct for the single API container (design §2,
    // no Redis). Counters reset when the API restarts.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [
          {
            name: LOGIN_THROTTLER,
            limit: config.get('LOGIN_RATE_LIMIT', { infer: true }),
            ttl: config.get('LOGIN_RATE_WINDOW_SECONDS', { infer: true }) * 1000,
          },
        ],
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, SessionsService, LoginThrottlerGuard, { provide: APP_GUARD, useClass: AccessGuard }],
  exports: [SessionsService],
})
export class AuthModule {}
