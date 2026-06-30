import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { Request } from 'express';

import {
  User,
  UserDocument,
  UserStatus,
} from '../user/schemas/user.schema';
import { Session, SessionDocument } from '../user/schemas/session.schema';
import { EmailService } from '../common/services/email.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const OTP_EXPIRY_MINUTES = 10;
const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Session.name)
    private readonly sessionModel: Model<SessionDocument>,
    private readonly emailService: EmailService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const [emailExists, mobileExists] = await Promise.all([
      this.userModel.findOne({ email: dto.email.toLowerCase() }),
      this.userModel.findOne({ mobileNumber: dto.mobileNumber }),
    ]);

    if (emailExists) {
      throw new ConflictException('Email address already registered');
    }
    if (mobileExists) {
      throw new ConflictException('Mobile number already registered');
    }

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const emailOtp = String(Math.floor(100000 + Math.random() * 900000));
    const emailOtpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    const user = await this.userModel.create({
      fullName: dto.fullName,
      email: dto.email.toLowerCase(),
      mobileNumber: dto.mobileNumber,
      password: hashedPassword,
      userType: dto.userType,
      status: UserStatus.INACTIVE,
      emailOtp,
      emailOtpExpiry,
    });

    await this.emailService.sendRegistrationOtp(dto.email, emailOtp);

    const verificationToken = this.jwtService.sign(
      {
        sub: (user._id as Types.ObjectId).toString(),
        purpose: 'verify_registration',
      },
      {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: '30m' as never,
      },
    );

    return {
      message: 'Registration successful. OTP sent to your email address.',
      verificationToken,
    };
  }

  private decodeVerificationToken(token: string): string {
    try {
      const payload = this.jwtService.verify<{
        sub: string;
        purpose: string;
      }>(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      if (payload.purpose !== 'verify_registration') {
        throw new BadRequestException('Invalid verification token');
      }

      return payload.sub;
    } catch {
      throw new BadRequestException('Invalid or expired verification token');
    }
  }

  async verifyOtp(dto: VerifyOtpDto, req: Request) {
    const userId = this.decodeVerificationToken(dto.verificationToken);

    const user = await this.userModel
      .findById(userId)
      .select('+emailOtp +emailOtpExpiry');

    if (!user) throw new NotFoundException('User not found');

    if (!user.emailOtp || !user.emailOtpExpiry) {
      throw new BadRequestException('No OTP found. Please request a new one.');
    }

    if (new Date() > user.emailOtpExpiry) {
      throw new BadRequestException('OTP has expired. Please request a new one.');
    }

    if (user.emailOtp !== dto.otp) {
      throw new BadRequestException('Invalid OTP');
    }

    user.isEmailVerified = true;
    user.emailOtp = null;
    user.emailOtpExpiry = null;
    user.status = UserStatus.ACTIVE;

    await user.save();

    this.emailService
      .sendWelcomeEmail(user.email, user.fullName)
      .catch(() => {});

    const session = await this.createSession(user, req);

    return {
      message: 'Email verified successfully. Your account is now active.',
      ...session,
    };
  }

  async resendOtp(dto: ResendOtpDto) {
    const userId = this.decodeVerificationToken(dto.verificationToken);

    const user = await this.userModel.findById(userId);

    if (!user) throw new NotFoundException('User not found');

    if (user.status === UserStatus.ACTIVE) {
      throw new BadRequestException('Account is already verified');
    }

    const emailOtp = String(Math.floor(100000 + Math.random() * 900000));
    user.emailOtp = emailOtp;
    user.emailOtpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
    await user.save();
    await this.emailService.sendRegistrationOtp(user.email, emailOtp);

    return { message: 'OTP resent to your email address' };
  }

  async login(dto: LoginDto, req: Request) {
    const identifier = dto.identifier.trim();
    const isMobile = identifier.startsWith('+');

    const user = await this.userModel
      .findOne(
        isMobile
          ? { mobileNumber: identifier }
          : { email: identifier.toLowerCase() },
      )
      .select('+password');

    if (!user) throw new UnauthorizedException('Invalid credentials');

    if (user.lockUntil && user.lockUntil > new Date()) {
      const minutesLeft = Math.ceil(
        (user.lockUntil.getTime() - Date.now()) / 60000,
      );
      throw new ForbiddenException(
        `Account temporarily locked. Try again in ${minutesLeft} minute(s).`,
      );
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);

    if (!isPasswordValid) {
      user.loginAttempts += 1;
      if (user.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        user.loginAttempts = 0;
        await user.save();
        throw new ForbiddenException(
          'Too many failed attempts. Account locked for 15 minutes.',
        );
      }
      await user.save();
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status === UserStatus.INACTIVE) {
      throw new ForbiddenException(
        'Account not verified. Please complete OTP verification.',
      );
    }
    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account suspended. Contact support.');
    }
    if (user.status === UserStatus.LOCKED) {
      throw new ForbiddenException('Account locked. Contact support.');
    }

    user.loginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    return this.createSession(user, req);
  }

  private async createSession(user: UserDocument, req: Request) {
    const sessionId = uuidv4();
    const userId = (user._id as Types.ObjectId).toString();

    const accessToken = this.generateAccessToken(userId, sessionId, user.userType);
    const refreshToken = this.generateRefreshToken(userId, sessionId);
    const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.sessionModel.create({
      sessionId,
      userId: user._id,
      refreshToken: hashedRefreshToken,
      deviceInfo: req.headers['user-agent'] || null,
      ipAddress: req.ip || null,
      isActive: true,
      expiresAt,
    });

    return {
      accessToken,
      refreshToken,
      sessionId,
      user: {
        id: userId,
        fullName: user.fullName,
        email: user.email,
        mobileNumber: user.mobileNumber,
        userType: user.userType,
        status: user.status,
      },
    };
  }

  /**
   * Decodes an access token without throwing on expiry.
   * Used by the refresh endpoint so callers can pass an expired access token.
   */
  decodeAccessToken(token: string): { userId: string; sessionId: string } {
    try {
      const payload = this.jwtService.verify<{
        sub: string;
        sessionId: string;
      }>(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
        ignoreExpiration: true,
      });

      if (!payload.sub || !payload.sessionId) {
        throw new UnauthorizedException('Malformed access token');
      }

      return { userId: payload.sub, sessionId: payload.sessionId };
    } catch {
      throw new UnauthorizedException('Invalid access token');
    }
  }

  async refreshToken(userId: string, sessionId: string, rawRefreshToken: string) {
    const session = await this.sessionModel
      .findOne({ sessionId, userId, isActive: true })
      .select('+refreshToken');

    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired or invalid. Please login again.');
    }

    const isValid = await bcrypt.compare(rawRefreshToken, session.refreshToken);
    if (!isValid) throw new UnauthorizedException('Invalid refresh token');

    const user = await this.userModel.findById(userId);
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User not found or account is inactive');
    }

    const newAccessToken = this.generateAccessToken(userId, sessionId, user.userType);
    const newRefreshToken = this.generateRefreshToken(userId, sessionId);
    const hashedNewRefreshToken = await bcrypt.hash(newRefreshToken, 10);

    const newExpiry = new Date();
    newExpiry.setDate(newExpiry.getDate() + 7);

    session.refreshToken = hashedNewRefreshToken;
    session.expiresAt = newExpiry;
    await session.save();

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      sessionId,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const identifier = dto.identifier.trim();
    const isMobile = identifier.startsWith('+');

    const user = await this.userModel.findOne(
      isMobile
        ? { mobileNumber: identifier }
        : { email: identifier.toLowerCase() },
    );

    if (!user) {
      throw new NotFoundException(
        'No account found with this email address or mobile number',
      );
    }

    if (
      user.status === UserStatus.SUSPENDED ||
      user.status === UserStatus.LOCKED
    ) {
      throw new ForbiddenException('Account is suspended or locked');
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    user.passwordResetOtp = otp;
    user.passwordResetExpiry = expiry;
    await user.save();

    await this.emailService.sendForgotPasswordOtp(user.email, otp);

    const resetToken = this.jwtService.sign(
      {
        sub: (user._id as Types.ObjectId).toString(),
        purpose: 'reset_password',
      },
      {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: '15m' as never,
      },
    );

    return {
      message: 'OTP sent to your registered email address',
      resetToken,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    let userId: string;

    try {
      const payload = this.jwtService.verify<{
        sub: string;
        purpose: string;
      }>(dto.resetToken, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      if (payload.purpose !== 'reset_password') {
        throw new BadRequestException('Invalid reset token');
      }

      userId = payload.sub;
    } catch {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const user = await this.userModel
      .findById(userId)
      .select('+passwordResetOtp +password');

    if (!user) throw new NotFoundException('User not found');

    if (!user.passwordResetOtp || !user.passwordResetExpiry) {
      throw new BadRequestException(
        'No password reset request found. Please request a new OTP.',
      );
    }

    if (new Date() > user.passwordResetExpiry) {
      throw new BadRequestException('OTP has expired. Please request a new one.');
    }

    if (user.passwordResetOtp !== dto.otp) {
      throw new BadRequestException('Invalid OTP');
    }

    user.password = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    user.passwordResetOtp = null;
    user.passwordResetExpiry = null;
    await user.save();

    await this.sessionModel.updateMany({ userId: user._id }, { isActive: false });

    return {
      message: 'Password reset successfully. All sessions have been logged out.',
    };
  }

  async changePassword(userId: string, sessionId: string, dto: ChangePasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from current password',
      );
    }

    const user = await this.userModel.findById(userId).select('+password');
    if (!user) throw new NotFoundException('User not found');

    const isCurrentPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.password,
    );
    if (!isCurrentPasswordValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    user.password = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await user.save();

    await this.sessionModel.updateMany(
      { userId: user._id, sessionId: { $ne: sessionId } },
      { isActive: false },
    );

    return {
      message: 'Password changed successfully. All other sessions have been logged out.',
    };
  }

  async logout(sessionId: string) {
    await this.sessionModel.findOneAndUpdate({ sessionId }, { isActive: false });
    return { message: 'Logged out successfully' };
  }

  async logoutAll(userId: string) {
    await this.sessionModel.updateMany({ userId }, { isActive: false });
    return { message: 'Logged out from all devices successfully' };
  }

  private generateAccessToken(userId: string, sessionId: string, userType: string): string {
    return this.jwtService.sign(
      { sub: userId, sessionId, userType },
      {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: (this.configService.get('JWT_EXPIRES_IN') || '1d') as never,
      },
    );
  }

  private generateRefreshToken(userId: string, sessionId: string): string {
    return this.jwtService.sign(
      { sub: userId, sessionId },
      {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: (this.configService.get('JWT_REFRESH_EXPIRES_IN') || '7d') as never,
      },
    );
  }
}
