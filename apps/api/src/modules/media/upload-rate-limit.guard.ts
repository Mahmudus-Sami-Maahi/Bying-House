import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { SlidingWindow } from '../../common/http/sliding-window.js';
import type { Env } from '../../config/env.schema.js';

export class UploadRateLimitedError extends AppError {
  constructor() {
    super(
      'UPLOAD_RATE_LIMITED',
      'Too many images were uploaded in a short time. Please wait a few minutes and try again.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/**
 * Per-admin limit on image uploads (defaults: 300 per 10 minutes), so a compromised or buggy
 * account cannot fill the disk or keep the server busy re-encoding images. A guard runs before
 * the upload interceptor, so a refused request is rejected before its file is read.
 */
@Injectable()
export class UploadRateLimitGuard implements CanActivate {
  private readonly window: SlidingWindow;

  constructor(config: ConfigService<Env, true>) {
    this.window = new SlidingWindow(
      config.get('MEDIA_UPLOAD_LIMIT', { infer: true }),
      config.get('MEDIA_UPLOAD_WINDOW_SECONDS', { infer: true }) * 1000,
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { admin?: { id: string } }>();
    // The access guard (global, runs first) has authenticated the admin.
    const key = request.admin?.id ?? request.clientIp ?? request.ip ?? 'unknown';
    const retryAfter = this.window.take(key);
    if (retryAfter === null) return true;
    http.getResponse<Response>().setHeader('Retry-After', String(retryAfter));
    throw new UploadRateLimitedError();
  }
}
