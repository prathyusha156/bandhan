import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type RoleDocument = Role & Document;

export enum PermissionAction {
  VIEW = 'view',
  CREATE = 'create',
  EDIT = 'edit',
  DELETE = 'delete',
  APPROVE = 'approve',
  EXPORT = 'export',
}

export interface ResourcePermission {
  resource: string;
  actions: PermissionAction[];
}

export const PLATFORM_RESOURCES = [
  'users',
  'roles',
  'territories',
  'franchises',
  'vendors',
  'agents',
  'packages',
  'leads',
  'weddings',
  'payments',
  'commissions',
  'inventory',
  'support',
  'reports',
  'content',
  'notifications',
  'referrals',
  'checklists',
  'addons',
  'wedding_types',
];

@Schema({ timestamps: true })
export class Role {
  @Prop({ required: true, unique: true, trim: true, index: true })
  name: string;

  @Prop({ required: true, trim: true })
  displayName: string;

  @Prop({ default: '' })
  description: string;

  @Prop({ type: Array, default: [] })
  permissions: ResourcePermission[];

  /**
   * System roles (seeded defaults) cannot be deleted.
   * They can only have permissions updated.
   */
  @Prop({ default: false })
  isSystem: boolean;

  @Prop({ default: true })
  isActive: boolean;
}

export const RoleSchema = SchemaFactory.createForClass(Role);

RoleSchema.index({ name: 1 });
RoleSchema.index({ isActive: 1 });
