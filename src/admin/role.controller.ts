import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { UserType } from '../user/schemas/user.schema';
import { RoleService } from './role.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { AssignPermissionsDto } from './dto/resource-permission.dto';
import { FilterRolesDto } from './dto/filter-roles.dto';

@ApiTags('Admin – Roles & Permissions')
@Controller('admin/roles')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Post()
  @Roles(UserType.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a new custom role (Super Admin only)' })
  async createRole(
    @Body() dto: CreateRoleDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.roleService.createRole(dto, user.userId, user.userType);
  }

  @Get()
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({ summary: 'List all roles with optional filters' })
  async getRoles(@Query() dto: FilterRolesDto) {
    return this.roleService.getRoles(dto);
  }

  @Get(':roleId')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({ summary: 'Get a role by ID' })
  @ApiParam({ name: 'roleId', description: 'MongoDB Role ID' })
  async getRoleById(@Param('roleId') roleId: string) {
    return this.roleService.getRoleById(roleId);
  }

  @Patch(':roleId')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({ summary: 'Update role display name or description' })
  @ApiParam({ name: 'roleId', description: 'MongoDB Role ID' })
  async updateRole(
    @Param('roleId') roleId: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.roleService.updateRole(roleId, dto, user.userId, user.userType);
  }

  @Put(':roleId/permissions')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({
    summary: 'Replace all permissions for a role. Permissions take effect immediately.',
  })
  @ApiParam({ name: 'roleId', description: 'MongoDB Role ID' })
  async updatePermissions(
    @Param('roleId') roleId: string,
    @Body() dto: AssignPermissionsDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.roleService.updatePermissions(roleId, dto, user.userId, user.userType);
  }

  @Patch(':roleId/status')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({ summary: 'Toggle role active / inactive status' })
  @ApiParam({ name: 'roleId', description: 'MongoDB Role ID' })
  async toggleRoleStatus(
    @Param('roleId') roleId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.roleService.toggleRoleStatus(roleId, user.userId, user.userType);
  }

  @Delete(':roleId')
  @Roles(UserType.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Delete a non-system role permanently (Super Admin only)',
  })
  @ApiParam({ name: 'roleId', description: 'MongoDB Role ID' })
  async deleteRole(
    @Param('roleId') roleId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.roleService.deleteRole(roleId, user.userId, user.userType);
  }

  @Get(':roleId/history')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({ summary: 'Get permission change history for a role' })
  @ApiParam({ name: 'roleId', description: 'MongoDB Role ID' })
  async getPermissionHistory(
    @Param('roleId') roleId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.roleService.getPermissionHistory(
      roleId,
      Number(page),
      Number(limit),
    );
  }
}
