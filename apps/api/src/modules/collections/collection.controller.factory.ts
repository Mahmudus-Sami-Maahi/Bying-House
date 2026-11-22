import { CurrentAdmin } from '../../common/auth/decorators.js';
import { type AuthenticatedAdmin, hasPermission } from '../../common/auth/authenticated-admin.js';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  type Type,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public, RequirePermissions } from '../../common/auth/decorators.js';
import { contentStatus, orderBody, patchOf } from '../../common/content/schemas.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import { type CollectionDefinition, pascal } from './collection.definition.js';
import { CollectionService } from './collection.service.js';

export const collectionToken = (key: string) => `COLLECTION_SERVICE:${key}`;

/**
 * Builds the admin controller for one collection:
 *   GET    /admin/{key}            list (?status=, filters)
 *   POST   /admin/{key}            create (fields + optional status)
 *   GET    /admin/{key}/{id}
 *   PATCH  /admin/{key}/{id}       partial fields + optional status
 *   DELETE /admin/{key}/{id}
 *   PUT    /admin/{key}/order      { ids[, scope field] }
 * Operation IDs are admin{Pascal}List, admin{Pascal}Create, …
 */
export function createAdminCollectionController(def: CollectionDefinition): Type<unknown> {
  const name = pascal(def.key);
  const token = collectionToken(def.key);
  const filters = z.object(def.filters ?? {}).partial();
  const listQuery = z.object({ status: contentStatus.optional() }).extend(filters.shape);
  const createSchema = def.fields.extend({ status: contentStatus.default('DRAFT') });
  const updateSchema = patchOf(def.fields)
    .extend({ status: contentStatus.optional() })
    .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
  const orderSchema = def.positionScope
    ? orderBody.extend({ [def.positionScope.field]: def.positionScope.schema })
    : orderBody;
  const one = z.object({ data: def.view });
  const many = z.object({ data: z.array(def.view) });

  @ApiTags(`Admin: ${def.key}`)
  @RequirePermissions(PERMISSIONS.CONTENT_WRITE)
  @Controller(`admin/${def.key}`)
  class AdminCollectionController {
    constructor(@Inject(token) private readonly service: CollectionService) {}

    @Get()
    @ApiOperation({ summary: `List ${def.key} (all statuses)`, operationId: `admin${name}List` })
    @ApiOkResponse({ standardSchema: many })
    list(@Query({ schema: listQuery }) query: Record<string, string | undefined>) {
      const { status, ...rest } = query;
      return this.service.list({ status: status as never, filters: compact(rest) });
    }

    @Post()
    @ApiOperation({ summary: `Create a ${def.name.toLowerCase()}`, operationId: `admin${name}Create` })
    @ApiCreatedResponse({ standardSchema: one })
    create(@Body({ schema: createSchema }) body: Record<string, unknown> & { status: never }, @CurrentAdmin() admin: AuthenticatedAdmin) {
      const { status, ...fields } = body;
      return this.service.create(fields, status, hasPermission(admin, PERMISSIONS.CONTENT_PUBLISH));
    }

    @Get(':id')
    @ApiOperation({ summary: `Get a ${def.name.toLowerCase()}`, operationId: `admin${name}Get` })
    @ApiOkResponse({ standardSchema: one })
    get(@Param('id', { schema: uuidParam }) id: string) {
      return this.service.get(id);
    }

    @Patch(':id')
    @ApiOperation({
      summary: `Change a ${def.name.toLowerCase()} (fields and/or status)`,
      operationId: `admin${name}Update`,
    })
    @ApiOkResponse({ standardSchema: one })
    update(
      @Param('id', { schema: uuidParam }) id: string,
      @Body({ schema: updateSchema }) body: Record<string, unknown> & { status?: never },
      @CurrentAdmin() admin: AuthenticatedAdmin,
    ) {
      const { status, ...fields } = body;
      return this.service.update(id, fields, status, hasPermission(admin, PERMISSIONS.CONTENT_PUBLISH));
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: `Delete a ${def.name.toLowerCase()}`, operationId: `admin${name}Delete` })
    @ApiNoContentResponse()
    async remove(@Param('id', { schema: uuidParam }) id: string): Promise<void> {
      await this.service.remove(id);
    }

    @Put('order')
    @ApiOperation({ summary: `Reorder ${def.key}: send every id in the new order`, operationId: `admin${name}Reorder` })
    @ApiOkResponse({ standardSchema: many })
    reorder(@Body({ schema: orderSchema }) body: { ids: string[] } & Record<string, unknown>) {
      return this.service.reorder(body.ids, def.positionScope ? body[def.positionScope.field] : undefined);
    }
  }

  Object.defineProperty(AdminCollectionController, 'name', { value: `Admin${name}Controller` });
  return AdminCollectionController;
}

/** GET /public/{key}: published items in order (with the collection's filters). */
export function createPublicCollectionController(def: CollectionDefinition): Type<unknown> {
  const name = pascal(def.key);
  const token = collectionToken(def.key);
  const query = z.object(def.filters ?? {}).partial();
  const many = z.object({ data: z.array(def.view) });

  @ApiTags('Public')
  @Public()
  @Controller(`public/${def.key}`)
  class PublicCollectionController {
    constructor(@Inject(token) private readonly service: CollectionService) {}

    @Get()
    @ApiOperation({ summary: `Published ${def.key}`, operationId: `public${name}` })
    @ApiOkResponse({ standardSchema: many })
    list(@Query({ schema: query }) filters: Record<string, string | undefined>) {
      return this.service.publicList(compact(filters));
    }
  }

  Object.defineProperty(PublicCollectionController, 'name', { value: `Public${name}Controller` });
  return PublicCollectionController;
}

function compact(record: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}
