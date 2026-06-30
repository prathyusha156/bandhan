import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { UserType } from '../../user/schemas/user.schema';

export class AssignRoleDto {
  @ApiProperty({
    enum: UserType,
    example: UserType.AGENT,
    description: 'New user type / role to assign to this user',
  })
  @IsEnum(UserType, { message: 'Invalid user type' })
  userType: UserType;
}
