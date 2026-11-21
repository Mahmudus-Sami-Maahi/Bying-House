import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RevalidationService, TAGS } from '../../infrastructure/revalidation/revalidation.service.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import { mediaSelect } from '../media/media-view.js';
import { MediaService } from '../media/media.service.js';
import type { SettingsView, UpdateSettingsBody } from './settings.schemas.js';

const SETTINGS_ID = 1;

export class SettingsMissingError extends AppError {
  constructor() {
    super(
      'SETTINGS_MISSING',
      'Site settings have not been set up yet. Run the content import (npm run db:import-content).',
      HttpStatus.NOT_FOUND,
    );
  }
}

const include = {
  phones: { orderBy: { position: 'asc' } },
  logo: { select: mediaSelect },
  defaultOgImage: { select: mediaSelect },
} satisfies Prisma.SiteSettingsInclude;

type SettingsRow = Prisma.SiteSettingsGetPayload<{ include: typeof include }>;

/** Company identity, contacts and default SEO: one row, edited by Owners (settings.manage). */
@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  async get(): Promise<SettingsView> {
    const row = await this.prisma.siteSettings.findUnique({ where: { id: SETTINGS_ID }, include });
    if (!row) throw new SettingsMissingError();
    return this.toView(row);
  }

  async update(body: UpdateSettingsBody): Promise<SettingsView> {
    await this.media.assertExists([body.logoId], 'logoId');
    await this.media.assertExists([body.defaultOgImageId], 'defaultOgImageId');
    const { phones, ...fields } = body;

    const view = await this.prisma.$transaction(async (tx) => {
      const before = await tx.siteSettings.findUnique({ where: { id: SETTINGS_ID }, include });
      if (!before) throw new SettingsMissingError();

      const updated = await tx.siteSettings.update({
        where: { id: SETTINGS_ID },
        data: {
          ...fields,
          ...(phones
            ? {
                phones: {
                  deleteMany: {},
                  create: phones.map((phone, position) => ({ ...phone, label: phone.label ?? null, position })),
                },
              }
            : {}),
        },
        include,
      });

      const changes = diffChanges({ ...before, phones: before.phones.map((p) => p.e164) } as Record<string, unknown>, {
        ...fields,
        ...(phones ? { phones: phones.map((p) => p.e164) } : {}),
      });
      if (Object.keys(changes).length > 0) {
        await this.audit.record({ action: 'settings.update', entityType: 'site_settings', entityId: '1', changes }, tx);
      }
      return this.toView(updated);
    });

    this.revalidation.notify([TAGS.settings]);
    return view;
  }

  private toView(row: SettingsRow): SettingsView {
    const {
      id: _id,
      logoId: _l,
      defaultOgImageId: _o,
      logo,
      defaultOgImage,
      phones,
      createdAt,
      updatedAt,
      ...rest
    } = row;
    return {
      ...rest,
      logo: logo ? this.media.view(logo) : null,
      defaultOgImage: defaultOgImage ? this.media.view(defaultOgImage) : null,
      phones: phones.map((p) => ({ id: p.id, display: p.display, e164: p.e164, label: p.label })),
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    };
  }
}
