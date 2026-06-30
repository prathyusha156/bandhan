import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { UserType } from '../user/schemas/user.schema';
import {
  PermissionAction,
  PLATFORM_RESOURCES,
  ResourcePermission,
  Role,
  RoleDocument,
} from './schemas/role.schema';
import {
  PermissionHistory,
  PermissionHistoryAction,
  PermissionHistoryDocument,
} from './schemas/permission-history.schema';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { AssignPermissionsDto } from './dto/resource-permission.dto';
import { FilterRolesDto } from './dto/filter-roles.dto';

const ALL_ACTIONS = Object.values(PermissionAction);
const VIEW_ONLY = [PermissionAction.VIEW];
const STANDARD_ACTIONS = [
  PermissionAction.VIEW,
  PermissionAction.CREATE,
  PermissionAction.EDIT,
];
const FULL_EXCEPT_DELETE = [
  PermissionAction.VIEW,
  PermissionAction.CREATE,
  PermissionAction.EDIT,
  PermissionAction.APPROVE,
  PermissionAction.EXPORT,
];

/**
 * Default permissions seeded for each system role on startup.
 * Super Admin gets all permissions on all resources.
 */
const DEFAULT_ROLE_DEFINITIONS: Array<{
  name: string;
  displayName: string;
  description: string;
  permissions: ResourcePermission[];
}> = [
  {
    name: UserType.SUPER_ADMIN,
    displayName: 'Super Admin',
    description: 'Unrestricted access to all platform features',
    permissions: PLATFORM_RESOURCES.map((r) => ({
      resource: r,
      actions: ALL_ACTIONS,
    })),
  },
  {
    name: UserType.ADMIN,
    displayName: 'Admin',
    description: 'Administrative access to manage users, roles and operations',
    permissions: [
      { resource: 'users', actions: FULL_EXCEPT_DELETE },
      { resource: 'roles', actions: [PermissionAction.VIEW, PermissionAction.EDIT] },
      { resource: 'territories', actions: FULL_EXCEPT_DELETE },
      { resource: 'franchises', actions: FULL_EXCEPT_DELETE },
      { resource: 'vendors', actions: FULL_EXCEPT_DELETE },
      { resource: 'agents', actions: FULL_EXCEPT_DELETE },
      { resource: 'packages', actions: ALL_ACTIONS },
      { resource: 'leads', actions: FULL_EXCEPT_DELETE },
      { resource: 'weddings', actions: FULL_EXCEPT_DELETE },
      { resource: 'payments', actions: [PermissionAction.VIEW, PermissionAction.APPROVE, PermissionAction.EXPORT] },
      { resource: 'commissions', actions: [PermissionAction.VIEW, PermissionAction.APPROVE, PermissionAction.EXPORT] },
      { resource: 'inventory', actions: ALL_ACTIONS },
      { resource: 'support', actions: FULL_EXCEPT_DELETE },
      { resource: 'reports', actions: [PermissionAction.VIEW, PermissionAction.EXPORT] },
      { resource: 'content', actions: ALL_ACTIONS },
      { resource: 'notifications', actions: ALL_ACTIONS },
      { resource: 'referrals', actions: [PermissionAction.VIEW, PermissionAction.EXPORT] },
      { resource: 'checklists', actions: ALL_ACTIONS },
      { resource: 'addons', actions: ALL_ACTIONS },
      { resource: 'wedding_types', actions: ALL_ACTIONS },
    ],
  },
  {
    name: UserType.OPERATIONS_TEAM,
    displayName: 'Operations Team',
    description: 'Manages day-to-day operational tasks',
    permissions: [
      { resource: 'users', actions: [PermissionAction.VIEW] },
      { resource: 'leads', actions: STANDARD_ACTIONS },
      { resource: 'weddings', actions: STANDARD_ACTIONS },
      { resource: 'support', actions: STANDARD_ACTIONS },
      { resource: 'inventory', actions: STANDARD_ACTIONS },
      { resource: 'checklists', actions: STANDARD_ACTIONS },
      { resource: 'notifications', actions: STANDARD_ACTIONS },
      { resource: 'reports', actions: VIEW_ONLY },
      { resource: 'payments', actions: VIEW_ONLY },
    ],
  },
  {
    name: UserType.STATE_MASTER,
    displayName: 'State Master',
    description: 'Manages franchises, agents and territories within a state',
    permissions: [
      { resource: 'territories', actions: STANDARD_ACTIONS },
      { resource: 'franchises', actions: STANDARD_ACTIONS },
      { resource: 'agents', actions: STANDARD_ACTIONS },
      { resource: 'leads', actions: [PermissionAction.VIEW, PermissionAction.APPROVE] },
      { resource: 'weddings', actions: VIEW_ONLY },
      { resource: 'commissions', actions: [PermissionAction.VIEW, PermissionAction.APPROVE] },
      { resource: 'reports', actions: [PermissionAction.VIEW, PermissionAction.EXPORT] },
    ],
  },
  {
    name: UserType.FRANCHISEE,
    displayName: 'Franchisee',
    description: 'Manages their franchise location, agents and local leads',
    permissions: [
      { resource: 'agents', actions: STANDARD_ACTIONS },
      { resource: 'leads', actions: STANDARD_ACTIONS },
      { resource: 'weddings', actions: [PermissionAction.VIEW, PermissionAction.EDIT] },
      { resource: 'commissions', actions: VIEW_ONLY },
      { resource: 'inventory', actions: VIEW_ONLY },
      { resource: 'reports', actions: VIEW_ONLY },
    ],
  },
  {
    name: UserType.AGENT,
    displayName: 'Agent',
    description: 'Creates and manages leads and assists customers',
    permissions: [
      { resource: 'leads', actions: STANDARD_ACTIONS },
      { resource: 'weddings', actions: VIEW_ONLY },
      { resource: 'commissions', actions: VIEW_ONLY },
    ],
  },
  {
    name: UserType.VENDOR,
    displayName: 'Vendor',
    description: 'Provides services; manages own profile and deliverables',
    permissions: [
      { resource: 'weddings', actions: VIEW_ONLY },
      { resource: 'payments', actions: VIEW_ONLY },
    ],
  },
  {
    name: UserType.CUSTOMER,
    displayName: 'Customer',
    description: 'End user who books and manages their wedding',
    permissions: [
      { resource: 'weddings', actions: [PermissionAction.VIEW, PermissionAction.CREATE] },
      { resource: 'payments', actions: VIEW_ONLY },
      { resource: 'support', actions: [PermissionAction.VIEW, PermissionAction.CREATE] },
    ],
  },
  {
    name: UserType.WEDDING_COORDINATOR,
    displayName: 'Wedding Coordinator',
    description: 'Coordinates wedding events and vendor assignments',
    permissions: [
      { resource: 'weddings', actions: STANDARD_ACTIONS },
      { resource: 'vendors', actions: VIEW_ONLY },
      { resource: 'checklists', actions: STANDARD_ACTIONS },
      { resource: 'payments', actions: VIEW_ONLY },
      { resource: 'notifications', actions: STANDARD_ACTIONS },
    ],
  },
];

@Injectable()
export class RoleService implements OnModuleInit {
  private readonly logger = new Logger(RoleService.name);

  constructor(
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(PermissionHistory.name)
    private readonly historyModel: Model<PermissionHistoryDocument>,
  ) {}

  async onModuleInit() {
    await this.seedDefaultRoles();
  }

  private async seedDefaultRoles() {
    for (const def of DEFAULT_ROLE_DEFINITIONS) {
      const exists = await this.roleModel.findOne({ name: def.name });
      if (!exists) {
        await this.roleModel.create({
          ...def,
          isSystem: true,
          isActive: true,
        });
        this.logger.log(`Seeded default role: ${def.displayName}`);
      }
    }
  }

  async createRole(dto: CreateRoleDto, adminId: string, adminName: string) {
    const exists = await this.roleModel.findOne({ name: dto.name.toLowerCase() });
    if (exists) {
      throw new ConflictException(`Role '${dto.name}' already exists`);
    }

    const permissions: ResourcePermission[] = (dto.permissions ?? []).map((p) => ({
      resource: p.resource,
      actions: p.actions,
    }));

    const role = await this.roleModel.create({
      name: dto.name.toLowerCase(),
      displayName: dto.displayName,
      description: dto.description ?? '',
      permissions,
      isSystem: false,
      isActive: true,
    });

    await this.historyModel.create({
      roleId: role._id,
      roleName: role.name,
      changedBy: new Types.ObjectId(adminId),
      changedByName: adminName,
      previousPermissions: [],
      newPermissions: permissions,
      action: PermissionHistoryAction.CREATED,
      remarks: null,
    });

    return { message: 'Role created successfully', role };
  }

  async getRoles(dto: FilterRolesDto) {
    const query: Record<string, unknown> = {};

    if (dto.search) {
      query.$or = [
        { name: { $regex: dto.search, $options: 'i' } },
        { displayName: { $regex: dto.search, $options: 'i' } },
      ];
    }

    if (dto.isActive !== undefined) {
      query.isActive = dto.isActive;
    }

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const [roles, total] = await Promise.all([
      this.roleModel.find(query).sort({ isSystem: -1, name: 1 }).skip(skip).limit(limit),
      this.roleModel.countDocuments(query),
    ]);

    return {
      roles,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getRoleById(roleId: string) {
    const role = await this.roleModel.findById(roleId);
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async getRoleByName(name: string) {
    const role = await this.roleModel.findOne({ name: name.toLowerCase() });
    if (!role) throw new NotFoundException(`Role '${name}' not found`);
    return role;
  }

  async updateRole(
    roleId: string,
    dto: UpdateRoleDto,
    adminId: string,
    adminName: string,
  ) {
    const role = await this.roleModel.findById(roleId);
    if (!role) throw new NotFoundException('Role not found');

    const updateData: Partial<Role> = {};
    if (dto.displayName) updateData.displayName = dto.displayName;
    if (dto.description !== undefined) updateData.description = dto.description;

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException('No fields provided to update');
    }

    const updated = await this.roleModel.findByIdAndUpdate(roleId, updateData, {
      new: true,
    });

    await this.historyModel.create({
      roleId: role._id,
      roleName: role.name,
      changedBy: new Types.ObjectId(adminId),
      changedByName: adminName,
      previousPermissions: role.permissions,
      newPermissions: role.permissions,
      action: PermissionHistoryAction.UPDATED,
      remarks: null,
    });

    return { message: 'Role updated successfully', role: updated };
  }

  async updatePermissions(
    roleId: string,
    dto: AssignPermissionsDto,
    adminId: string,
    adminName: string,
  ) {
    const role = await this.roleModel.findById(roleId);
    if (!role) throw new NotFoundException('Role not found');

    if (!role.isActive) {
      throw new BadRequestException('Cannot update permissions of an inactive role');
    }

    const newPermissions: ResourcePermission[] = dto.permissions.map((p) => ({
      resource: p.resource,
      actions: p.actions,
    }));

    await this.historyModel.create({
      roleId: role._id,
      roleName: role.name,
      changedBy: new Types.ObjectId(adminId),
      changedByName: adminName,
      previousPermissions: role.permissions,
      newPermissions,
      action: PermissionHistoryAction.PERMISSIONS_UPDATED,
      remarks: dto.remarks ?? null,
    });

    role.permissions = newPermissions;
    await role.save();

    return { message: 'Role permissions updated successfully', role };
  }

  async toggleRoleStatus(roleId: string, adminId: string, adminName: string) {
    const role = await this.roleModel.findById(roleId);
    if (!role) throw new NotFoundException('Role not found');

    if (role.name === UserType.SUPER_ADMIN) {
      throw new BadRequestException('Super Admin role cannot be deactivated');
    }

    role.isActive = !role.isActive;
    await role.save();

    const action = role.isActive
      ? PermissionHistoryAction.ACTIVATED
      : PermissionHistoryAction.DEACTIVATED;

    await this.historyModel.create({
      roleId: role._id,
      roleName: role.name,
      changedBy: new Types.ObjectId(adminId),
      changedByName: adminName,
      previousPermissions: role.permissions,
      newPermissions: role.permissions,
      action,
      remarks: null,
    });

    return {
      message: `Role ${role.isActive ? 'activated' : 'deactivated'} successfully`,
      role,
    };
  }

  async deleteRole(roleId: string, adminId: string, adminName: string) {
    const role = await this.roleModel.findById(roleId);
    if (!role) throw new NotFoundException('Role not found');

    if (role.isSystem) {
      throw new BadRequestException('System roles cannot be deleted');
    }

    await this.roleModel.findByIdAndDelete(roleId);

    await this.historyModel.create({
      roleId: role._id,
      roleName: role.name,
      changedBy: new Types.ObjectId(adminId),
      changedByName: adminName,
      previousPermissions: role.permissions,
      newPermissions: [],
      action: PermissionHistoryAction.DEACTIVATED,
      remarks: 'Role deleted',
    });

    return { message: 'Role deleted successfully' };
  }

  async getPermissionHistory(
    roleId: string,
    page = 1,
    limit = 20,
  ) {
    const role = await this.roleModel.findById(roleId);
    if (!role) throw new NotFoundException('Role not found');

    const skip = (page - 1) * limit;

    const [history, total] = await Promise.all([
      this.historyModel
        .find({ roleId: new Types.ObjectId(roleId) })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('changedBy', 'fullName email'),
      this.historyModel.countDocuments({ roleId: new Types.ObjectId(roleId) }),
    ]);

    return {
      roleName: role.name,
      roleDisplayName: role.displayName,
      history,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Checks whether a role has a specific permission action on a resource.
   * Super Admin always returns true.
   */
  async hasPermission(
    roleName: string,
    resource: string,
    action: PermissionAction,
  ): Promise<boolean> {
    if (roleName === UserType.SUPER_ADMIN) return true;

    const role = await this.roleModel
      .findOne({ name: roleName, isActive: true })
      .lean();

    if (!role) return false;

    const perm = role.permissions.find((p) => p.resource === resource);
    return perm ? perm.actions.includes(action) : false;
  }
}
