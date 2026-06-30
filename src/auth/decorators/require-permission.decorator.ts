import { SetMetadata } from '@nestjs/common';
import { PermissionAction } from '../../admin/schemas/role.schema';

export const PERMISSION_KEY = 'required_permission';

export interface RequiredPermission {
  resource: string;
  action: PermissionAction;
}

/**
 * Decorator to enforce fine-grained resource-level permission.
 * Must be used together with JwtAuthGuard and PermissionGuard.
 *
 * @example
 * @RequirePermission('weddings', PermissionAction.APPROVE)
 */
export const RequirePermission = (resource: string, action: PermissionAction) =>
  SetMetadata(PERMISSION_KEY, { resource, action } satisfies RequiredPermission);
