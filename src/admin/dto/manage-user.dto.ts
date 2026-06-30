import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { UserStatus } from '../../user/schemas/user.schema';

export class ManageUserDto {
  @ApiProperty({
    enum: UserStatus,
    example: UserStatus.ACTIVE,
    description: 'New status to assign to the user',
  })
  @IsEnum(UserStatus, { message: 'Invalid status value' })
  status: UserStatus;
}
