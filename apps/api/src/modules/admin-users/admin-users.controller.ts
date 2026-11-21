import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import { CurrentAdmin, RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSIONS } from '../access-control/permissions.js';
import { uuidParam } from '../auth/auth.schemas.js';
import {
  adminUserListResponseSchema,
  adminUserResponseSchema,
  createAdminUserSchema,
  type CreateAdminUserBody,
  listAdminUsersQuery,
  type ListAdminUsersQuery,
  resetPasswordSchema,
  type ResetPasswordBody,
  roleListResponseSchema,
  updateAdminUserSchema,
  type UpdateAdminUserBody,
} from './admin-users.schemas.js';
import { AdminUsersService } from './admin-users.service.js';

@ApiTags('Admin: users and roles')
@RequirePermissions(PERMISSIONS.USERS_MANAGE)
@Controller('admin')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get('users')
  @ApiOperation({ summary: 'List admin users', operationId: 'adminListUsers' })
  @ApiOkResponse({ standardSchema: adminUserListResponseSchema })
  list(@Query({ schema: listAdminUsersQuery }) query: ListAdminUsersQuery) {
    return this.users.list(query);
  }

  @Post('users')
  @ApiOperation({
    summary: 'Create an admin user',
    description: 'Set an initial password and share it with the person; they should change it after signing in.',
    operationId: 'adminCreateUser',
  })
  @ApiCreatedResponse({ standardSchema: adminUserResponseSchema })
  @ApiConflictResponse({ description: 'EMAIL_IN_USE' })
  @ApiUnprocessableEntityResponse({
    description: 'VALIDATION_FAILED or PASSWORD_TOO_WEAK',
  })
  create(@Body({ schema: createAdminUserSchema }) body: CreateAdminUserBody) {
    return this.users.create(body);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get an admin user', operationId: 'adminGetUser' })
  @ApiOkResponse({ standardSchema: adminUserResponseSchema })
  @ApiNotFoundResponse()
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.users.get(id);
  }

  @Patch('users/:id')
  @ApiOperation({
    summary: 'Change name, role or active state',
    description: 'Deactivating signs the user out everywhere. You cannot change your own role or active state.',
    operationId: 'adminUpdateUser',
  })
  @ApiOkResponse({ standardSchema: adminUserResponseSchema })
  @ApiConflictResponse({
    description: 'LAST_OWNER or CANNOT_CHANGE_OWN_ACCESS',
  })
  update(
    @CurrentAdmin() actor: AuthenticatedAdmin,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateAdminUserSchema }) body: UpdateAdminUserBody,
  ) {
    return this.users.update(actor, id, body);
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete an admin user (soft delete; signs them out)',
    operationId: 'adminDeleteUser',
  })
  @ApiNoContentResponse()
  @ApiConflictResponse({
    description: 'LAST_OWNER or CANNOT_CHANGE_OWN_ACCESS',
  })
  async remove(
    @CurrentAdmin() actor: AuthenticatedAdmin,
    @Param('id', { schema: uuidParam }) id: string,
  ): Promise<void> {
    await this.users.remove(actor, id);
  }

  @Post('users/:id/reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Set a new password for another admin',
    description: 'Also unlocks the account and signs it out everywhere.',
    operationId: 'adminResetUserPassword',
  })
  @ApiNoContentResponse()
  @ApiUnprocessableEntityResponse({
    description: 'VALIDATION_FAILED or PASSWORD_TOO_WEAK',
  })
  async resetPassword(
    @CurrentAdmin() actor: AuthenticatedAdmin,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: resetPasswordSchema }) body: ResetPasswordBody,
  ): Promise<void> {
    await this.users.resetPassword(actor, id, body.password);
  }

  @Get('roles')
  @ApiOperation({
    summary: 'List roles and their permissions',
    operationId: 'adminListRoles',
  })
  @ApiOkResponse({ standardSchema: roleListResponseSchema })
  roles() {
    return this.users.listRoles();
  }
}
