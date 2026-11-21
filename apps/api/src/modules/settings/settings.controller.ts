import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public, RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { publicNavItemSchema } from '../navigation/navigation.schemas.js';
import { NavigationService } from '../navigation/navigation.service.js';
import {
  settingsResponseSchema,
  settingsSchema,
  updateSettingsSchema,
  type UpdateSettingsBody,
} from './settings.schemas.js';
import { SettingsService } from './settings.service.js';

@ApiTags('Admin: settings')
@RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
@Controller('admin/settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Company identity, contacts and default SEO', operationId: 'adminGetSettings' })
  @ApiOkResponse({ standardSchema: settingsResponseSchema })
  @ApiNotFoundResponse({ description: 'SETTINGS_MISSING: the content import has not run yet' })
  get() {
    return this.settings.get();
  }

  @Patch()
  @ApiOperation({
    summary: 'Change settings (phones, when sent, replace the list)',
    operationId: 'adminUpdateSettings',
  })
  @ApiOkResponse({ standardSchema: settingsResponseSchema })
  update(@Body({ schema: updateSettingsSchema }) body: UpdateSettingsBody) {
    return this.settings.update(body);
  }
}

const publicSettingsSchema = settingsSchema.omit({ createdAt: true, updatedAt: true });

export const publicSiteSchema = z.object({
  data: z.object({
    settings: publicSettingsSchema,
    /** Keyed by menu: header, footer_company, footer_expertise. Only visible items. */
    menus: z.record(z.string(), z.array(publicNavItemSchema)),
  }),
});

@ApiTags('Public')
@Public()
@Controller('public/site')
export class PublicSiteController {
  constructor(
    private readonly settings: SettingsService,
    private readonly navigation: NavigationService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Site settings and all visible menus in one call (used by the website layout)',
    operationId: 'publicSite',
  })
  @ApiOkResponse({ standardSchema: publicSiteSchema })
  async site() {
    const [settings, menus] = await Promise.all([this.settings.get(), this.navigation.publicMenus()]);
    const { createdAt: _c, updatedAt: _u, ...publicSettings } = settings;
    return { settings: publicSettings, menus };
  }
}
