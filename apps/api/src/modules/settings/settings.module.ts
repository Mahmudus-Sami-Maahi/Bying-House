import { Module } from '@nestjs/common';
import { NavigationModule } from '../navigation/navigation.module.js';
import { SiteBlocksModule } from '../site-blocks/site-blocks.module.js';
import { PublicSiteController, SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';

@Module({
  imports: [NavigationModule, SiteBlocksModule],
  controllers: [SettingsController, PublicSiteController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
