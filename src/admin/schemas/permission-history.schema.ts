import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { ResourcePermission } from './role.schema';

export type PermissionHistoryDocument = PermissionHistory & Document;

export enum PermissionHistoryAction {
  CREATED = 'created',
  UPDATED = 'updated',
  PERMISSIONS_UPDATED = 'permissions_updated',
  ACTIVATED = 'activated',
  DEACTIVATED = 'deactivated',
}

@Schema({ timestamps: true })
export class PermissionHistory {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Role', index: true })
  roleId: Types.ObjectId;

  @Prop({ required: true })
  roleName: string;

  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true })
  changedBy: Types.ObjectId;

  @Prop({ required: true })
  changedByName: string;

  @Prop({ type: Array, default: [] })
  previousPermissions: ResourcePermission[];

  @Prop({ type: Array, default: [] })
  newPermissions: ResourcePermission[];

  @Prop({
    required: true,
    enum: Object.values(PermissionHistoryAction),
    index: true,
  })
  action: PermissionHistoryAction;

  @Prop({ type: String, default: null })
  remarks: string | null;
}

export const PermissionHistorySchema =
  SchemaFactory.createForClass(PermissionHistory);

PermissionHistorySchema.index({ roleId: 1, createdAt: -1 });
