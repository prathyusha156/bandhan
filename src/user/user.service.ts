import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { User, UserDocument } from './schemas/user.schema';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UserService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async getProfile(userId: string) {
    const user = await this.userModel
      .findById(userId)
      .select('-__v -loginAttempts -lockUntil');

    if (!user) throw new NotFoundException('User not found');

    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (dto.email) {
      const existing = await this.userModel.findOne({
        email: dto.email.toLowerCase(),
        _id: { $ne: userId },
      });
      if (existing) throw new BadRequestException('Email already exists');
    }

    if (dto.mobileNumber) {
      const existing = await this.userModel.findOne({
        mobileNumber: dto.mobileNumber,
        _id: { $ne: userId },
      });
      if (existing)
        throw new BadRequestException('Mobile number already exists');
    }

    const updateData: Partial<User> = {};
    if (dto.fullName) updateData.fullName = dto.fullName;
    if (dto.email) updateData.email = dto.email.toLowerCase();
    if (dto.mobileNumber) updateData.mobileNumber = dto.mobileNumber;

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException('No fields provided to update');
    }

    const user = await this.userModel
      .findByIdAndUpdate(userId, updateData, { new: true, runValidators: true })
      .select('-__v -loginAttempts -lockUntil');

    if (!user) throw new NotFoundException('User not found');

    return { message: 'Profile updated successfully', user };
  }
}
