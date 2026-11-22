import { Module } from '@nestjs/common';
import { AdminSiteBlocksController } from './site-blocks.controller.js';
import { SiteBlocksService } from './site-blocks.service.js';

/** Header, footer and intro screen ("site blocks"); the public side is served with the site settings. */
@Module({
  controllers: [AdminSiteBlocksController],
  providers: [SiteBlocksService],
  exports: [SiteBlocksService],
})
export class SiteBlocksModule {}
