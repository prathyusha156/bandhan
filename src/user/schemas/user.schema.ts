import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserDocument = User & Document;

export enum UserType {
  CUSTOMER = 'customer',
  AGENT = 'agent',
  VENDOR = 'vendor',
  FRANCHISEE = 'franchisee',
  WEDDING_COORDINATOR = 'wedding_coordinator',
  STATE_MASTER = 'state_master',
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  OPERATIONS_TEAM = 'operations_team',
}

export enum UserStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  LOCKED = 'locked',
}

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  fullName: string;

  @Prop({
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    index: true,
  })
  email: string;

  @Prop({ required: true, unique: true, index: true })
  mobileNumber: string;

  @Prop({ required: true, select: false })
  password: string;

  @Prop({ required: true, enum: Object.values(UserType) })
  userType: UserType;

  @Prop({ default: UserStatus.INACTIVE, enum: Object.values(UserStatus) })
  status: UserStatus;

  @Prop({ default: false })
  isMobileVerified: boolean;

  @Prop({ default: false })
  isEmailVerified: boolean;

  @Prop({ type: String, select: false, default: null })
  emailOtp: string | null;

  @Prop({ type: Date, default: null })
  emailOtpExpiry: Date | null;

  @Prop({ type: String, select: false, default: null })
  passwordResetOtp: string | null;

  @Prop({ type: Date, default: null })
  passwordResetExpiry: Date | null;

  @Prop({ type: Number, default: 0 })
  loginAttempts: number;

  @Prop({ type: Date, default: null })
  lockUntil: Date | null;
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index({ email: 1 });
UserSchema.index({ mobileNumber: 1 });
