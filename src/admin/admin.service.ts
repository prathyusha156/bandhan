import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  User,
  UserDocument,
  UserStatus,
  UserType,
} from '../user/schemas/user.schema';
import { Session, SessionDocument } from '../user/schemas/session.schema';
import { ManageUserDto } from './dto/manage-user.dto';
import { FilterUsersDto } from './dto/filter-users.dto';
import { AssignRoleDto } from './dto/assign-role.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Session.name)
    private readonly sessionModel: Model<SessionDocument>,
  ) {}

  async getUsers(dto: FilterUsersDto) {
    const query: Record<string, unknown> = {};

    if (dto.search) {
      query.$or = [
        { fullName: { $regex: dto.search, $options: 'i' } },
        { email: { $regex: dto.search, $options: 'i' } },
        { mobileNumber: { $regex: dto.search, $options: 'i' } },
      ];
    }

    if (dto.userType) query.userType = dto.userType;
    if (dto.status) query.status = dto.status;

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      this.userModel
        .find(query)
        .select(
          'fullName email mobileNumber userType status isMobileVerified isEmailVerified createdAt',
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      this.userModel.countDocuments(query),
    ]);

    return {
      users,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getUserById(userId: string) {
    const user = await this.userModel
      .findById(userId)
      .select('-__v -loginAttempts -lockUntil');

    if (!user) throw new NotFoundException('User not found');

    return user;
  }

  async updateUserStatus(userId: string, dto: ManageUserDto) {
    const user = await this.userModel.findById(userId);

    if (!user) throw new NotFoundException('User not found');

    if (
      user.userType === UserType.SUPER_ADMIN &&
      dto.status !== UserStatus.ACTIVE
    ) {
      throw new BadRequestException('Cannot deactivate Super Admin account');
    }

    user.status = dto.status;
    await user.save();

    if (
      dto.status === UserStatus.INACTIVE ||
      dto.status === UserStatus.SUSPENDED ||
      dto.status === UserStatus.LOCKED
    ) {
      await this.sessionModel.updateMany(
        { userId: user._id },
        { isActive: false },
      );
    }

    return {
      message: `User status updated to ${dto.status} successfully`,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobileNumber: user.mobileNumber,
        userType: user.userType,
        status: user.status,
      },
    };
  }

  async assignRole(userId: string, dto: AssignRoleDto) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    if (user.userType === UserType.SUPER_ADMIN) {
      throw new BadRequestException('Cannot change the role of Super Admin');
    }

    if (dto.userType === UserType.SUPER_ADMIN) {
      throw new BadRequestException('Cannot assign Super Admin role via this endpoint');
    }

    const previousRole = user.userType;
    user.userType = dto.userType;
    await user.save();

    await this.sessionModel.updateMany({ userId: user._id }, { isActive: false });

    return {
      message: `Role updated from '${previousRole}' to '${dto.userType}'. All active sessions invalidated.`,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobileNumber: user.mobileNumber,
        previousRole,
        newRole: user.userType,
      },
    };
  }

  async getDashboardStats() {
    const [totalUsers, activeUsers, inactiveUsers, suspendedUsers] =
      await Promise.all([
        this.userModel.countDocuments(),
        this.userModel.countDocuments({ status: UserStatus.ACTIVE }),
        this.userModel.countDocuments({ status: UserStatus.INACTIVE }),
        this.userModel.countDocuments({ status: UserStatus.SUSPENDED }),
      ]);

    const usersByType = await this.userModel.aggregate([
      { $group: { _id: '$userType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    return {
      totalUsers,
      activeUsers,
      inactiveUsers,
      suspendedUsers,
      usersByType,
    };
  }
}
