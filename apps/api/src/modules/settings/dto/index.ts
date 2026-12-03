import {
  IsOptional,
  IsString,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateTaxRateDto {
  @ApiProperty({
    example: 20,
    minimum: 0,
    maximum: 100,
    description: 'KDV oranı (%)',
  })
  @IsInt({ message: 'KDV oranı tam sayı olmalıdır' })
  @Min(0, { message: 'KDV oranı en az 0 olmalıdır' })
  @Max(100, { message: 'KDV oranı en fazla 100 olmalıdır' })
  taxRate: number;
}

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 'Peyker Moda' })
  @IsString()
  @IsOptional()
  storeName?: string;

  @ApiPropertyOptional({ example: 'Istanbul, Turkiye' })
  @IsString()
  @IsOptional()
  storeAddress?: string;

  @ApiPropertyOptional({ example: '+90 555 123 4567' })
  @IsString()
  @IsOptional()
  storePhone?: string;

  @ApiPropertyOptional({ example: 'info@peykermoda.com' })
  @IsString()
  @IsOptional()
  storeEmail?: string;

  @ApiPropertyOptional({ example: 'TRY' })
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional({ example: 10 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  lowStockThreshold?: number;

  @ApiPropertyOptional({ example: 'Peyker Moda' })
  @IsString()
  @IsOptional()
  receiptHeader?: string;

  @ApiPropertyOptional({ example: 'Tesekkur ederiz' })
  @IsString()
  @IsOptional()
  receiptFooter?: string;

  @ApiPropertyOptional({ example: 'Istanbul, Turkiye' })
  @IsString()
  @IsOptional()
  receiptAddress?: string;

  @ApiPropertyOptional({ example: '+90 555 123 4567' })
  @IsString()
  @IsOptional()
  receiptPhone?: string;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  receiptShowLogo?: boolean;

  @ApiPropertyOptional({ example: 'logo.png' })
  @IsString()
  @IsOptional()
  storeLogo?: string;

  @ApiPropertyOptional({ example: 'cover.png' })
  @IsString()
  @IsOptional()
  storeCoverPhoto?: string;
}
