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
import {
  CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS,
  MAX_CART_LINES,
} from '../../storefront/storefront.constants';

const TrimOptionalString = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class LegalPreviewShippingAddressDto {
  @ApiPropertyOptional({ example: 'Ayşe Yılmaz' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Ad soyad metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.fullName, {
    message: `Ad soyad en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.fullName} karakter olabilir`,
  })
  fullName?: string;

  @ApiPropertyOptional({ example: '05551234567' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Telefon numarası metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.phone, {
    message: `Telefon numarası en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.phone} karakter olabilir`,
  })
  phone?: string;

  @ApiPropertyOptional({ example: 'ayse@example.com' })
  @TrimOptionalString()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.email, {
    message: `E-posta en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.email} karakter olabilir`,
  })
  email?: string;

  @ApiPropertyOptional({ example: 'Atatürk Mah. Cumhuriyet Cad. No:123' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Açık adres metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.address, {
    message: `Açık adres en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.address} karakter olabilir`,
  })
  address?: string;

  @ApiPropertyOptional({ example: 'İstanbul' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Şehir metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.city, {
    message: `Şehir en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.city} karakter olabilir`,
  })
  city?: string;

  @ApiPropertyOptional({ example: 'Kadıköy' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'İlçe metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.district, {
    message: `İlçe en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.district} karakter olabilir`,
  })
  district?: string;

  @ApiPropertyOptional({ example: '34710' })
  @IsOptional()
  @TrimOptionalString()
  @IsString({ message: 'Posta kodu metin olmalıdır' })
  @MaxLength(CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.postalCode, {
    message: `Posta kodu en fazla ${CHECKOUT_SHIPPING_ADDRESS_MAX_LENGTHS.postalCode} karakter olabilir`,
  })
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
  @ArrayMaxSize(MAX_CART_LINES, {
    message: `Sepette en fazla ${MAX_CART_LINES} farklı ürün olabilir`,
  })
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
