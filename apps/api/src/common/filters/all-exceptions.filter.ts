import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AppError, type ErrorDetail } from '../errors/app-error.js';
import { HTTP_STATUS_CODES, type ErrorResponseBody } from '../errors/error-response.js';
import { currentRequestId } from '../request-context.js';

interface NormalizedError {
  status: number;
  code: string;
  message: string;
  details?: ErrorDetail[];
}

const GENERIC_SERVER_MESSAGE = 'An unexpected error occurred. Please try again later.';

/**
 * Turns every thrown value into the standard error envelope:
 * `{ error: { code, message, details?, requestId } }`.
 * Server errors are logged with their stack; their internals never reach the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<unknown>();
    const requestId = currentRequestId();

    // Health checks keep Terminus' own body, which tools and Docker expect.
    if (isTerminusResult(exception)) {
      httpAdapter.reply(response, exception.getResponse(), exception.getStatus());
      return;
    }

    const normalized = normalize(exception);

    if (normalized.status >= 500) {
      this.logger.error(
        `${normalized.code}: ${describe(exception)}`,
        safeStack(exception),
        { requestId },
      );
    }

    const body: ErrorResponseBody = {
      error: {
        code: normalized.code,
        message: normalized.message,
        ...(normalized.details?.length ? { details: normalized.details } : {}),
        ...(requestId ? { requestId } : {}),
      },
    };
    // A temporary outage: tell clients (and the website) when it is worth trying again.
    if (normalized.status === 503) httpAdapter.setHeader(response, 'Retry-After', '30');
    httpAdapter.reply(response, body, normalized.status);
  }
}

function normalize(exception: unknown): NormalizedError {
  if (exception instanceof AppError) {
    return {
      status: exception.status,
      code: exception.code,
      message: exception.message,
      details: exception.details,
    };
  }

  // Request-body errors (malformed JSON, wrong charset or encoding, body too large) come from
  // body-parser; Nest 12 wraps them in an HttpException with the original as `cause`. Their own
  // text quotes parts of the body, so a fixed message per status is sent instead (Phase 12).
  const parser = bodyParserError(exception);
  if (parser) return parser;

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    return {
      status,
      code: HTTP_STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED'),
      message: status >= 500 ? GENERIC_SERVER_MESSAGE : httpExceptionMessage(exception),
    };
  }

  const prisma = prismaError(exception);
  if (prisma) {
    return prisma;
  }

  return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: 'INTERNAL_ERROR', message: GENERIC_SERVER_MESSAGE };
}

function httpExceptionMessage(exception: HttpException): string {
  const body = exception.getResponse();
  if (typeof body === 'string') return body;
  const message = (body as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.join('; ');
  return exception.message;
}

const BODY_ERROR_MESSAGES: Record<number, string> = {
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'The request body is too large.',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'The request body uses an unsupported charset or encoding. Send UTF-8 JSON.',
};

/** body-parser / raw-body errors are http-errors with a `type` such as "entity.parse.failed". */
function bodyParserError(exception: unknown): NormalizedError | undefined {
  const candidates = [exception, exception instanceof Error ? exception.cause : undefined];
  for (const candidate of candidates) {
    if (typeof candidate !== 'object' || candidate === null) continue;
    const { type, status, statusCode } = candidate as { type?: unknown; status?: unknown; statusCode?: unknown };
    const code = typeof status === 'number' ? status : statusCode;
    const isBodyError = typeof type === 'string' && /^(entity|charset|encoding|request|stream|parameters)\./.test(type);
    // Inflate (gzip) failures carry no type, only the 400 status of http-errors.
    const zlibCode = (candidate as { code?: unknown }).code;
    const isInflateError = typeof zlibCode === 'string' && zlibCode.startsWith('Z_');
    if ((isBodyError || isInflateError) && typeof code === 'number' && code >= 400 && code < 500) {
      return {
        status: code,
        code: HTTP_STATUS_CODES[code] ?? 'BAD_REQUEST',
        message: BODY_ERROR_MESSAGES[code] ?? 'The request body could not be read. Send valid JSON.',
      };
    }
  }
  return undefined;
}

/**
 * Prisma codes and driver-adapter error kinds that mean "the database cannot
 * be reached right now": P1001 unreachable, P1002 timeout, P1008 operation
 * timeout, P1017 connection closed, P2024 connection-pool timeout.
 */
const DB_UNAVAILABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024']);
const DB_UNAVAILABLE_KINDS = new Set([
  'DatabaseNotReachable',
  'ConnectionClosed',
  'SocketTimeout',
  'TooManyConnections',
  'DatabaseDoesNotExist',
]);

/** Maps Prisma errors by their documented codes, without importing generated types. */
function prismaError(exception: unknown): NormalizedError | undefined {
  if (!(exception instanceof Error)) return undefined;

  if (exception.name === 'PrismaClientKnownRequestError') {
    const code = (exception as Error & { code?: string }).code;
    const kind = (exception as Error & { meta?: { driverAdapterError?: { cause?: { kind?: string } } } }).meta?.driverAdapterError
      ?.cause?.kind;
    // The database is down or overloaded (Phase 11): a temporary condition, not a bug.
    if ((code && DB_UNAVAILABLE_CODES.has(code)) || (kind && DB_UNAVAILABLE_KINDS.has(kind))) {
      return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'The service is temporarily unavailable. Please try again shortly.' };
    }
    switch (code) {
      case 'P2002':
        return { status: 409, code: 'DUPLICATE', message: 'A record with the same unique value already exists.' };
      case 'P2003':
        return { status: 409, code: 'CONFLICT', message: 'The record is still referenced by other data.' };
      case 'P2025':
        return { status: 404, code: 'NOT_FOUND', message: 'The requested resource was not found.' };
      default:
        return undefined;
    }
  }

  if (exception.name === 'PrismaClientInitializationError') {
    return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'The service is temporarily unavailable.' };
  }

  return undefined;
}

function isTerminusResult(exception: unknown): exception is HttpException {
  if (!(exception instanceof HttpException)) return false;
  const body = exception.getResponse();
  return typeof body === 'object' && body !== null && 'status' in body && 'details' in body && 'info' in body;
}

/**
 * What a 5xx log line says about the error. Prisma messages can quote the values of the failed
 * query (an e-mail address, a name), so for those only the name, code and model are logged.
 */
function describe(exception: unknown): string {
  if (exception instanceof Error && exception.name.startsWith('Prisma')) {
    const { code, meta } = exception as Error & { code?: string; meta?: { modelName?: string } };
    return [exception.name, code, meta?.modelName].filter(Boolean).join(' ');
  }
  if (exception instanceof Error) return `${exception.name}: ${exception.message}`;
  return String(exception);
}

/** The stack trace without the message (which a Prisma error would repeat on its first lines). */
function safeStack(exception: unknown): string | undefined {
  if (!(exception instanceof Error) || !exception.stack) return undefined;
  if (!exception.name.startsWith('Prisma')) return exception.stack;
  return exception.stack.replace(exception.message, '[message omitted]');
}
