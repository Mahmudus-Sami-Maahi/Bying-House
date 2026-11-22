import { type ArgumentsHost, HttpException, HttpStatus, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { AppError, ConflictError, ValidationFailedError } from '../errors/app-error.js';
import { requestContext } from '../request-context.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function setup() {
  const reply = vi.fn();
  const setHeader = vi.fn();
  const filter = new AllExceptionsFilter({ httpAdapter: { reply, setHeader } } as unknown as HttpAdapterHost);
  const host = { switchToHttp: () => ({ getResponse: () => ({}) }) } as unknown as ArgumentsHost;
  const run = (exception: unknown) =>
    requestContext.run({ requestId: 'req-test-0001' }, () => filter.catch(exception, host));
  const lastReply = () => {
    const [, body, status] = reply.mock.calls.at(-1) as [unknown, any, number];
    return { body, status };
  };
  return { run, lastReply, setHeader };
}

describe('AllExceptionsFilter', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('maps an AppError to its status, code, message and details', () => {
    const { run, lastReply } = setup();
    run(new ValidationFailedError([{ path: 'email', message: 'Invalid email' }]));
    expect(lastReply()).toEqual({
      status: 422,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'The request contains invalid data.',
          details: [{ path: 'email', message: 'Invalid email' }],
          requestId: 'req-test-0001',
        },
      },
    });
  });

  it('maps a Nest HttpException to a stable code', () => {
    const { run, lastReply } = setup();
    run(new NotFoundException('Cannot GET /api/v1/nothing'));
    expect(lastReply()).toEqual({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Cannot GET /api/v1/nothing', requestId: 'req-test-0001' } },
    });
  });

  it('hides internals of unexpected errors and logs them', () => {
    const { run, lastReply } = setup();
    run(new Error('connection string postgres://secret@db leaked'));
    const { status, body } = lastReply();
    expect(status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).not.toContain('secret');
    expect(errorSpy).toHaveBeenCalledOnce();
  });

  it('does not log client errors as server errors', () => {
    const { run } = setup();
    run(new ConflictError());
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['P2002', 409, 'DUPLICATE'],
    ['P2003', 409, 'CONFLICT'],
    ['P2025', 404, 'NOT_FOUND'],
  ])('maps Prisma error %s to %i %s', (prismaCode, status, code) => {
    const { run, lastReply } = setup();
    const error = Object.assign(new Error('prisma'), { name: 'PrismaClientKnownRequestError', code: prismaCode });
    run(error);
    expect(lastReply().status).toBe(status);
    expect(lastReply().body.error.code).toBe(code);
  });

  it('maps a Prisma initialization error to 503', () => {
    const { run, lastReply } = setup();
    run(Object.assign(new Error('cannot reach db'), { name: 'PrismaClientInitializationError' }));
    expect(lastReply().status).toBe(503);
    expect(lastReply().body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it.each([
    ['P1001', undefined],
    ['P2024', undefined],
    ['P2010', 'ConnectionClosed'],
  ])('maps a lost database connection (%s, %s) to 503 with Retry-After', (code, kind) => {
    const { run, lastReply, setHeader } = setup();
    run(
      Object.assign(new Error("Can't reach database server"), {
        name: 'PrismaClientKnownRequestError',
        code,
        meta: kind ? { driverAdapterError: { cause: { kind } } } : {},
      }),
    );
    expect(lastReply().status).toBe(503);
    expect(lastReply().body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(lastReply().body.error.message).not.toContain('database'); // no internals
    expect(setHeader).toHaveBeenCalledWith(expect.anything(), 'Retry-After', '30');
  });

  it.each([
    ['entity.parse.failed', 400, 'BAD_REQUEST'],
    ['entity.too.large', 413, 'PAYLOAD_TOO_LARGE'],
  ])('maps body parser error %s to %i', (type, status, code) => {
    const { run, lastReply } = setup();
    run(Object.assign(new Error('parser'), { type, status }));
    expect(lastReply().status).toBe(status);
    expect(lastReply().body.error.code).toBe(code);
  });

  it.each([
    [Object.assign(new SyntaxError(`Unexpected token 'a', "a=secret@x.co" is not valid JSON`), { type: 'entity.parse.failed', status: 400, statusCode: 400, expose: true }), 400],
    [Object.assign(new Error('unsupported charset "LATIN1"'), { type: 'charset.unsupported', status: 415, statusCode: 415, expose: true }), 415],
    [Object.assign(new Error('incorrect header check'), { code: 'Z_DATA_ERROR', errno: -3, status: 400, statusCode: 400, expose: true }), 400],
  ])('answers a body error wrapped by Nest with a fixed message (%#)', (cause, status) => {
    const { run, lastReply } = setup();
    // Nest 12's Express adapter wraps http-errors this way.
    run(new HttpException(cause.message, cause.statusCode, { cause }));
    expect(lastReply().status).toBe(status);
    expect(lastReply().body.error.message).not.toContain(cause.message);
    expect(lastReply().body.error.message).not.toContain('secret');
  });

  it('logs only the name, code and model of a Prisma error (its message can hold personal data)', () => {
    const { run } = setup();
    const error = Object.assign(new Error('Unique constraint failed on value anna@example.com'), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2034',
      meta: { modelName: 'Inquiry' },
    });
    run(error);
    const [message, stack] = errorSpy.mock.calls.at(-1) as [string, string];
    expect(message).toContain('PrismaClientKnownRequestError P2034 Inquiry');
    expect(`${message} ${stack}`).not.toContain('anna@example.com');
  });

  it('passes Terminus health results through unchanged', () => {
    const { run, lastReply } = setup();
    const result = { status: 'error', info: {}, error: { database: { status: 'down' } }, details: {} };
    run(new ServiceUnavailableException(result));
    expect(lastReply()).toEqual({ status: HttpStatus.SERVICE_UNAVAILABLE, body: result });
  });

  it('uses a generic message for 5xx HttpExceptions', () => {
    const { run, lastReply } = setup();
    run(new AppError('UPSTREAM', 'Mail server down', HttpStatus.BAD_GATEWAY));
    expect(lastReply().body.error.message).toBe('Mail server down');
    run(new ServiceUnavailableException('db host 10.0.0.5 unreachable'));
    expect(lastReply().body.error.message).not.toContain('10.0.0.5');
  });
});
