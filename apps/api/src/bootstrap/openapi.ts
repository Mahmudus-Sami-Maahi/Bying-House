import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import type { Env } from '../config/env.schema.js';

export const DOCS_PATH = 'api/docs';

export function buildOpenApiDocument(app: INestApplication, env: Pick<Env, 'APP_VERSION'>): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('MetaMax Fashions API')
    .setDescription(
      [
        'Backend API for the MetaMax Fashions website and admin panel.',
        '',
        '- `/api/v1/public/*`: no authentication, read-only except inquiry submission.',
        '- `/api/v1/admin/*`: requires an admin session (Bearer token) and a permission.',
        '- `/api/health/*`: container health checks.',
        '',
        'Successful responses are wrapped as `{ "data": ... }` (lists add `"meta"`).',
        'Errors are `{ "error": { "code", "message", "details"?, "requestId" } }`.',
      ].join('\n'),
    )
    .setVersion(env.APP_VERSION)
    .addBearerAuth({ type: 'http', scheme: 'bearer', description: 'Admin session token' }, 'session')
    .build();

  return SwaggerModule.createDocument(app, config, {
    operationIdFactory: (_controllerKey, methodKey) => methodKey,
    standardSchemaConverter: documentTransformsByInput,
  });
}

interface JsonSchemaCapable {
  '~standard'?: { jsonSchema?: Record<'input' | 'output', (options: { target: string }) => unknown> };
}

/**
 * Response schemas reuse request field schemas (e.g. collection views), and a
 * few of those normalise input with `.transform()` ("" → null). JSON Schema
 * cannot describe a transform's output, so when a response schema cannot be
 * converted on its output side, its input side is documented instead. For
 * these fields both sides have the same shape (e.g. string | null).
 * Returning undefined keeps @nestjs/swagger's default conversion.
 */
function documentTransformsByInput(schema: unknown, { schemaType }: { schemaType: 'input' | 'output' }) {
  const convert = (schema as JsonSchemaCapable)?.['~standard']?.jsonSchema;
  if (schemaType !== 'output' || !convert) return undefined;
  try {
    convert.output({ target: 'openapi-3.0' });
    return undefined;
  } catch {
    return { schema: convert.input({ target: 'openapi-3.0' }) };
  }
}

const SWAGGER_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

/** Serves Swagger UI at /api/docs and the JSON spec at /api/docs-json. */
export function setupOpenApi(app: INestApplication, env: Pick<Env, 'APP_VERSION'>): void {
  // The API's own CSP forbids everything; Swagger UI needs its scripts, styles and images.
  app.use(`/${DOCS_PATH}`, (_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    res.setHeader('Content-Security-Policy', SWAGGER_CSP);
    next();
  });
  SwaggerModule.setup(DOCS_PATH, app, () => buildOpenApiDocument(app, env), {
    jsonDocumentUrl: `${DOCS_PATH}-json`,
    customSiteTitle: 'MetaMax Fashions API',
  });
}
