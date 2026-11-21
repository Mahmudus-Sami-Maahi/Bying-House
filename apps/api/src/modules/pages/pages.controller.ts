import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { Public, RequirePermissions } from '../../common/auth/decorators.js';
import { orderBody, slugField } from '../../common/content/schemas.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import {
  createSectionSchema,
  type CreateSectionBody,
  pageSchema,
  pageSummarySchema,
  publicPageListSchema,
  publicPageSchema,
  sectionSchema,
  sectionTypeSchema,
  updatePageSchema,
  type UpdatePageBody,
  updateSectionSchema,
  type UpdateSectionBody,
} from './pages.schemas.js';
import { PagesService } from './pages.service.js';

const onePage = z.object({ data: pageSchema });
const oneSection = z.object({ data: sectionSchema });

@ApiTags('Admin: pages')
@RequirePermissions(PERMISSIONS.CONTENT_WRITE)
@Controller('admin')
export class AdminPagesController {
  constructor(private readonly pages: PagesService) {}

  @Get('section-types')
  @ApiOperation({
    summary: 'Supported section types with their fields (drives the page editor)',
    operationId: 'adminSectionTypes',
  })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(sectionTypeSchema) }) })
  sectionTypes() {
    return this.pages.sectionTypes();
  }

  @Get('pages')
  @ApiOperation({ summary: 'List the pages', operationId: 'adminListPages' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(pageSummarySchema) }) })
  list() {
    return this.pages.listPages();
  }

  @Get('pages/:id')
  @ApiOperation({ summary: 'Get a page with all its sections', operationId: 'adminGetPage' })
  @ApiOkResponse({ standardSchema: onePage })
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.pages.getPage(id);
  }

  @Patch('pages/:id')
  @ApiOperation({ summary: "Change a page's title and SEO fields", operationId: 'adminUpdatePage' })
  @ApiOkResponse({ standardSchema: onePage })
  update(@Param('id', { schema: uuidParam }) id: string, @Body({ schema: updatePageSchema }) body: UpdatePageBody) {
    return this.pages.updatePage(id, body);
  }

  @Post('pages/:id/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.CONTENT_PUBLISH)
  @ApiOperation({ summary: 'Publish a page', operationId: 'adminPublishPage' })
  @ApiOkResponse({ standardSchema: onePage })
  publish(@Param('id', { schema: uuidParam }) id: string) {
    return this.pages.setPublished(id, true);
  }

  @Post('pages/:id/unpublish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.CONTENT_PUBLISH)
  @ApiOperation({ summary: 'Unpublish a page (it answers 404 until published again)', operationId: 'adminUnpublishPage' })
  @ApiOkResponse({ standardSchema: onePage })
  unpublish(@Param('id', { schema: uuidParam }) id: string) {
    return this.pages.setPublished(id, false);
  }

  @Post('pages/:id/sections')
  @ApiOperation({ summary: 'Add a section to a page', operationId: 'adminCreateSection' })
  @ApiCreatedResponse({ standardSchema: oneSection })
  createSection(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: createSectionSchema }) body: CreateSectionBody,
  ) {
    return this.pages.createSection(id, body);
  }

  @Put('pages/:id/sections/order')
  @ApiOperation({ summary: "Reorder a page's sections: send every id in the new order", operationId: 'adminReorderSections' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(sectionSchema) }) })
  reorder(@Param('id', { schema: uuidParam }) id: string, @Body({ schema: orderBody }) body: z.infer<typeof orderBody>) {
    return this.pages.reorderSections(id, body.ids);
  }

  @Patch('sections/:id')
  @ApiOperation({ summary: 'Change a section (data, key and/or visibility)', operationId: 'adminUpdateSection' })
  @ApiOkResponse({ standardSchema: oneSection })
  updateSection(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateSectionSchema }) body: UpdateSectionBody,
  ) {
    return this.pages.updateSection(id, body);
  }

  @Delete('sections/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a section', operationId: 'adminDeleteSection' })
  @ApiNoContentResponse()
  async removeSection(@Param('id', { schema: uuidParam }) id: string): Promise<void> {
    await this.pages.deleteSection(id);
  }
}

@ApiTags('Public')
@Public()
@Controller('public/pages')
export class PublicPagesController {
  constructor(private readonly pages: PagesService) {}

  @Get()
  @ApiOperation({ summary: 'Published pages (for the sitemap)', operationId: 'publicPages' })
  @ApiOkResponse({ standardSchema: z.object({ data: publicPageListSchema }) })
  list() {
    return this.pages.publicPages();
  }

  @Get(':slug')
  @ApiOperation({
    summary: 'A published page with its visible sections; images resolved',
    operationId: 'publicPage',
  })
  @ApiOkResponse({ standardSchema: z.object({ data: publicPageSchema }) })
  @ApiNotFoundResponse()
  page(@Param('slug', { schema: slugField }) slug: string) {
    return this.pages.publicPage(slug);
  }
}
