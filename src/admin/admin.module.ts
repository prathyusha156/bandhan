import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { User, UserSchema } from '../user/schemas/user.schema';
import { Session, SessionSchema } from '../user/schemas/session.schema';
import { Role, RoleSchema } from './schemas/role.schema';
import {
  PermissionHistory,
  PermissionHistorySchema,
} from './schemas/permission-history.schema';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { RoleController } from './role.controller';
import { RoleService } from './role.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Session.name, schema: SessionSchema },
      { name: Role.name, schema: RoleSchema },
      { name: PermissionHistory.name, schema: PermissionHistorySchema },
    ]),
  ],
  controllers: [AdminController, RoleController],
  providers: [AdminService, RoleService],
  exports: [
    RoleService,
    MongooseModule, // exports Role + PermissionHistory models for PermissionGuard
  ],
})
export class AdminModule {}
