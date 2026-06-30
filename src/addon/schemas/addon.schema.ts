import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type AddOnDocument = AddOn & Document;

export enum AddOnCategory {
  PHOTOGRAPHY = 'photography_videography',
  DECORATION = 'decoration',
  ENTERTAINMENT = 'entertainment',
  WEDDING_SERVICES = 'wedding_services',
  OTHER = 'other',
}

/**
 * Optional chargeable services customers can add on top of the standard package.
 * e.g. Drone Coverage, Premium Decor, DJ, Pre-Wedding Shoot.
 * Managed exclusively by HQ Admin.
 */
@Schema({ timestamps: true })
export class AddOn {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, enum: Object.values(AddOnCategory) })
  category: AddOnCategory;

  @Prop({ type: String, default: '' })
  description: string;

  @Prop({ required: true, type: Number })
  price: number;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy: Types.ObjectId;

  @Prop({ default: true })
  isActive: boolean;
}

export const AddOnSchema = SchemaFactory.createForClass(AddOn);
AddOnSchema.index({ category: 1, isActive: 1 });
