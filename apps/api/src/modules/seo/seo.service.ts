import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { SiteBlocksService } from '../site-blocks/site-blocks.service.js';
import { checkSeo, type SeoOverview } from './seo-check.js';

/** Collects pages, categories and the site defaults for the SEO check (seo-check.ts). */
@Injectable()
export class SeoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly blocks: SiteBlocksService,
  ) {}

  async overview(): Promise<SeoOverview> {
    const [settings, search, pages, categories] = await Promise.all([
      this.settings.get(),
      this.blocks.get('search'),
      this.prisma.page.findMany({
        orderBy: { path: 'asc' },
        select: { id: true, title: true, path: true, status: true, seoTitle: true, seoDescription: true, ogImageId: true, noIndex: true },
      }),
      this.prisma.productCategory.findMany({
        orderBy: { position: 'asc' },
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          seoTitle: true,
          seoDescription: true,
          description: true,
          moq: true,
          leadTime: true,
          coverId: true,
          noIndex: true,
        },
      }),
    ]);

    return checkSeo(
      {
        siteName: settings.siteName,
        defaultTitle: settings.defaultSeoTitle,
        defaultDescription: settings.defaultSeoDescription,
        hasDefaultImage: settings.defaultOgImage !== null,
        allowIndexing: search.data.allowIndexing !== false,
      },
      [
        ...pages.map((p) => ({
          kind: 'page' as const,
          id: p.id,
          name: p.title,
          path: p.path,
          published: p.status === 'PUBLISHED',
          seoTitle: p.seoTitle,
          seoDescription: p.seoDescription,
          hasImage: p.ogImageId !== null,
          noIndex: p.noIndex,
        })),
        ...categories.map((c) => ({
          kind: 'category' as const,
          id: c.id,
          name: c.name,
          path: `/products/${c.slug}`,
          published: c.status === 'PUBLISHED',
          seoTitle: c.seoTitle,
          seoDescription: c.seoDescription,
          fallbackDescription: `${c.description} MOQ ${c.moq}, lead time ${c.leadTime}.`,
          hasImage: c.coverId !== null,
          noIndex: c.noIndex,
        })),
      ],
    );
  }
}
