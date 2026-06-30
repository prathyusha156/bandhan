import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type AgentProfileDocument = AgentProfile & Document;

class BankDetails {
  accountNumber: string;
  ifsc: string;
  accountName: string;
  bankName: string;
}

@Schema({ timestamps: true })
export class AgentProfile {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  userId: Types.ObjectId;

  @Prop({ required: true, unique: true, index: true })
  referralCode: string;

  @Prop({ type: Number, default: 0 })
  totalReferrals: number;

  @Prop({ type: Number, default: 0 })
  totalCommissionEarned: number;

  @Prop({ type: Number, default: 0 })
  pendingPayout: number;

  @Prop({ type: Object, default: null })
  bankDetails: BankDetails | null;

  // Sapling(0-2) | Rising(3-9) | Star(10-24) | Crown(25+) deals
  @Prop({
    type: String,
    default: 'sapling',
    enum: ['sapling', 'rising', 'star', 'crown'],
  })
  tier: string;

  @Prop({ type: Number, default: 0 })
  totalConversions: number;

  // QR code data URL or storage URL
  @Prop({ type: String, default: null })
  qrCodeUrl: string | null;

  @Prop({ default: true })
  isActive: boolean;
}

export const AgentProfileSchema = SchemaFactory.createForClass(AgentProfile);
AgentProfileSchema.index({ userId: 1 });
AgentProfileSchema.index({ referralCode: 1 });
