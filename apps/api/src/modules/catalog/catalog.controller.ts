import { CurrentAdmin } from '../../common/auth/decorators.js';
import { type AuthenticatedAdmin, hasPermission } from '../../common/auth/authenticated-admin.js';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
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
import { contentStatus, orderBody, slugField } from '../../common/content/schemas.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import {
  categorySchema,
  categorySummarySchema,
  createCategorySchema,
  type CreateCategoryBody,
  createStyleSchema,
  type CreateStyleBody,
  gallerySchema,
  type GalleryBody,
  publicCategorySchema,
  publicStyleSchema,
  styleSchema,
  updateCategorySchema,
  type UpdateCategoryBody,
  updateStyleSchema,
  type UpdateStyleBody,
} from './catalog.schemas.js';
import { CatalogService } from './catalog.service.js';

const statusQuery = z.object({ status: contentStatus.optional() });
const adminCategoryList = z.object({ data: z.array(categorySummarySchema.extend({ styleCount: z.number().int() })) });
const oneCategory = z.object({ data: categorySchema });
const oneStyle = z.object({ data: styleSchema });

@ApiTags('Admin: catalog')
@RequirePermissions(PERMISSIONS.CATALOG_WRITE)
@Controller('admin/catalog')
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'List categories (all statuses)', operationId: 'adminListCategories' })
  @ApiOkResponse({ standardSchema: adminCategoryList })
  list(@Query({ schema: statusQuery }) query: z.infer<typeof statusQuery>) {
    return this.catalog.listCategories(query.status);
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create a category', operationId: 'adminCreateCategory' })
  @ApiCreatedResponse({ standardSchema: oneCategory })
  create(@Body({ schema: createCategorySchema }) body: CreateCategoryBody, @CurrentAdmin() admin: AuthenticatedAdmin) {
    return this.catalog.createCategory(body, hasPermission(admin, PERMISSIONS.CONTENT_PUBLISH));
  }

  @Put('categories/order')
  @ApiOperation({
    summary: 'Reorder categories: send every id in the new order',
    operationId: 'adminReorderCategories',
  })
  @ApiOkResponse({ standardSchema: adminCategoryList })
  reorder(@Body({ schema: orderBody }) body: z.infer<typeof orderBody>) {
    return this.catalog.reorderCategories(body.ids);
  }

  @Get('categories/:id')
  @ApiOperation({ summary: 'Get a category with its gallery and styles', operationId: 'adminGetCategory' })
  @ApiOkResponse({ standardSchema: oneCategory })
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.catalog.getCategory(id);
  }

  @Patch('categories/:id')
  @ApiOperation({ summary: 'Change a category (fields and/or status)', operationId: 'adminUpdateCategory' })
  @ApiOkResponse({ standardSchema: oneCategory })
  update(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateCategorySchema }) body: UpdateCategoryBody,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ) {
    return this.catalog.updateCategory(id, body, hasPermission(admin, PERMISSIONS.CONTENT_PUBLISH));
  }

  @Delete('categories/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a category with its styles and gallery (images stay in the library)',
    operationId: 'adminDeleteCategory',
  })
  @ApiNoContentResponse()
  async remove(@Param('id', { schema: uuidParam }) id: string): Promise<void> {
    await this.catalog.deleteCategory(id);
  }

  @Put('categories/:id/gallery')
  @ApiOperation({ summary: 'Replace the gallery (images in order)', operationId: 'adminSetCategoryGallery' })
  @ApiOkResponse({ standardSchema: oneCategory })
  gallery(@Param('id', { schema: uuidParam }) id: string, @Body({ schema: gallerySchema }) body: GalleryBody) {
    return this.catalog.setGallery(id, body.mediaIds);
  }

  @Post('categories/:id/styles')
  @ApiOperation({ summary: 'Add a style to a category', operationId: 'adminCreateStyle' })
  @ApiCreatedResponse({ standardSchema: oneStyle })
  createStyle(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: createStyleSchema }) body: CreateStyleBody,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ) {
    return this.catalog.createStyle(id, body, hasPermission(admin, PERMISSIONS.CONTENT_PUBLISH));
  }

  @Put('categories/:id/styles/order')
  @ApiOperation({ summary: "Reorder a category's styles", operationId: 'adminReorderStyles' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(styleSchema) }) })
  reorderStyles(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: orderBody }) body: z.infer<typeof orderBody>,
  ) {
    return this.catalog.reorderStyles(id, body.ids);
  }

  @Patch('styles/:id')
  @ApiOperation({ summary: 'Change a style (fields and/or status)', operationId: 'adminUpdateStyle' })
  @ApiOkResponse({ standardSchema: oneStyle })
  updateStyle(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateStyleSchema }) body: UpdateStyleBody,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ) {
    return this.catalog.updateStyle(id, body, hasPermission(admin, PERMISSIONS.CONTENT_PUBLISH));
  }

  @Delete('styles/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a style', operationId: 'adminDeleteStyle' })
  @ApiNoContentResponse()
  async removeStyle(@Param('id', { schema: uuidParam }) id: string): Promise<void> {
    await this.catalog.deleteStyle(id);
  }
}

const styleQuery = z.object({ category: slugField.optional() });

@ApiTags('Public')
@Public()
@Controller('public/catalog')
export class PublicCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Published categories in order', operationId: 'publicCategories' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(categorySummarySchema) }) })
  categories() {
    return this.catalog.publicCategories();
  }

  @Get('categories/:slug')
  @ApiOperation({ summary: 'A published category with styles, gallery and prev/next', operationId: 'publicCategory' })
  @ApiOkResponse({ standardSchema: z.object({ data: publicCategorySchema }) })
  @ApiNotFoundResponse()
  category(@Param('slug', { schema: slugField }) slug: string) {
    return this.catalog.publicCategory(slug);
  }

  @Get('styles')
  @ApiOperation({ summary: 'Published styles for the explorer (?category= to filter)', operationId: 'publicStyles' })
  @ApiOkResponse({ standardSchema: z.object({ data: z.array(publicStyleSchema) }) })
  styles(@Query({ schema: styleQuery }) query: z.infer<typeof styleQuery>) {
    return this.catalog.publicStyles(query.category);
  }
}
