import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { PermissionAction, PLATFORM_RESOURCES } from '../schemas/role.schema';

export class ResourcePermissionDto {
  @ApiProperty({
    example: 'users',
    description: `One of the platform resources: ${PLATFORM_RESOURCES.join(', ')}`,
  })
  @IsString()
  @IsNotEmpty()
  resource: string;

  @ApiProperty({
    isArray: true,
    enum: PermissionAction,
    example: [PermissionAction.VIEW, PermissionAction.CREATE],
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(PermissionAction, { each: true })
  actions: PermissionAction[];
}

export class AssignPermissionsDto {
  @ApiProperty({
    type: [ResourcePermissionDto],
    description: 'Full set of resource permissions to assign to this role',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResourcePermissionDto)
  permissions: ResourcePermissionDto[];

  @ApiProperty({
    example: 'Quarterly permission review',
    required: false,
  })
  @IsString()
  @IsNotEmpty()
  remarks?: string;
}
