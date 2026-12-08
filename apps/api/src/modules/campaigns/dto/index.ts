import {
  IsString,
  IsOptional,
  IsNumber,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsEnum,
  IsDateString,
  IsBoolean,
  IsArray,
  ArrayMaxSize,
  IsUUID,
  Validate,
  ValidateIf,
  ValidateNested,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { DiscountType } from '@prisma/client';

@ValidatorConstraint({ name: 'isEndDateAfterOrEqualStartDate', async: false })
class IsEndDateAfterOrEqualStartDateConstraint
  implements ValidatorConstraintInterface
{
  validate(endDate: unknown, args: ValidationArguments): boolean {
    const { startDate } = args.object as { startDate?: unknown };
    if (typeof startDate !== 'string' || typeof endDate !== 'string') {
      return true;
    }
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return true;
    }
    return end.getTime() >= start.getTime();
  }

  defaultMessage(): string {
    return 'Bitiş tarihi başlangıç tarihinden önce olamaz';
  }
}

// ========== CAMPAIGNS ==========

export class CreateCampaignDto {
  @ApiProperty({ example: 'Yaz İndirimi', description: 'Kampanya adı' })
  @IsString()
  name: string;

  @ApiPropertyOptional({
    example: 'Tüm yaz ürünlerinde %20 indirim',
    description: 'Açıklama',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: 'YAZ20', description: 'Kampanya kodu' })
  @IsString()
  @IsOptional()
  code?: string;

  @ApiProperty({
    enum: DiscountType,
    example: 'PERCENTAGE',
    description: 'İndirim tipi',
  })
  @IsEnum(DiscountType)
  discountType: DiscountType;

  @ApiProperty({
    example: 20,
    description: 'İndirim değeri (yüzde veya tutar)',
  })
  @IsNumber()
  @Min(0)
  @ValidateIf(
    (o: { discountType?: DiscountType }) =>
      o.discountType === DiscountType.PERCENTAGE,
  )
  @Max(100, { message: 'Yüzde indirim oranı 100’den büyük olamaz' })
  discountValue: number;

  @ApiPropertyOptional({ example: 100, description: 'Minimum sepet tutarı' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  minPurchase?: number;

  @ApiPropertyOptional({ example: 500, description: 'Maksimum indirim tutarı' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDiscount?: number;

  @ApiProperty({ example: '2026-06-01', description: 'Başlangıç tarihi' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2026-08-31', description: 'Bitiş tarihi' })
  @IsDateString()
  @Validate(IsEndDateAfterOrEqualStartDateConstraint)
  endDate: string;

  @ApiPropertyOptional({
    example: ['category-uuid-1'],
    description: 'Geçerli kategori IDleri',
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  categoryIds?: string[];

  @ApiPropertyOptional({
    example: ['product-uuid-1'],
    description: 'Geçerli ürün IDleri',
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  productIds?: string[];

  @ApiPropertyOptional({ example: true, description: 'Kampanya durumu' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateCampaignDto extends PartialType(CreateCampaignDto) {}

// ========== COUPONS ==========

export class CreateCouponDto {
  @ApiProperty({ example: 'SUMMER20', description: 'Kupon kodu' })
  @IsString()
  code: string;

  @ApiPropertyOptional({
    example: 'Yaz indirimi kuponu',
    description: 'Açıklama',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ enum: DiscountType, example: 'PERCENTAGE' })
  @IsEnum(DiscountType)
  discountType: DiscountType;

  @ApiProperty({ example: 15, description: 'İndirim değeri' })
  @IsNumber()
  @Min(0)
  @ValidateIf(
    (o: { discountType?: DiscountType }) =>
      o.discountType === DiscountType.PERCENTAGE,
  )
  @Max(100, { message: 'Yüzde indirim oranı 100’den büyük olamaz' })
  discountValue: number;

  @ApiPropertyOptional({ example: 200, description: 'Minimum sepet tutarı' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  minPurchase?: number;

  @ApiPropertyOptional({ example: 100, description: 'Maksimum indirim' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDiscount?: number;

  @ApiPropertyOptional({ example: 100, description: 'Kullanım limiti' })
  @IsInt()
  @Min(1)
  @IsOptional()
  usageLimit?: number;

  @ApiPropertyOptional({
    example: 1,
    description: 'Müşteri başına kullanım limiti',
  })
  @IsInt()
  @Min(1)
  @IsOptional()
  usageLimitPerCustomer?: number;

  @ApiProperty({ example: '2026-01-01', description: 'Başlangıç tarihi' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2026-12-31', description: 'Bitiş tarihi' })
  @IsDateString()
  endDate: string;
}

export class UpdateCouponDto {
  @ApiPropertyOptional({ example: 'Açıklama' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ enum: DiscountType })
  @IsEnum(DiscountType)
  @IsOptional()
  discountType?: DiscountType;

  @ApiPropertyOptional({ example: 15 })
  @IsNumber()
  @Min(0)
  @ValidateIf(
    (o: { discountType?: DiscountType; discountValue?: number }) =>
      o.discountType === DiscountType.PERCENTAGE &&
      o.discountValue !== undefined,
  )
  @Max(100, { message: 'Yüzde indirim oranı 100’den büyük olamaz' })
  @IsOptional()
  discountValue?: number;

  @ApiPropertyOptional({ example: 200 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  minPurchase?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDiscount?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsInt()
  @Min(1)
  @IsOptional()
  usageLimit?: number;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class ValidateCouponItemDto {
  @ApiProperty({ example: 'product-uuid' })
  @IsString()
  productId: string;

  @ApiPropertyOptional({ example: 'category-uuid' })
  @IsString()
  @IsOptional()
  categoryId?: string | null;

  @ApiProperty({ example: 250 })
  @IsNumber()
  @Min(0)
  total: number;
}

export class ValidateCouponDto {
  @ApiProperty({ example: 'SUMMER20', description: 'Kupon kodu' })
  @IsString()
  @MaxLength(64, { message: 'Kupon kodu en fazla 64 karakter olabilir' })
  code: string;

  @ApiProperty({ example: 500, description: 'Sepet tutarı' })
  @IsNumber()
  @Min(0)
  cartTotal: number;

  @ApiPropertyOptional({
    type: [ValidateCouponItemDto],
    description:
      'Kodlu kampanyalarda ürün/kategori kapsamını kontrol etmek için sepet satırları',
  })
  @IsArray()
  @ArrayMaxSize(50, { message: 'Sepette en fazla 50 farklı ürün olabilir' })
  @ValidateNested({ each: true })
  @Type(() => ValidateCouponItemDto)
  @IsOptional()
  items?: ValidateCouponItemDto[];
}

export type ValidateCouponInput = ValidateCouponDto & {
  customerId?: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
};
