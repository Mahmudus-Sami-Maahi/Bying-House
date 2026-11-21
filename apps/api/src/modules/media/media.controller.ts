import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { mediaViewSchema } from '../../common/content/schemas.js';
import { paginationMetaSchema, paginationQuery } from '../../common/http/pagination.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import { MediaService } from './media.service.js';

const listQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional().describe('Search alt text or URL'),
});

const mediaItemSchema = mediaViewSchema.extend({
  source: z.enum(['UPLOAD', 'EXTERNAL']),
  mimeType: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

@ApiTags('Admin: media')
@RequirePermissions(PERMISSIONS.CONTENT_WRITE)
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Get()
  @ApiOperation({ summary: 'List images (for pickers); uploads arrive in Phase 9', operationId: 'adminListMedia' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(mediaItemSchema), meta: paginationMetaSchema }) })
  list(@Query({ schema: listQuery }) query: z.infer<typeof listQuery>) {
    return this.media.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one image', operationId: 'adminGetMedia' })
  @ApiOkResponse({ standardSchema: z.object({ data: mediaViewSchema }) })
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.media.get(id);
  }
}
