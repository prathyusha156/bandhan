import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({
    example: 'john@example.com or +919876543210',
    description: 'Registered email address or mobile number with country code',
  })
  @IsString()
  @IsNotEmpty()
  identifier: string;
}
