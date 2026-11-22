import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { adminBlockSchema, blockKeyParam, updateBlockSchema, type UpdateBlockBody } from './site-blocks.schemas.js';
import { SiteBlocksService } from './site-blocks.service.js';

@ApiTags('Admin: site blocks')
@RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
@Controller('admin/site-blocks')
export class AdminSiteBlocksController {
  constructor(private readonly blocks: SiteBlocksService) {}

  @Get()
  @ApiOperation({ summary: 'Header, footer and intro screen, with their fields', operationId: 'adminListSiteBlocks' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(adminBlockSchema) }) })
  list() {
    return this.blocks.list();
  }

  @Get(':key')
  @ApiOperation({ summary: 'One block (header, footer or intro)', operationId: 'adminGetSiteBlock' })
  @ApiOkResponse({ standardSchema: z.object({ data: adminBlockSchema }) })
  @ApiNotFoundResponse({ description: 'Unknown block' })
  get(@Param('key', { schema: blockKeyParam }) key: string) {
    return this.blocks.get(key);
  }

  @Put(':key')
  @ApiOperation({
    summary: 'Save a block (the whole block; missing fields take their defaults)',
    operationId: 'adminUpdateSiteBlock',
  })
  @ApiOkResponse({ standardSchema: z.object({ data: adminBlockSchema }) })
  update(@Param('key', { schema: blockKeyParam }) key: string, @Body({ schema: updateBlockSchema }) body: UpdateBlockBody) {
    return this.blocks.update(key, body.data);
  }
}
