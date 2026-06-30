import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { UserType } from '../../user/schemas/user.schema';
import { Role, RoleDocument } from '../../admin/schemas/role.schema';
import {
  PERMISSION_KEY,
  RequiredPermission,
} from '../decorators/require-permission.decorator';

/**
 * Fine-grained permission guard.
 * Apply after JwtAuthGuard so request.user is already populated.
 *
 * Usage:
 *   @UseGuards(JwtAuthGuard, PermissionGuard)
 *   @RequirePermission('payments', PermissionAction.APPROVE)
 *
 * Super Admin bypasses all permission checks.
 * Any other role must have the matching resource+action in its Role document.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<RequiredPermission | undefined>(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required) return true;

    const { userType } = context.switchToHttp().getRequest().user as {
      userType: string;
    };

    if (userType === UserType.SUPER_ADMIN) return true;

    const role = await this.roleModel
      .findOne({ name: userType, isActive: true })
      .lean();

    if (!role) {
      throw new ForbiddenException('Your role is not active or not found');
    }

    const perm = role.permissions.find((p) => p.resource === required.resource);

    if (!perm || !perm.actions.includes(required.action)) {
      throw new ForbiddenException(
        `You do not have '${required.action}' permission on '${required.resource}'`,
      );
    }

    return true;
  }
}
