import { Module } from '@nestjs/common';
import { NavigationModule } from '../navigation/navigation.module.js';
import { PublicSiteController, SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';

@Module({
  imports: [NavigationModule],
  controllers: [SettingsController, PublicSiteController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
