import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class ResendOtpDto {
  @ApiProperty({ description: 'verificationToken received from /auth/register' })
  @IsString()
  @IsNotEmpty()
  verificationToken: string;
}
