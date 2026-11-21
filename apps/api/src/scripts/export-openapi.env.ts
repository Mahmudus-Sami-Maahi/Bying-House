/**
 * Environment for the OpenAPI export. No database connection is opened, but
 * config validation still needs a well-formed DATABASE_URL.
 */
import '../config/load-env.js';

process.env.DATABASE_URL ??= 'postgresql://openapi:export@localhost:5432/unused';
// Placeholders: the export never creates sessions or reads forwarded IPs.
process.env.SESSION_PEPPER ??= 'openapi-export-only-not-a-secret-0000000000';
process.env.INTERNAL_API_KEY ??= 'openapi-export-only-not-a-secret-0000000000';
