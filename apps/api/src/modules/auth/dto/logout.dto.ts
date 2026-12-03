import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LogoutDto {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    description: 'Mevcut oturumu kapatmak için refresh token',
  })
  @IsString()
  @IsNotEmpty({ message: 'Refresh token zorunludur' })
  refreshToken: string;
}
