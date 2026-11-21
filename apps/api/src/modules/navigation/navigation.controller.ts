import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import {
  createNavItemSchema,
  type CreateNavItemBody,
  menuKeyParam,
  navigationResponseSchema,
  navItemResponseSchema,
  navMenuSchema,
  navOrderSchema,
  type NavOrderBody,
  updateNavItemSchema,
  type UpdateNavItemBody,
} from './navigation.schemas.js';
import { NavigationService } from './navigation.service.js';

@ApiTags('Admin: navigation')
@RequirePermissions(PERMISSIONS.CONTENT_WRITE)
@Controller('admin/navigation')
export class NavigationController {
  constructor(private readonly navigation: NavigationService) {}

  @Get()
  @ApiOperation({ summary: 'All menus with their items (including hidden ones)', operationId: 'adminListNavigation' })
  @ApiOkResponse({ standardSchema: navigationResponseSchema })
  list() {
    return this.navigation.listMenus();
  }

  @Post(':menuKey/items')
  @ApiOperation({ summary: 'Add a menu item (optionally under a top-level item)', operationId: 'adminCreateNavItem' })
  @ApiCreatedResponse({ standardSchema: navItemResponseSchema })
  create(
    @Param('menuKey', { schema: menuKeyParam }) menuKey: string,
    @Body({ schema: createNavItemSchema }) body: CreateNavItemBody,
  ) {
    return this.navigation.createItem(menuKey, body);
  }

  @Patch('items/:id')
  @ApiOperation({ summary: 'Change a menu item', operationId: 'adminUpdateNavItem' })
  @ApiOkResponse({ standardSchema: navItemResponseSchema })
  update(
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateNavItemSchema }) body: UpdateNavItemBody,
  ) {
    return this.navigation.updateItem(id, body);
  }

  @Delete('items/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a menu item and its sub-items', operationId: 'adminDeleteNavItem' })
  @ApiNoContentResponse()
  async remove(@Param('id', { schema: uuidParam }) id: string): Promise<void> {
    await this.navigation.deleteItem(id);
  }

  @Put(':menuKey/order')
  @ApiOperation({
    summary: 'Reorder the top-level items, or the sub-items of one item',
    operationId: 'adminReorderNavItems',
  })
  @ApiOkResponse({ standardSchema: z.object({ data: navMenuSchema }) })
  reorder(
    @Param('menuKey', { schema: menuKeyParam }) menuKey: string,
    @Body({ schema: navOrderSchema }) body: NavOrderBody,
  ) {
    return this.navigation.reorder(menuKey, body);
  }
}
