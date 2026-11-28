import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import { SiteBlocksModule } from '../site-blocks/site-blocks.module.js';
import { SeoController } from './seo.controller.js';
import { SeoService } from './seo.service.js';

/** Admin → SEO → SEO check. The SEO settings themselves live in site settings and site blocks. */
@Module({
  imports: [SettingsModule, SiteBlocksModule],
  controllers: [SeoController],
  providers: [SeoService],
})
export class SeoModule {}
