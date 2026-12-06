import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { PaymentMethod } from '@prisma/client';
import {
  ALLOWED_CHECKOUT_PAYMENT_METHODS,
  CartItemDto,
} from '../../storefront/dto';

const TrimOptionalString = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class LegalPreviewShippingAddressDto {
  @ApiPropertyOptional({ example: 'Ayşe Yılmaz' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Ad soyad metin olmalıdır' })
  @MaxLength(100, { message: 'Ad Soyad en fazla 100 karakter olabilir' })
  fullName?: string;

  @ApiPropertyOptional({ example: '05551234567' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Telefon numarası metin olmalıdır' })
  @MaxLength(20, { message: 'Telefon numarası en fazla 20 karakter olabilir' })
  phone?: string;

  @ApiPropertyOptional({ example: 'ayse@example.com' })
  @TrimOptionalString()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(254, { message: 'E-posta en fazla 254 karakter olabilir' })
  email?: string;

  @ApiPropertyOptional({ example: 'Atatürk Mah. Cumhuriyet Cad. No:123' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Açık adres metin olmalıdır' })
  @MaxLength(500, { message: 'Açık adres en fazla 500 karakter olabilir' })
  address?: string;

  @ApiPropertyOptional({ example: 'İstanbul' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Şehir metin olmalıdır' })
  @MaxLength(100, { message: 'Şehir en fazla 100 karakter olabilir' })
  city?: string;

  @ApiPropertyOptional({ example: 'Kadıköy' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'İlçe metin olmalıdır' })
  @MaxLength(100, { message: 'İlçe en fazla 100 karakter olabilir' })
  district?: string;

  @ApiPropertyOptional({ example: '34710' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Posta kodu metin olmalıdır' })
  @MaxLength(20, { message: 'Posta kodu en fazla 20 karakter olabilir' })
  postalCode?: string;
}

/**
 * Ödeme adımındaki Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi önizlemesi için DTO.
 * CheckoutDto'nun sipariş değişkenleri alt kümesiyle birebir aynı alan adlarını kullanır;
 * tutarlar istemciden alınmaz, sunucuda calculateCheckoutPricing ile hesaplanır.
 */
export class LegalPreviewDto {
  @ApiProperty({ type: [CartItemDto] })
  @IsArray({ message: 'Sepet kalemleri liste olmalıdır' })
  @ArrayNotEmpty({ message: 'Sepet boş olamaz' })
  @ArrayMaxSize(50, { message: 'Sepette en fazla 50 farklı ürün olabilir' })
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items: CartItemDto[];

  @ApiPropertyOptional({ type: LegalPreviewShippingAddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LegalPreviewShippingAddressDto)
  shippingAddress?: LegalPreviewShippingAddressDto;

  @ApiPropertyOptional({
    enum: ALLOWED_CHECKOUT_PAYMENT_METHODS,
    example: 'CREDIT_CARD',
  })
  @IsOptional()
  @IsIn(ALLOWED_CHECKOUT_PAYMENT_METHODS, {
    message: 'Geçersiz ödeme yöntemi',
  })
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ example: 'SUMMER20' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Kupon kodu metin olmalıdır' })
  @MaxLength(64, { message: 'Kupon kodu en fazla 64 karakter olabilir' })
  couponCode?: string;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: 24 })
  @IsOptional()
  @IsInt({ message: 'Taksit sayısı tam sayı olmalıdır' })
  @Min(1, { message: 'Taksit sayısı en az 1 olmalıdır' })
  @Max(24, { message: 'Taksit sayısı en fazla 24 olabilir' })
  installment?: number;
}
