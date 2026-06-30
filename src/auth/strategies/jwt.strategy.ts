import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { PassportStrategy } from '@nestjs/passport';
import { Model } from 'mongoose';
import { ExtractJwt, Strategy } from 'passport-jwt';

import {
  Session,
  SessionDocument,
} from '../../user/schemas/session.schema';
import {
  User,
  UserDocument,
  UserStatus,
} from '../../user/schemas/user.schema';

export interface JwtPayload {
  sub: string;
  sessionId: string;
  userType: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Session.name)
    private readonly sessionModel: Model<SessionDocument>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.get<string>('JWT_SECRET') as string,
    });
  }

  async validate(payload: JwtPayload) {
    const [user, session] = await Promise.all([
      this.userModel.findById(payload.sub),
      this.sessionModel.findOne({
        sessionId: payload.sessionId,
        userId: payload.sub,
        isActive: true,
      }),
    ]);

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User not found or account is inactive');
    }

    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException(
        'Session expired or invalid. Please login again.',
      );
    }

    return {
      userId: payload.sub,
      sessionId: payload.sessionId,
      userType: payload.userType,
    };
  }
}
