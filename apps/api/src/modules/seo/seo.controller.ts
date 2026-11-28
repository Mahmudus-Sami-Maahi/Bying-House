import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { seoOverviewSchema } from './seo.schemas.js';
import { SeoService } from './seo.service.js';

@ApiTags('Admin: SEO')
@RequirePermissions(PERMISSIONS.CONTENT_WRITE)
@Controller('admin/seo')
export class SeoController {
  constructor(private readonly seo: SeoService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'SEO check: every page and category with its search title, description and what to improve',
    operationId: 'adminSeoOverview',
  })
  @ApiOkResponse({ standardSchema: z.object({ data: seoOverviewSchema }) })
  overview() {
    return this.seo.overview();
  }
}
