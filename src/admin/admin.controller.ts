import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { UserType } from '../user/schemas/user.schema';
import { AdminService } from './admin.service';
import { ManageUserDto } from './dto/manage-user.dto';
import { FilterUsersDto } from './dto/filter-users.dto';
import { AssignRoleDto } from './dto/assign-role.dto';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({ summary: 'Get dashboard stats' })
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('users')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN, UserType.OPERATIONS_TEAM)
  @ApiOperation({ summary: 'Get all users with pagination and filters' })
  async getUsers(@Query() dto: FilterUsersDto) {
    return this.adminService.getUsers(dto);
  }

  @Get('users/:userId')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN, UserType.OPERATIONS_TEAM)
  @ApiOperation({ summary: 'Get a user by ID' })
  @ApiParam({ name: 'userId', description: 'MongoDB user ID' })
  async getUserById(@Param('userId') userId: string) {
    return this.adminService.getUserById(userId);
  }

  @Patch('users/:userId/status')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({
    summary: 'Activate, deactivate, suspend or lock a user account',
  })
  @ApiParam({ name: 'userId', description: 'MongoDB user ID' })
  async updateUserStatus(
    @Param('userId') userId: string,
    @Body() dto: ManageUserDto,
  ) {
    return this.adminService.updateUserStatus(userId, dto);
  }

  @Patch('users/:userId/role')
  @Roles(UserType.SUPER_ADMIN, UserType.ADMIN)
  @ApiOperation({
    summary: 'Assign a new role (userType) to a user. Invalidates all active sessions.',
  })
  @ApiParam({ name: 'userId', description: 'MongoDB user ID' })
  async assignRole(
    @Param('userId') userId: string,
    @Body() dto: AssignRoleDto,
  ) {
    return this.adminService.assignRole(userId, dto);
  }
}
