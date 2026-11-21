import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSIONS } from '../../modules/access-control/permissions.js';
import { AuditService } from '../../modules/audit/audit.service.js';
import { RevalidationService, TAGS } from './revalidation.service.js';

const statusSchema = z.object({
  data: z.object({
    configured: z.boolean(),
    lastSentAt: z.iso.datetime().nullable(),
    lastFailure: z.object({ at: z.iso.datetime(), tags: z.array(z.string()), reason: z.string() }).nullable(),
  }),
});

/** Every tag the website uses, for "refresh everything". */
const ALL_TAGS = Object.values(TAGS).filter((tag) => typeof tag === 'string') as string[];

@ApiTags('Admin: website cache')
@RequirePermissions(PERMISSIONS.CONTENT_WRITE)
@Controller('admin/revalidation')
export class RevalidationController {
  constructor(
    private readonly revalidation: RevalidationService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Whether the website is being notified of changes, and the last failure',
    operationId: 'adminRevalidationStatus',
  })
  @ApiOkResponse({ standardSchema: statusSchema })
  status() {
    return this.revalidation.status();
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ask the website to refresh all cached content',
    description:
      'For when a change does not appear on the site (e.g. a webhook was lost). Category and page tags refresh with "catalog" and their own lifetimes.',
    operationId: 'adminRevalidateAll',
  })
  @ApiOkResponse({ standardSchema: statusSchema })
  async refreshAll() {
    this.revalidation.notify(ALL_TAGS);
    await this.revalidation.flush();
    await this.audit.record({ action: 'website.revalidate_all', entityType: 'system', changes: { tags: ALL_TAGS } });
    return this.revalidation.status();
  }
}
